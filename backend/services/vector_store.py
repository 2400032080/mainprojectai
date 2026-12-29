
import math
import re

from pgvector import Vector
from services.database import get_db


DOCUMENT_ID_PATTERN = re.compile(r"^[a-f0-9]{32}$")
MAX_DOCUMENT_CHUNKS = 5000
STORAGE_BATCH_SIZE = 16


def validate_embedding(embedding):
    if not isinstance(embedding, (list, tuple)) or len(embedding) != 384:
        raise ValueError("Embedding must contain exactly 384 dimensions")

    values = []

    for value in embedding:
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError("Embedding values must be numeric")

        value = float(value)

        if not math.isfinite(value):
            raise ValueError("Embedding values must be finite")

        values.append(value)

    return values


def validate_document_id(document_id):
    if not isinstance(document_id, str) or not DOCUMENT_ID_PATTERN.fullmatch(document_id):
        raise ValueError("Invalid document ID")


def validate_user_id(user_id):
    if isinstance(user_id, bool) or not isinstance(user_id, int) or user_id <= 0:
        raise ValueError("Invalid user ID")


def _validate_storage_inputs(chunks, source_filename, document_id, user_id):
    validate_document_id(document_id)
    validate_user_id(user_id)

    if not isinstance(source_filename, str) or not source_filename.strip():
        raise ValueError("Invalid source filename")

    if len(chunks) > MAX_DOCUMENT_CHUNKS:
        raise ValueError("Too many chunks")

    source_filename = source_filename.strip()[:180]

    for chunk in chunks:
        if not isinstance(chunk, str) or not chunk.strip():
            raise ValueError("Invalid chunk content")

    return source_filename


def store_chunks(
    chunks,
    embeddings,
    source_filename,
    document_id,
    user_id,
):
    if len(chunks) != len(embeddings):
        raise ValueError("Chunks and embeddings count mismatch")

    source_filename = _validate_storage_inputs(
        chunks, source_filename, document_id, user_id
    )

    connection = get_db()

    try:
        with connection.cursor() as cursor:
            for index, (chunk, embedding) in enumerate(zip(chunks, embeddings)):
                vector = validate_embedding(embedding)

                cursor.execute(
                    """
                    INSERT INTO document_chunks
                    (id, document_id, user_id, source, chunk_index, content, embedding)
                    VALUES (%s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (id) DO NOTHING
                    """,
                    (
                        f"{document_id}_{index}",
                        document_id,
                        user_id,
                        source_filename,
                        index,
                        chunk,
                        Vector(vector),
                    ),
                )

        connection.commit()

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


def store_embedding_batches(
    chunks,
    embedding_batches,
    source_filename,
    document_id,
    user_id,
):
    source_filename = _validate_storage_inputs(
        chunks, source_filename, document_id, user_id
    )

    connection = get_db()
    expected_start = 0

    try:
        with connection.cursor() as cursor:
            for start, embeddings in embedding_batches:
                if start != expected_start:
                    raise ValueError("Unexpected embedding batch position")

                if not embeddings or len(embeddings) > STORAGE_BATCH_SIZE:
                    raise ValueError("Invalid embedding batch size")

                end = start + len(embeddings)

                if end > len(chunks):
                    raise ValueError("Embedding batch exceeds chunk count")

                for index in range(start, end):
                    vector = validate_embedding(embeddings[index - start])

                    cursor.execute(
                        """
                        INSERT INTO document_chunks
                        (id, document_id, user_id, source, chunk_index, content, embedding)
                        VALUES (%s, %s, %s, %s, %s, %s, %s)
                        ON CONFLICT (id) DO NOTHING
                        """,
                        (
                            f"{document_id}_{index}",
                            document_id,
                            user_id,
                            source_filename,
                            index,
                            chunks[index],
                            Vector(vector),
                        ),
                    )

                expected_start = end

        if expected_start != len(chunks):
            raise ValueError("Not all document chunks received embeddings")

        connection.commit()

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


def search_chunks(query_embedding, n_results=3, document_id=None, user_id=None):
    validate_user_id(user_id)
    query_vector = validate_embedding(query_embedding)

    if isinstance(n_results, bool) or not isinstance(n_results, int) or not 1 <= n_results <= 20:
        raise ValueError("Invalid result count")

    if document_id is not None:
        validate_document_id(document_id)

    connection = get_db()

    try:
        with connection.cursor() as cursor:
            if document_id:
                cursor.execute(
                    """
                    SELECT content, document_id, user_id, source,
                           chunk_index,
                           embedding <=> %s AS distance
                    FROM document_chunks
                    WHERE user_id = %s AND document_id = %s
                    ORDER BY embedding <=> %s
                    LIMIT %s
                    """,
                    (
                        Vector(query_vector),
                        user_id,
                        document_id,
                        Vector(query_vector),
                        n_results,
                    ),
                )
            else:
                cursor.execute(
                    """
                    SELECT content, document_id, user_id, source,
                           chunk_index,
                           embedding <=> %s AS distance
                    FROM document_chunks
                    WHERE user_id = %s
                    ORDER BY embedding <=> %s
                    LIMIT %s
                    """,
                    (
                        Vector(query_vector),
                        user_id,
                        Vector(query_vector),
                        n_results,
                    ),
                )

            rows = cursor.fetchall()

            return [
                {
                    "text": row["content"],
                    "metadata": {
                        "document_id": row["document_id"],
                        "user_id": row["user_id"],
                        "source": row["source"],
                        "chunk_index": row["chunk_index"],
                    },
                    "distance": float(row["distance"]),
                }
                for row in rows
            ]

    finally:
        connection.close()


def get_document_chunks(document_id, user_id):
    validate_document_id(document_id)
    validate_user_id(user_id)

    connection = get_db()

    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT content, document_id, user_id, source, chunk_index
                FROM document_chunks
                WHERE document_id = %s AND user_id = %s
                ORDER BY chunk_index
                """,
                (document_id, user_id),
            )

            rows = cursor.fetchall()

            return [
                {
                    "text": row["content"],
                    "metadata": {
                        "document_id": row["document_id"],
                        "user_id": row["user_id"],
                        "source": row["source"],
                        "chunk_index": row["chunk_index"],
                    },
                }
                for row in rows
            ]

    finally:
        connection.close()


def check_vector_store():
    connection = get_db()

    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT COUNT(*) AS total FROM document_chunks")
            cursor.fetchone()
        return True
    finally:
        connection.close()
