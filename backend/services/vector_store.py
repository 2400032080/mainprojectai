
import math
import os
import re
from pathlib import Path


import chromadb



BASE_DIR = Path(__file__).resolve().parents[1]
DB_PATH = Path(
    os.getenv("CHROMA_DB_PATH", str(BASE_DIR / "chroma_db"))
)
DB_PATH.mkdir(parents=True, exist_ok=True)

COLLECTION_NAME = "learnmate_documents"
DOCUMENT_ID_PATTERN = re.compile(r"^[0-9a-fA-F]{32}$")


client = chromadb.PersistentClient(path=str(DB_PATH))


def get_collection(name=COLLECTION_NAME):
    return client.get_or_create_collection(
        name=name,
        metadata={"hnsw:space": "cosine"},
    )


def validate_embedding(embedding):
    if not isinstance(embedding, (list, tuple)) or not embedding:
        raise ValueError("Embedding must be a non-empty list")

    cleaned = []

    for value in embedding:
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError("Embedding contains an invalid value")

        number = float(value)

        if not math.isfinite(number):
            raise ValueError("Embedding contains a non-finite value")

        cleaned.append(number)

    return cleaned


def validate_document_id(document_id):
    if (
        not isinstance(document_id, str)
        or not DOCUMENT_ID_PATTERN.fullmatch(document_id)
    ):
        raise ValueError("Invalid document ID")


def validate_user_id(user_id):
    if (
        isinstance(user_id, bool)
        or not isinstance(user_id, int)
        or user_id <= 0
    ):
        raise ValueError("Invalid user ID")


def store_chunks(
    chunks: list[str],
    embeddings: list[list[float]],
    source_filename: str,
    document_id: str,
    user_id: int,
    collection_name=COLLECTION_NAME,
):
    validate_document_id(document_id)
    validate_user_id(user_id)

    if not isinstance(source_filename, str) or not source_filename.strip():
        raise ValueError("Invalid source filename")

    if not isinstance(chunks, list) or not isinstance(embeddings, list):
        raise ValueError("Chunks and embeddings must be lists")

    if len(chunks) != len(embeddings):
        raise ValueError("Chunks and embeddings count must match")

    if not chunks:
        return []

    if len(chunks) > 5000:
        raise ValueError("Document contains too many chunks")

    if not all(isinstance(chunk, str) and chunk.strip() for chunk in chunks):
        raise ValueError("Document contains invalid chunks")

    validated_embeddings = [
        validate_embedding(embedding)
        for embedding in embeddings
    ]

    dimensions = len(validated_embeddings[0])

    if any(len(embedding) != dimensions for embedding in validated_embeddings):
        raise ValueError("Embedding dimensions do not match")

    collection = get_collection(collection_name)

    ids = [
        f"{document_id}_{index}"
        for index in range(len(chunks))
    ]

    metadatas = [
        {
            "document_id": document_id,
            "user_id": user_id,
            "source": source_filename[:180],
            "chunk_index": index,
        }
        for index in range(len(chunks))
    ]

    collection.upsert(
        ids=ids,
        embeddings=validated_embeddings,
        documents=chunks,
        metadatas=metadatas,
    )

    return ids


def search_chunks(
    query_embedding: list[float],
    n_results: int,
    document_id: str,
    user_id: int,
    collection_name=COLLECTION_NAME,
):
    validate_document_id(document_id)
    validate_user_id(user_id)

    if (
        isinstance(n_results, bool)
        or not isinstance(n_results, int)
        or not 1 <= n_results <= 20
    ):
        raise ValueError("Invalid search result count")

    validated_query = validate_embedding(query_embedding)

    collection = get_collection(collection_name)

    if collection.count() == 0:
        return []

    results = collection.query(
        query_embeddings=[validated_query],
        n_results=n_results,
        where={
            "$and": [
                {"document_id": document_id},
                {"user_id": user_id},
            ]
        },
        include=[
            "documents",
            "metadatas",
            "distances",
        ],
    )

    ids = results.get("ids") or []

    if not ids or not ids[0]:
        return []

    documents = results.get("documents") or []
    metadatas = results.get("metadatas") or []
    distances = results.get("distances") or []

    matches = []

    for index, chunk_id in enumerate(ids[0]):
        if (
            not documents
            or not metadatas
            or not distances
            or documents[0][index] is None
            or metadatas[0][index] is None
        ):
            continue

        metadata = metadatas[0][index]

        # Defensive ownership verification in addition to Chroma filtering.
        if (
            metadata.get("document_id") != document_id
            or metadata.get("user_id") != user_id
        ):
            continue

        matches.append({
            "text": documents[0][index],
            "metadata": metadata,
            "distance": distances[0][index],
        })

    return matches


def get_document_chunks(
    document_id: str,
    user_id: int,
    collection_name=COLLECTION_NAME,
):
    validate_document_id(document_id)
    validate_user_id(user_id)

    collection = get_collection(collection_name)

    results = collection.get(
        where={
            "$and": [
                {"document_id": document_id},
                {"user_id": user_id},
            ]
        },
        include=[
            "documents",
            "metadatas",
        ],
    )

    chunks = []

    ids = results.get("ids") or []
    documents = results.get("documents") or []
    metadatas = results.get("metadatas") or []

    for index in range(len(ids)):
        if (
            not documents
            or not metadatas
            or documents[index] is None
            or metadatas[index] is None
        ):
            continue

        metadata = metadatas[index]

        if (
            metadata.get("document_id") != document_id
            or metadata.get("user_id") != user_id
        ):
            continue

        chunks.append({
            "text": documents[index],
            "metadata": metadata,
        })

    chunks.sort(
        key=lambda item: item["metadata"].get("chunk_index", 0)
    )

    return chunks


def check_vector_store():
    collection = get_collection()
    collection.count()
    return True
