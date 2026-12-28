
import os
import re
import json
import sqlite3
import logging
from pathlib import Path
from datetime import datetime, timedelta, timezone
from uuid import uuid4
from time import perf_counter

import bcrypt
import jwt
import pymupdf

from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from fastapi import (
    FastAPI,
    UploadFile,
    File,
    HTTPException,
    Depends,
    Request,
    Response,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from pydantic import (
    BaseModel,
    Field,
    ConfigDict,
    StrictInt,
    field_validator,
    model_validator,
)

from services.text_processor import chunk_text
from services.embedding_service import generate_embeddings
from services.vector_store import (
    store_chunks,
    search_chunks,
    get_document_chunks,
    check_vector_store,
)
from services.gemini_service import (
    generate_answer,
    generate_quiz,
)


# ==================================================
# LOGGING
# ==================================================

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s - %(levelname)s - %(name)s - %(message)s",
)

logger = logging.getLogger("learnmate")


# ==================================================
# CONFIGURATION
# ==================================================

BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = Path(
    os.getenv("DATABASE_PATH", str(BASE_DIR / "learnmate_users.db"))
)
DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)

APP_ENV = os.getenv("APP_ENV", "development").strip().lower()

if APP_ENV not in {"development", "test", "production"}:
    raise RuntimeError(
        "APP_ENV must be development, test, or production"
    )

IS_PRODUCTION = APP_ENV == "production"

if IS_PRODUCTION and not os.getenv("FRONTEND_ORIGINS", "").strip():
    raise RuntimeError(
        "FRONTEND_ORIGINS must be explicitly configured in production"
    )

JWT_ALGORITHM = "HS256"
JWT_EXPIRY_MINUTES = 60

AUTH_COOKIE_NAME = "learnmate_session"

MAX_UPLOAD_SIZE = 10 * 1024 * 1024
UPLOAD_CHUNK_SIZE = 1024 * 1024
MAX_PDF_PAGES = 100
MAX_EXTRACTED_TEXT = 5 * 1024 * 1024
MAX_DOCUMENT_CHUNKS = 5000

COOKIE_SECURE = (
    os.getenv(
        "COOKIE_SECURE",
        "true" if IS_PRODUCTION else "false",
    ).strip().lower() == "true"
)

COOKIE_SAMESITE = os.getenv(
    "COOKIE_SAMESITE",
    "lax",
).strip().lower()

if COOKIE_SAMESITE not in {"lax", "strict", "none"}:
    raise RuntimeError("Invalid COOKIE_SAMESITE configuration")

if COOKIE_SAMESITE == "none" and not COOKIE_SECURE:
    raise RuntimeError(
        "COOKIE_SECURE=true is required when COOKIE_SAMESITE=none"
    )

if IS_PRODUCTION and not COOKIE_SECURE:
    raise RuntimeError(
        "Secure cookies are mandatory in production"
    )

FRONTEND_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in os.getenv(
        "FRONTEND_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]

if not FRONTEND_ORIGINS:
    raise RuntimeError("At least one frontend origin must be configured")

if "*" in FRONTEND_ORIGINS:
    raise RuntimeError("Wildcard CORS origins are not allowed")

TRUSTED_ORIGINS = set(FRONTEND_ORIGINS)

if not IS_PRODUCTION:
    TRUSTED_ORIGINS.update({
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    })

RATE_LIMIT_STORAGE_URI = os.getenv(
    "RATE_LIMIT_STORAGE_URI",
    "memory://",
)

if IS_PRODUCTION and RATE_LIMIT_STORAGE_URI.startswith("memory://"):
    raise RuntimeError(
        "Production requires shared rate-limit storage such as Redis"
    )

security = HTTPBearer(auto_error=False)

# Used for nonexistent accounts to reduce username enumeration
# through password verification timing differences.
DUMMY_PASSWORD_HASH = bcrypt.hashpw(
    b"learnmate-invalid-account-check",
    bcrypt.gensalt(rounds=12),
)


# ==================================================
# DATABASE
# ==================================================

def get_db():
    connection = sqlite3.connect(
        DATABASE_PATH,
        timeout=15,
    )

    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    connection.execute("PRAGMA busy_timeout = 15000")

    return connection


def initialize_database():
    connection = get_db()

    try:
        connection.execute("PRAGMA journal_mode = WAL")

        connection.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash BLOB NOT NULL,
                created_at TEXT NOT NULL
            )
        """)

        connection.execute("""
            CREATE TABLE IF NOT EXISTS planner_settings (
                user_id INTEGER PRIMARY KEY,
                goal INTEGER NOT NULL DEFAULT 3,
                FOREIGN KEY (user_id) REFERENCES users(id)
            )
        """)

        connection.execute("""
            CREATE TABLE IF NOT EXISTS planner_tasks (
                id TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                title TEXT NOT NULL,
                day INTEGER NOT NULL,
                done INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id)
            )
        """)

        connection.execute("""
            CREATE TABLE IF NOT EXISTS quiz_sessions (
                id TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                document_id TEXT NOT NULL,
                questions_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                submitted_at TEXT,
                FOREIGN KEY (user_id) REFERENCES users(id)
            )
        """)

        connection.execute("""
            CREATE TABLE IF NOT EXISTS revoked_tokens (
                token_id TEXT PRIMARY KEY,
                expires_at REAL NOT NULL
            )
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS idx_planner_tasks_user
            ON planner_tasks(user_id)
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS idx_quiz_sessions_user
            ON quiz_sessions(user_id)
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expiry
            ON revoked_tokens(expires_at)
        """)

        connection.commit()

    finally:
        connection.close()


initialize_database()


# ==================================================
# AUTHENTICATION
# ==================================================

def get_jwt_secret():
    secret = os.getenv("JWT_SECRET_KEY")

    if not secret or len(secret.encode("utf-8")) < 32:
        raise RuntimeError(
            "JWT_SECRET_KEY must contain at least 32 bytes"
        )

    return secret


# Validate configuration during application startup.
get_jwt_secret()


def create_access_token(user_id: int):
    expires_at = datetime.now(timezone.utc) + timedelta(
        minutes=JWT_EXPIRY_MINUTES
    )

    payload = {
        "sub": str(user_id),
        "jti": uuid4().hex,
        "iat": datetime.now(timezone.utc),
        "exp": expires_at,
    }

    return jwt.encode(
        payload,
        get_jwt_secret(),
        algorithm=JWT_ALGORITHM,
    )


def require_trusted_origin(request: Request):
    origin = request.headers.get("origin", "").rstrip("/")

    if not origin or origin not in TRUSTED_ORIGINS:
        raise HTTPException(
            status_code=403,
            detail="Request origin is not allowed",
        )


def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    bearer_token = credentials.credentials if credentials else None
    cookie_token = request.cookies.get(AUTH_COOKIE_NAME)

    token = bearer_token or cookie_token

    if not token:
        raise HTTPException(
            status_code=401,
            detail="Authentication required",
        )

    if (
        not bearer_token
        and request.method.upper() not in {"GET", "HEAD", "OPTIONS"}
    ):
        require_trusted_origin(request)

    try:
        payload = jwt.decode(
            token,
            get_jwt_secret(),
            algorithms=[JWT_ALGORITHM],
            options={
                "require": ["exp", "iat", "sub", "jti"],
            },
        )

        user_id = int(payload["sub"])
        token_id = payload["jti"]

        if user_id <= 0:
            raise ValueError("Invalid user ID")

        if not isinstance(token_id, str):
            raise ValueError("Invalid token ID")

        if not re.fullmatch(r"[0-9a-f]{32}", token_id):
            raise ValueError("Invalid token ID")

    except (
        jwt.InvalidTokenError,
        KeyError,
        ValueError,
        TypeError,
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired authentication token",
        )

    connection = get_db()

    try:
        revoked = connection.execute(
            """
            SELECT 1
            FROM revoked_tokens
            WHERE token_id = ?
            """,
            (token_id,),
        ).fetchone()

        if revoked:
            raise HTTPException(
                status_code=401,
                detail="Token has been revoked. Please log in again.",
            )

        user = connection.execute(
            """
            SELECT id, name, email
            FROM users
            WHERE id = ?
            """,
            (user_id,),
        ).fetchone()

    finally:
        connection.close()

    if user is None:
        raise HTTPException(
            status_code=401,
            detail="User account not found",
        )

    return dict(user)


def set_auth_cookie(response: Response, token: str):
    response.set_cookie(
        key=AUTH_COOKIE_NAME,
        value=token,
        max_age=JWT_EXPIRY_MINUTES * 60,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite=COOKIE_SAMESITE,
        path="/",
    )


def revoke_token(token: str):
    try:
        payload = jwt.decode(
            token,
            get_jwt_secret(),
            algorithms=[JWT_ALGORITHM],
            options={
                "require": ["exp", "iat", "sub", "jti"],
            },
        )

        token_id = payload["jti"]
        expires_at = float(payload["exp"])

    except (
        jwt.InvalidTokenError,
        KeyError,
        ValueError,
        TypeError,
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired authentication token",
        )

    connection = get_db()

    try:
        connection.execute(
            """
            INSERT OR IGNORE INTO revoked_tokens
            (token_id, expires_at)
            VALUES (?, ?)
            """,
            (token_id, expires_at),
        )

        connection.execute(
            """
            DELETE FROM revoked_tokens
            WHERE expires_at <= ?
            """,
            (datetime.now(timezone.utc).timestamp(),),
        )

        connection.commit()

    finally:
        connection.close()


# ==================================================
# REQUEST VALIDATION
# ==================================================

class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


EMAIL_PATTERN = re.compile(
    r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@"
    r"[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$"
)

DOCUMENT_ID_PATTERN = re.compile(r"^[0-9a-fA-F]{32}$")


class RegisterRequest(StrictModel):
    name: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=8, max_length=256)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value):
        value = value.strip()

        if len(value) < 2:
            raise ValueError("Name must contain at least 2 characters")

        if any(ord(char) < 32 for char in value):
            raise ValueError("Name contains invalid characters")

        if "\x00" in value:
            raise ValueError("Name contains invalid characters")

        return value

    @field_validator("email")
    @classmethod
    def validate_email(cls, value):
        value = value.strip().lower()

        if not EMAIL_PATTERN.fullmatch(value):
            raise ValueError("Enter a valid email address")

        return value

    @field_validator("password")
    @classmethod
    def validate_password(cls, value):
        if "\x00" in value:
            raise ValueError("Password contains invalid characters")

        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password exceeds the supported byte length")

        if not value.strip():
            raise ValueError("Password cannot contain only whitespace")

        return value


class LoginRequest(StrictModel):
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=1, max_length=256)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value):
        value = value.strip().lower()

        if not EMAIL_PATTERN.fullmatch(value):
            raise ValueError("Enter a valid email address")

        return value

    @field_validator("password")
    @classmethod
    def validate_password(cls, value):
        if "\x00" in value:
            raise ValueError("Invalid password")

        if len(value.encode("utf-8")) > 72:
            raise ValueError("Invalid password")

        return value


class QuestionRequest(StrictModel):
    document_id: str = Field(min_length=32, max_length=32)
    question: str = Field(min_length=2, max_length=2000)

    @field_validator("document_id")
    @classmethod
    def validate_document_id(cls, value):
        value = value.strip()

        if not DOCUMENT_ID_PATTERN.fullmatch(value):
            raise ValueError("Invalid document ID")

        return value

    @field_validator("question")
    @classmethod
    def validate_question(cls, value):
        value = value.strip()

        if len(value) < 2 or "\x00" in value:
            raise ValueError("Invalid question")

        return value


class QuizRequest(StrictModel):
    document_id: str = Field(min_length=32, max_length=32)
    total_questions: int = Field(ge=3, le=30, strict=True)
    pdf_questions: int = Field(ge=0, le=30, strict=True)
    difficulty: str = Field(min_length=3, max_length=10)

    @field_validator("document_id")
    @classmethod
    def validate_document_id(cls, value):
        value = value.strip()

        if not DOCUMENT_ID_PATTERN.fullmatch(value):
            raise ValueError("Invalid document ID")

        return value

    @field_validator("difficulty")
    @classmethod
    def validate_difficulty(cls, value):
        value = value.strip().lower()

        if value not in {"easy", "medium", "hard"}:
            raise ValueError("Difficulty must be easy, medium, or hard")

        return value

    @model_validator(mode="after")
    def validate_quiz_settings(self):
        if self.pdf_questions > self.total_questions:
            raise ValueError(
                "PDF question count cannot exceed total questions"
            )

        return self


class QuizSubmitRequest(StrictModel):
    quiz_id: str = Field(min_length=32, max_length=32)
    answers: dict[int, StrictInt]

    @field_validator("quiz_id")
    @classmethod
    def validate_quiz_id(cls, value):
        value = value.strip()

        if not DOCUMENT_ID_PATTERN.fullmatch(value):
            raise ValueError("Invalid quiz ID")

        return value

    @model_validator(mode="after")
    def validate_answers(self):
        if not self.answers or len(self.answers) > 30:
            raise ValueError("Invalid number of submitted answers")

        for question_id, answer_index in self.answers.items():
            if question_id < 1:
                raise ValueError("Invalid question ID")

            if answer_index not in (0, 1, 2, 3):
                raise ValueError("Invalid answer selection")

        return self


class PlannerTaskCreate(StrictModel):
    title: str = Field(min_length=1, max_length=300)
    day: int = Field(ge=0, le=6, strict=True)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value):
        value = value.strip()

        if not value or "\x00" in value:
            raise ValueError("Task title cannot be empty or invalid")

        if any(ord(char) < 32 and char not in "\t\n" for char in value):
            raise ValueError("Task title contains invalid characters")

        return value


class PlannerGoalUpdate(StrictModel):
    goal: int = Field(ge=1, le=12, strict=True)


class PlannerTaskUpdate(StrictModel):
    done: bool = Field(strict=True)


# ==================================================
# FASTAPI APPLICATION
# ==================================================

app = FastAPI(
    title="LearnMate AI",
    description="AI-Powered Personal Learning Assistant",
    version="1.0.0",
    docs_url=None if IS_PRODUCTION else "/docs",
    redoc_url=None if IS_PRODUCTION else "/redoc",
    openapi_url=None if IS_PRODUCTION else "/openapi.json",
)


# ==================================================
# CORS
# ==================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS,
    allow_credentials=True,
    allow_methods=[
        "GET",
        "POST",
        "PUT",
        "PATCH",
        "DELETE",
        "OPTIONS",
    ],
    allow_headers=[
        "Authorization",
        "Content-Type",
        "X-CSRF-Token",
    ],
)


# ==================================================
# SECURITY HEADERS
# ==================================================

@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)

    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = (
        "camera=(), microphone=(), geolocation=()"
    )
    response.headers["Content-Security-Policy"] = (
        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
    )

    if IS_PRODUCTION:
        response.headers["Strict-Transport-Security"] = (
            "max-age=31536000; includeSubDomains"
        )

    if request.url.path.startswith("/auth/"):
        response.headers["Cache-Control"] = "no-store"
        response.headers["Pragma"] = "no-cache"

    return response


# ==================================================
# RATE LIMITING
# ==================================================

limiter = Limiter(
    key_func=get_remote_address,
    default_limits=[],
    storage_uri=RATE_LIMIT_STORAGE_URI,
)

app.state.limiter = limiter

app.add_exception_handler(
    RateLimitExceeded,
    _rate_limit_exceeded_handler,
)


# ==================================================
# GENERAL ROUTES
# ==================================================

@app.get("/")
def home():
    return {
        "message": "Welcome to LearnMate AI!",
        "status": "Backend is running",
    }


@app.get("/health")
def health_check(response: Response):
    database_status = "healthy"
    vector_store_status = "healthy"

    try:
        connection = get_db()

        try:
            connection.execute("SELECT 1").fetchone()
        finally:
            connection.close()

    except Exception:
        database_status = "unhealthy"
        logger.exception("Database health check failed")

    try:
        if not check_vector_store():
            vector_store_status = "unhealthy"

    except Exception:
        vector_store_status = "unhealthy"
        logger.exception("Vector store health check failed")

    overall_healthy = (
        database_status == "healthy"
        and vector_store_status == "healthy"
    )

    response.status_code = 200 if overall_healthy else 503

    return {
        "status": "healthy" if overall_healthy else "unhealthy",
        "database": database_status,
        "vector_store": vector_store_status,
    }


# ==================================================
# AUTHENTICATION ROUTES
# ==================================================

@app.post("/auth/register", status_code=201)
@limiter.limit("3/minute")
def register(
    request: Request,
    payload: RegisterRequest,
    _: None = Depends(require_trusted_origin),
):
    password_bytes = payload.password.encode("utf-8")

    if len(password_bytes) > 72:
        raise HTTPException(
            status_code=422,
            detail="Password is too long",
        )

    password_hash = bcrypt.hashpw(
        password_bytes,
        bcrypt.gensalt(rounds=12),
    )

    connection = get_db()

    try:
        connection.execute(
            """
            INSERT INTO users
            (name, email, password_hash, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (
                payload.name,
                payload.email,
                password_hash,
                datetime.now(timezone.utc).isoformat(),
            ),
        )

        connection.commit()

        user = connection.execute(
            """
            SELECT id, name, email
            FROM users
            WHERE email = ?
            """,
            (payload.email,),
        ).fetchone()

    except sqlite3.IntegrityError:
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists",
        )

    finally:
        connection.close()

    return {
        "message": "Account created successfully",
        "user": dict(user),
    }


@app.post("/auth/login")
@limiter.limit("5/minute")
def login(
    request: Request,
    payload: LoginRequest,
    response: Response,
    _: None = Depends(require_trusted_origin),
):
    connection = get_db()

    try:
        user = connection.execute(
            """
            SELECT *
            FROM users
            WHERE email = ?
            """,
            (payload.email,),
        ).fetchone()

    finally:
        connection.close()

    # Verify against a dummy hash when the account does not exist.
    # This reduces timing differences that could reveal valid emails.
    password_hash = (
        user["password_hash"]
        if user is not None
        else DUMMY_PASSWORD_HASH
    )

    try:
        password_valid = bcrypt.checkpw(
            payload.password.encode("utf-8"),
            password_hash,
        )

    except (ValueError, TypeError):
        password_valid = False

    if user is None or not password_valid:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password",
        )

    token = create_access_token(user["id"])
    set_auth_cookie(response, token)

    return {
        "message": "Login successful",
        "user": {
            "id": user["id"],
            "name": user["name"],
            "email": user["email"],
        },
    }


@app.get("/auth/me")
def get_profile(
    current_user: dict = Depends(get_current_user),
):
    return {"user": current_user}


@app.post("/auth/logout")
@limiter.limit("10/minute")
def logout(
    request: Request,
    response: Response,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    current_user: dict = Depends(get_current_user),
):
    token = (
        credentials.credentials
        if credentials
        else request.cookies.get(AUTH_COOKIE_NAME)
    )

    if not token:
        raise HTTPException(
            status_code=401,
            detail="Authentication required",
        )

    revoke_token(token)

    response.delete_cookie(
        key=AUTH_COOKIE_NAME,
        path="/",
        secure=COOKIE_SECURE,
        httponly=True,
        samesite=COOKIE_SAMESITE,
    )

    return {"message": "Logout successful"}


# ==================================================
# PDF UPLOAD
# ==================================================

@app.post("/upload-pdf")
@limiter.limit("5/minute")
async def upload_pdf(
    request: Request,
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
):
    if not file.filename:
        raise HTTPException(
            status_code=400,
            detail="A PDF filename is required",
        )

    safe_filename = file.filename.replace("\\", "/").split("/")[-1]
    safe_filename = "".join(
        char for char in safe_filename
        if ord(char) >= 32 and char not in '<>:"|?*'
    ).strip()

    if (
        not safe_filename
        or len(safe_filename) > 180
        or not safe_filename.lower().endswith(".pdf")
    ):
        raise HTTPException(
            status_code=400,
            detail="Only valid PDF filenames are allowed",
        )

    content = bytearray()

    document = None

    try:
        while True:
            chunk = await file.read(UPLOAD_CHUNK_SIZE)

            if not chunk:
                break

            if len(content) + len(chunk) > MAX_UPLOAD_SIZE:
                raise HTTPException(
                    status_code=413,
                    detail="PDF size must not exceed 10 MB",
                )

            content.extend(chunk)

        if not content.startswith(b"%PDF-"):
            raise HTTPException(
                status_code=400,
                detail="Invalid PDF file",
            )

        document = pymupdf.open(
            stream=bytes(content),
            filetype="pdf",
        )

        total_pages = document.page_count

        if total_pages < 1 or total_pages > MAX_PDF_PAGES:
            raise HTTPException(
                status_code=400,
                detail="PDF must contain between 1 and 100 pages",
            )

        extracted_parts = []
        extracted_size = 0

        for page in document:
            page_text = page.get_text()

            extracted_size += len(page_text.encode("utf-8"))

            if extracted_size > MAX_EXTRACTED_TEXT:
                raise HTTPException(
                    status_code=413,
                    detail="Extracted PDF text exceeds the allowed size",
                )

            extracted_parts.append(page_text)

        document.close()
        document = None

        extracted_text = "\n".join(extracted_parts)

        if not extracted_text.strip():
            raise HTTPException(
                status_code=400,
                detail="No readable text found in PDF",
            )

        chunks = chunk_text(extracted_text)

        if not chunks:
            raise HTTPException(
                status_code=400,
                detail="Unable to create document chunks",
            )

        if len(chunks) > MAX_DOCUMENT_CHUNKS:
            raise HTTPException(
                status_code=413,
                detail="PDF produced too many document chunks",
            )

        embeddings = generate_embeddings(chunks)

        if not embeddings or len(embeddings) != len(chunks):
            raise RuntimeError("Invalid embedding result")

        if not embeddings[0]:
            raise RuntimeError("Empty embedding result")

        document_id = uuid4().hex

        store_chunks(
            chunks=chunks,
            embeddings=embeddings,
            source_filename=safe_filename,
            document_id=document_id,
            user_id=current_user["id"],
        )

        return {
            "message": "PDF uploaded and stored successfully",
            "document_id": document_id,
            "filename": safe_filename,
            "total_pages": total_pages,
            "total_chunks": len(chunks),
            "embeddings_generated": len(embeddings),
            "vector_dimensions": len(embeddings[0]),
        }

    except HTTPException:
        raise

    except Exception:
        logger.exception("PDF processing failed")

        raise HTTPException(
            status_code=500,
            detail="Unable to process and store PDF",
        )

    finally:
        if document is not None:
            document.close()

        await file.close()


# ==================================================
# AI QUESTION ANSWERING
# ==================================================

@app.post("/ask")
@limiter.limit("20/minute")
def ask_question(
    request: Request,
    payload: QuestionRequest,
    current_user: dict = Depends(get_current_user),
):
    total_start = perf_counter()

    try:
        start = perf_counter()

        question_embedding = generate_embeddings(
            [payload.question]
        )[0]

        logger.info(
            "Question embedding completed in %.2fs",
            perf_counter() - start,
        )

        start = perf_counter()

        matches = search_chunks(
            query_embedding=question_embedding,
            n_results=3,
            document_id=payload.document_id,
            user_id=current_user["id"],
        )

        logger.info(
            "Retrieved %s chunks in %.2fs",
            len(matches),
            perf_counter() - start,
        )

        if not matches:
            raise HTTPException(
                status_code=404,
                detail="Document not found or you do not have access to it",
            )

        context = "\n\n".join(
            [
                f"Source: {item['metadata']['source']}\n"
                f"Content: {item['text']}"
                for item in matches
            ]
        )

        start = perf_counter()

        answer = generate_answer(
            question=payload.question,
            context=context,
        )

        logger.info(
            "AI answer generated in %.2fs",
            perf_counter() - start,
        )

        logger.info(
            "Question request completed in %.2fs",
            perf_counter() - total_start,
        )

        return {
            "question": payload.question,
            "answer": answer,
            "document_id": payload.document_id,
            "sources": [
                {
                    "filename": item["metadata"]["source"],
                    "chunk_number": item["metadata"]["chunk_index"] + 1,
                    "distance": item["distance"],
                }
                for item in matches
            ],
        }

    except HTTPException:
        raise

    except Exception:
        logger.exception("AI answer generation failed")

        raise HTTPException(
            status_code=502,
            detail="AI answer generation failed",
        )


# ==================================================
# AI QUIZ GENERATOR
# ==================================================

@app.post("/generate-quiz")
@limiter.limit("5/minute")
def create_quiz(
    request: Request,
    payload: QuizRequest,
    current_user: dict = Depends(get_current_user),
):
    total_start = perf_counter()

    try:
        chunks = get_document_chunks(
            document_id=payload.document_id,
            user_id=current_user["id"],
        )

        if not chunks:
            raise HTTPException(
                status_code=404,
                detail="Document not found or you do not have access to it",
            )

        context = "\n\n".join(
            [
                f"Page/Chunk {item['metadata']['chunk_index'] + 1}:\n"
                f"{item['text']}"
                for item in chunks
            ]
        )

        context = context[:40000]

        questions = generate_quiz(
            context=context,
            total_questions=payload.total_questions,
            pdf_questions=payload.pdf_questions,
            difficulty=payload.difficulty,
        )

        if (
            not isinstance(questions, list)
            or len(questions) != payload.total_questions
        ):
            raise RuntimeError("Invalid generated question count")

        stored_questions = []

        for index, item in enumerate(questions):
            if not isinstance(item, dict):
                raise RuntimeError("Invalid generated question")

            question_text = item.get("question")
            options = item.get("options")
            answer_index = item.get("answer_index")
            explanation = item.get("explanation")
            category = item.get("category")

            if not isinstance(question_text, str) or not question_text.strip():
                raise RuntimeError("Invalid generated question text")

            if (
                not isinstance(options, list)
                or len(options) != 4
                or not all(
                    isinstance(option, str) and option.strip()
                    for option in options
                )
            ):
                raise RuntimeError("Invalid generated answer options")

            if (
                isinstance(answer_index, bool)
                or not isinstance(answer_index, int)
                or answer_index not in range(4)
            ):
                raise RuntimeError("Invalid generated answer index")

            if not isinstance(explanation, str):
                raise RuntimeError("Invalid generated explanation")

            if category not in {"pdf", "extra"}:
                raise RuntimeError("Invalid generated question category")

            stored_questions.append({
                "id": index + 1,
                "question": question_text.strip()[:2000],
                "options": [
                    option.strip()[:1000]
                    for option in options
                ],
                "answer_index": answer_index,
                "explanation": explanation.strip()[:3000],
                "category": category,
            })

        quiz_id = uuid4().hex

        now = datetime.now(timezone.utc)
        expires_at = now + timedelta(hours=2)

        connection = get_db()

        try:
            connection.execute(
                """
                INSERT INTO quiz_sessions (
                    id,
                    user_id,
                    document_id,
                    questions_json,
                    created_at,
                    expires_at
                )
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    quiz_id,
                    current_user["id"],
                    payload.document_id,
                    json.dumps(stored_questions),
                    now.isoformat(),
                    expires_at.isoformat(),
                ),
            )

            connection.commit()

        finally:
            connection.close()

        logger.info(
            "Quiz generation completed in %.2fs",
            perf_counter() - total_start,
        )

        return {
            "quiz_id": quiz_id,
            "document_id": payload.document_id,
            "total_questions": len(stored_questions),
            "pdf_questions": payload.pdf_questions,
            "extra_questions": (
                payload.total_questions - payload.pdf_questions
            ),
            "difficulty": payload.difficulty,
            "questions": [
                {
                    "id": item["id"],
                    "question": item["question"],
                    "options": item["options"],
                    "category": item["category"],
                }
                for item in stored_questions
            ],
        }

    except HTTPException:
        raise

    except Exception:
        logger.exception("AI quiz generation failed")

        raise HTTPException(
            status_code=502,
            detail="AI quiz generation failed. Please try again.",
        )


# ==================================================
# QUIZ SUBMISSION
# ==================================================

@app.post("/submit-quiz")
@limiter.limit("10/minute")
def submit_quiz(
    request: Request,
    payload: QuizSubmitRequest,
    current_user: dict = Depends(get_current_user),
):
    connection = get_db()

    try:
        # Acquire the SQLite write lock before reading the session.
        # This prevents two concurrent submissions from both succeeding.
        connection.execute("BEGIN IMMEDIATE")

        session = connection.execute(
            """
            SELECT *
            FROM quiz_sessions
            WHERE id = ? AND user_id = ?
            """,
            (
                payload.quiz_id,
                current_user["id"],
            ),
        ).fetchone()

        if session is None:
            raise HTTPException(
                status_code=404,
                detail="Quiz not found",
            )

        if session["submitted_at"] is not None:
            raise HTTPException(
                status_code=409,
                detail="This quiz has already been submitted",
            )

        expires_at = datetime.fromisoformat(session["expires_at"])

        if datetime.now(timezone.utc) >= expires_at:
            raise HTTPException(
                status_code=410,
                detail="This quiz has expired. Please generate a new quiz.",
            )

        questions = json.loads(session["questions_json"])

        if not isinstance(questions, list) or not questions:
            raise HTTPException(
                status_code=500,
                detail="Quiz data is invalid",
            )

        expected_ids = {
            item["id"] for item in questions
        }

        submitted_ids = set(payload.answers.keys())

        if submitted_ids != expected_ids:
            raise HTTPException(
                status_code=422,
                detail="Please submit an answer for every question",
            )

        score = 0
        results = []

        for question in questions:
            question_id = question["id"]

            selected_index = payload.answers[question_id]
            answer_index = question["answer_index"]

            is_correct = selected_index == answer_index

            if is_correct:
                score += 1

            results.append({
                "id": question_id,
                "question": question["question"],
                "options": question["options"],
                "selected_index": selected_index,
                "answer_index": answer_index,
                "correct": is_correct,
                "explanation": question["explanation"],
                "category": question["category"],
            })

        total_questions = len(questions)

        percentage = round(
            (score / total_questions) * 100,
            1,
        )

        submitted_at = datetime.now(timezone.utc).isoformat()

        update = connection.execute(
            """
            UPDATE quiz_sessions
            SET submitted_at = ?
            WHERE id = ?
              AND user_id = ?
              AND submitted_at IS NULL
            """,
            (
                submitted_at,
                payload.quiz_id,
                current_user["id"],
            ),
        )

        if update.rowcount != 1:
            raise HTTPException(
                status_code=409,
                detail="This quiz has already been submitted",
            )

        connection.commit()

        return {
            "quiz_id": payload.quiz_id,
            "score": score,
            "total_questions": total_questions,
            "percentage": percentage,
            "questions": results,
        }

    except Exception:
        if connection.in_transaction:
            connection.rollback()
        raise

    finally:
        connection.close()


# ==================================================
# STUDY PLANNER
# ==================================================

@app.get("/planner")
@limiter.limit("60/minute")
def get_planner(
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["id"]
    connection = get_db()

    try:
        connection.execute(
            """
            INSERT OR IGNORE INTO planner_settings (user_id, goal)
            VALUES (?, 3)
            """,
            (user_id,),
        )

        connection.commit()

        settings = connection.execute(
            """
            SELECT goal
            FROM planner_settings
            WHERE user_id = ?
            """,
            (user_id,),
        ).fetchone()

        task_rows = connection.execute(
            """
            SELECT id, title, day, done, created_at
            FROM planner_tasks
            WHERE user_id = ?
            ORDER BY created_at ASC
            """,
            (user_id,),
        ).fetchall()

        return {
            "goal": settings["goal"],
            "tasks": [
                {
                    "id": task["id"],
                    "title": task["title"],
                    "day": task["day"],
                    "done": bool(task["done"]),
                    "created_at": task["created_at"],
                }
                for task in task_rows
            ],
        }

    finally:
        connection.close()


@app.put("/planner/goal")
@limiter.limit("20/minute")
def update_planner_goal(
    request: Request,
    payload: PlannerGoalUpdate,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["id"]
    connection = get_db()

    try:
        connection.execute(
            """
            INSERT INTO planner_settings (user_id, goal)
            VALUES (?, ?)
            ON CONFLICT(user_id)
            DO UPDATE SET goal = excluded.goal
            """,
            (user_id, payload.goal),
        )

        connection.commit()

        return {
            "message": "Daily study goal updated successfully",
            "goal": payload.goal,
        }

    finally:
        connection.close()


@app.post("/planner/tasks", status_code=201)
@limiter.limit("20/minute")
def create_planner_task(
    request: Request,
    payload: PlannerTaskCreate,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["id"]
    task_id = uuid4().hex
    created_at = datetime.now(timezone.utc).isoformat()

    connection = get_db()

    try:
        connection.execute(
            """
            INSERT INTO planner_tasks
            (id, user_id, title, day, done, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                task_id,
                user_id,
                payload.title,
                payload.day,
                0,
                created_at,
            ),
        )

        connection.commit()

        return {
            "message": "Study task created successfully",
            "task": {
                "id": task_id,
                "title": payload.title,
                "day": payload.day,
                "done": False,
                "created_at": created_at,
            },
        }

    finally:
        connection.close()


@app.patch("/planner/tasks/{task_id}")
@limiter.limit("30/minute")
def update_planner_task(
    request: Request,
    task_id: str,
    payload: PlannerTaskUpdate,
    current_user: dict = Depends(get_current_user),
):
    if not DOCUMENT_ID_PATTERN.fullmatch(task_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid task ID",
        )

    user_id = current_user["id"]
    connection = get_db()

    try:
        cursor = connection.execute(
            """
            UPDATE planner_tasks
            SET done = ?
            WHERE id = ? AND user_id = ?
            """,
            (
                int(payload.done),
                task_id,
                user_id,
            ),
        )

        connection.commit()

        if cursor.rowcount == 0:
            raise HTTPException(
                status_code=404,
                detail="Task not found or you do not have access to it",
            )

        task = connection.execute(
            """
            SELECT id, title, day, done, created_at
            FROM planner_tasks
            WHERE id = ? AND user_id = ?
            """,
            (task_id, user_id),
        ).fetchone()

        return {
            "message": "Study task updated successfully",
            "task": {
                "id": task["id"],
                "title": task["title"],
                "day": task["day"],
                "done": bool(task["done"]),
                "created_at": task["created_at"],
            },
        }

    finally:
        connection.close()


@app.delete("/planner/tasks/{task_id}")
@limiter.limit("20/minute")
def delete_planner_task(
    request: Request,
    task_id: str,
    current_user: dict = Depends(get_current_user),
):
    if not DOCUMENT_ID_PATTERN.fullmatch(task_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid task ID",
        )

    user_id = current_user["id"]
    connection = get_db()

    try:
        cursor = connection.execute(
            """
            DELETE FROM planner_tasks
            WHERE id = ? AND user_id = ?
            """,
            (task_id, user_id),
        )

        connection.commit()

        if cursor.rowcount == 0:
            raise HTTPException(
                status_code=404,
                detail="Task not found or you do not have access to it",
            )

        return {
            "message": "Study task deleted successfully",
            "task_id": task_id,
        }

    finally:
        connection.close()
