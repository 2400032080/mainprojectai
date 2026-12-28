
import os
import re
import sqlite3
from pathlib import Path
from datetime import datetime, timedelta, timezone
from uuid import uuid4
from time import perf_counter

import bcrypt
import jwt
import pymupdf

from fastapi import (
    FastAPI,
    UploadFile,
    File,
    HTTPException,
    Depends,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field, model_validator

from services.text_processor import chunk_text
from services.embedding_service import generate_embeddings
from services.vector_store import (
    store_chunks,
    search_chunks,
    get_document_chunks,
)
from services.gemini_service import (
    generate_answer,
    generate_quiz,
)


# --------------------------------------------------
# Configuration
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = BASE_DIR / "learnmate_users.db"

JWT_ALGORITHM = "HS256"
JWT_EXPIRY_MINUTES = 60

security = HTTPBearer(auto_error=False)


# --------------------------------------------------
# Database
# --------------------------------------------------

def get_db():
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def initialize_database():
    connection = get_db()

    try:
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

        connection.commit()

    finally:
        connection.close()


initialize_database()


# --------------------------------------------------
# Authentication helpers
# --------------------------------------------------

def get_jwt_secret():
    secret = os.getenv("JWT_SECRET_KEY")

    if not secret or len(secret) < 32:
        raise RuntimeError(
            "JWT_SECRET_KEY is missing or too short. "
            "Configure it in the backend .env file."
        )

    return secret


def create_access_token(user_id: int):
    expires_at = datetime.now(timezone.utc) + timedelta(
        minutes=JWT_EXPIRY_MINUTES
    )

    payload = {
        "sub": str(user_id),
        "exp": expires_at,
    }

    return jwt.encode(
        payload,
        get_jwt_secret(),
        algorithm=JWT_ALGORITHM,
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Authentication required",
        )

    try:
        payload = jwt.decode(
            credentials.credentials,
            get_jwt_secret(),
            algorithms=[JWT_ALGORITHM],
        )

        user_id = int(payload["sub"])

    except (jwt.InvalidTokenError, KeyError, ValueError):
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired authentication token",
        )

    connection = get_db()

    try:
        user = connection.execute(
            "SELECT id, name, email FROM users WHERE id = ?",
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


# --------------------------------------------------
# Request models
# --------------------------------------------------

class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=8, max_length=72)


class LoginRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=1, max_length=72)


class QuestionRequest(BaseModel):
    document_id: str
    question: str = Field(min_length=2, max_length=2000)


class QuizRequest(BaseModel):
    document_id: str
    total_questions: int = Field(ge=3, le=30)
    pdf_questions: int = Field(ge=0, le=30)
    difficulty: str

    @model_validator(mode="after")
    def validate_quiz_settings(self):
        if self.pdf_questions > self.total_questions:
            raise ValueError(
                "PDF question count cannot exceed total questions"
            )

        if self.difficulty not in ("easy", "medium", "hard"):
            raise ValueError(
                "Difficulty must be easy, medium, or hard"
            )

        return self


# Study Planner models

class PlannerTaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    day: int = Field(ge=0, le=6)


class PlannerGoalUpdate(BaseModel):
    goal: int = Field(ge=1, le=12)


class PlannerTaskUpdate(BaseModel):
    done: bool


# --------------------------------------------------
# FastAPI application
# --------------------------------------------------

app = FastAPI(
    title="LearnMate AI",
    description="AI-Powered Personal Learning Assistant",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------
# General routes
# --------------------------------------------------

@app.get("/")
def home():
    return {
        "message": "Welcome to LearnMate AI!",
        "status": "Backend is running",
    }


@app.get("/health")
def health_check():
    return {"status": "healthy"}


# --------------------------------------------------
# Authentication routes
# --------------------------------------------------

@app.post("/auth/register", status_code=201)
def register(request: RegisterRequest):

    name = request.name.strip()
    email = request.email.strip().lower()
    password = request.password

    if len(name) < 2:
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid name",
        )

    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid email address",
        )

    if len(password.encode("utf-8")) > 72:
        raise HTTPException(
            status_code=400,
            detail="Password is too long",
        )

    password_hash = bcrypt.hashpw(
        password.encode("utf-8"),
        bcrypt.gensalt(),
    )

    connection = get_db()

    try:
        connection.execute(
            """
            INSERT INTO users (name, email, password_hash, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (
                name,
                email,
                password_hash,
                datetime.now(timezone.utc).isoformat(),
            ),
        )
        connection.commit()

        user = connection.execute(
            "SELECT id, name, email FROM users WHERE email = ?",
            (email,),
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
def login(request: LoginRequest):

    email = request.email.strip().lower()

    connection = get_db()

    try:
        user = connection.execute(
            "SELECT * FROM users WHERE email = ?",
            (email,),
        ).fetchone()
    finally:
        connection.close()

    if user is None:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password",
        )

    try:
        password_valid = bcrypt.checkpw(
            request.password.encode("utf-8"),
            user["password_hash"],
        )
    except ValueError:
        password_valid = False

    if not password_valid:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password",
        )

    token = create_access_token(user["id"])

    return {
        "message": "Login successful",
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user["id"],
            "name": user["name"],
            "email": user["email"],
        },
    }


@app.get("/auth/me")
def get_profile(current_user: dict = Depends(get_current_user)):
    return {"user": current_user}


# --------------------------------------------------
# PDF upload - Authentication required
# --------------------------------------------------

@app.post("/upload-pdf")
async def upload_pdf(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
):

    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Only PDF files are allowed",
        )

    content = await file.read()

    if len(content) > 10 * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail="PDF size must be below 10 MB",
        )

    if not content.startswith(b"%PDF-"):
        raise HTTPException(
            status_code=400,
            detail="Invalid PDF file",
        )

    document = None

    try:
        document = pymupdf.open(
            stream=content,
            filetype="pdf",
        )

        total_pages = document.page_count

        if total_pages == 0 or total_pages > 100:
            raise HTTPException(
                status_code=400,
                detail="PDF must contain between 1 and 100 pages",
            )

        extracted_text = ""

        for page in document:
            extracted_text += page.get_text() + "\n"

        document.close()
        document = None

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

        embeddings = generate_embeddings(chunks)
        document_id = uuid4().hex

        store_chunks(
            chunks=chunks,
            embeddings=embeddings,
            source_filename=file.filename,
            document_id=document_id,
            user_id=current_user["id"],
        )

        return {
            "message": "PDF uploaded and stored successfully",
            "document_id": document_id,
            "filename": file.filename,
            "total_pages": total_pages,
            "total_chunks": len(chunks),
            "embeddings_generated": len(embeddings),
            "vector_dimensions": len(embeddings[0]),
        }

    except HTTPException:
        raise

    except Exception as error:
        print(
            f"[UPLOAD ERROR] {type(error).__name__}: {error}",
            flush=True,
        )

        raise HTTPException(
            status_code=500,
            detail="Unable to process and store PDF",
        )

    finally:
        if document is not None:
            document.close()


# --------------------------------------------------
# AI question answering - Ownership verification
# --------------------------------------------------

@app.post("/ask")
def ask_question(
    request: QuestionRequest,
    current_user: dict = Depends(get_current_user),
):

    total_start = perf_counter()

    try:
        print("\n[ASK] Request received", flush=True)

        start = perf_counter()
        print("[1] Generating question embedding...", flush=True)

        question_embedding = generate_embeddings(
            [request.question]
        )[0]

        print(
            f"[1] Completed: {perf_counter() - start:.2f}s",
            flush=True,
        )

        start = perf_counter()
        print("[2] Searching ChromaDB with ownership filter...", flush=True)

        matches = search_chunks(
            query_embedding=question_embedding,
            n_results=3,
            document_id=request.document_id,
            user_id=current_user["id"],
        )

        print(
            f"[2] Retrieved {len(matches)} chunks "
            f"in {perf_counter() - start:.2f}s",
            flush=True,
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
        print("[3] Sending request to Gemini...", flush=True)

        answer = generate_answer(
            question=request.question,
            context=context,
        )

        print(
            f"[3] Gemini completed: {perf_counter() - start:.2f}s",
            flush=True,
        )

        print(
            f"[SUCCESS] Total: {perf_counter() - total_start:.2f}s",
            flush=True,
        )

        return {
            "question": request.question,
            "answer": answer,
            "document_id": request.document_id,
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

    except Exception as error:
        print(
            f"[ERROR] {type(error).__name__}: {error}",
            flush=True,
        )

        raise HTTPException(
            status_code=502,
            detail="AI answer generation failed",
        )


# --------------------------------------------------
# AI Quiz Generator - Authentication and ownership
# --------------------------------------------------

@app.post("/generate-quiz")
def create_quiz(
    request: QuizRequest,
    current_user: dict = Depends(get_current_user),
):

    total_start = perf_counter()

    try:
        print("\n[QUIZ] Generation request received", flush=True)

        chunks = get_document_chunks(
            document_id=request.document_id,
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

        print(
            f"[QUIZ] Retrieved {len(chunks)} chunks",
            flush=True,
        )

        print(
            f"[QUIZ] Requested {request.total_questions} questions "
            f"({request.pdf_questions} PDF, "
            f"{request.total_questions - request.pdf_questions} extra)",
            flush=True,
        )

        questions = generate_quiz(
            context=context,
            total_questions=request.total_questions,
            pdf_questions=request.pdf_questions,
            difficulty=request.difficulty,
        )

        print(
            f"[QUIZ] Generated {len(questions)} questions "
            f"in {perf_counter() - total_start:.2f}s",
            flush=True,
        )

        return {
            "document_id": request.document_id,
            "total_questions": len(questions),
            "pdf_questions": request.pdf_questions,
            "extra_questions": (
                request.total_questions - request.pdf_questions
            ),
            "difficulty": request.difficulty,
            "questions": [
                {
                    "id": index + 1,
                    "question": item["question"],
                    "options": item["options"],
                    "answer_index": item["answer_index"],
                    "explanation": item["explanation"],
                    "category": item["category"],
                }
                for index, item in enumerate(questions)
            ],
        }

    except HTTPException:
        raise

    except Exception as error:
        print(
            f"[QUIZ ERROR] {type(error).__name__}: {error}",
            flush=True,
        )

        raise HTTPException(
            status_code=502,
            detail="AI quiz generation failed. Please try again.",
        )


# --------------------------------------------------
# Study Planner - Authenticated user-specific data
# --------------------------------------------------

@app.get("/planner")
def get_planner(
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["id"]
    connection = get_db()

    try:
        # Create default settings for this user if they do not exist.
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

        tasks = [
            {
                "id": task["id"],
                "title": task["title"],
                "day": task["day"],
                "done": bool(task["done"]),
                "created_at": task["created_at"],
            }
            for task in task_rows
        ]

        return {
            "goal": settings["goal"],
            "tasks": tasks,
        }

    finally:
        connection.close()


@app.put("/planner/goal")
def update_planner_goal(
    request: PlannerGoalUpdate,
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
            (user_id, request.goal),
        )

        connection.commit()

        return {
            "message": "Daily study goal updated successfully",
            "goal": request.goal,
        }

    finally:
        connection.close()


@app.post("/planner/tasks", status_code=201)
def create_planner_task(
    request: PlannerTaskCreate,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["id"]
    title = request.title.strip()

    if not title:
        raise HTTPException(
            status_code=400,
            detail="Task title cannot be empty",
        )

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
                title,
                request.day,
                0,
                created_at,
            ),
        )

        connection.commit()

        return {
            "message": "Study task created successfully",
            "task": {
                "id": task_id,
                "title": title,
                "day": request.day,
                "done": False,
                "created_at": created_at,
            },
        }

    finally:
        connection.close()


@app.patch("/planner/tasks/{task_id}")
def update_planner_task(
    task_id: str,
    request: PlannerTaskUpdate,
    current_user: dict = Depends(get_current_user),
):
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
                int(request.done),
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
def delete_planner_task(
    task_id: str,
    current_user: dict = Depends(get_current_user),
):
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
