
import chromadb
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parents[1]
DB_PATH = BASE_DIR / "chroma_db"

client = chromadb.PersistentClient(
    path=str(DB_PATH)
)


def get_collection(name="learnmate_documents"):
    return client.get_or_create_collection(
        name=name,
        metadata={"hnsw:space": "cosine"}
    )


def store_chunks(
    chunks: list[str],
    embeddings: list[list[float]],
    source_filename: str,
    document_id: str,
    user_id: int,
    collection_name="learnmate_documents"
):
    if len(chunks) != len(embeddings):
        raise ValueError("Chunks and embeddings count must match")

    if not chunks:
        return []

    collection = get_collection(collection_name)

    ids = [
        f"{document_id}_{i}"
        for i in range(len(chunks))
    ]

    metadatas = [
        {
            "document_id": document_id,
            "user_id": user_id,
            "source": source_filename,
            "chunk_index": i
        }
        for i in range(len(chunks))
    ]

    collection.upsert(
        ids=ids,
        embeddings=embeddings,
        documents=chunks,
        metadatas=metadatas
    )

    return ids


def search_chunks(
    query_embedding: list[float],
    n_results: int,
    document_id: str,
    user_id: int,
    collection_name="learnmate_documents"
):
    collection = get_collection(collection_name)

    if collection.count() == 0:
        return []

    search_filter = {
        "$and": [
            {"document_id": document_id},
            {"user_id": user_id}
        ]
    }

    results = collection.query(
        query_embeddings=[query_embedding],
        n_results=n_results,
        where=search_filter,
        include=[
            "documents",
            "metadatas",
            "distances"
        ]
    )

    matches = []

    if not results["ids"] or not results["ids"][0]:
        return []

    for i in range(len(results["ids"][0])):
        matches.append({
            "text": results["documents"][0][i],
            "metadata": results["metadatas"][0][i],
            "distance": results["distances"][0][i]
        })

    return matches

def get_document_chunks(
    document_id: str,
    user_id: int,
    collection_name="learnmate_documents"
):
    collection = get_collection(collection_name)

    results = collection.get(
        where={
            "$and": [
                {"document_id": document_id},
                {"user_id": user_id}
            ]
        },
        include=["documents", "metadatas"]
    )

    chunks = []

    for i in range(len(results["ids"])):
        chunks.append({
            "text": results["documents"][i],
            "metadata": results["metadatas"][i]
        })

    chunks.sort(
        key=lambda item: item["metadata"]["chunk_index"]
    )

    return chunks
