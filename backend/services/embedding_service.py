
from functools import lru_cache

from sentence_transformers import SentenceTransformer


MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"
EMBEDDING_BATCH_SIZE = 16


@lru_cache(maxsize=1)
def get_embedding_model():
    print("Loading embedding model...")
    return SentenceTransformer(MODEL_NAME)


def generate_embedding_batches(
    texts: list[str],
    batch_size: int = EMBEDDING_BATCH_SIZE,
):
    if not texts:
        return

    if (
        isinstance(batch_size, bool)
        or not isinstance(batch_size, int)
        or batch_size < 1
    ):
        raise ValueError("Invalid embedding batch size")

    model = get_embedding_model()

    for start in range(0, len(texts), batch_size):
        batch = texts[start:start + batch_size]

        embeddings = model.encode(
            batch,
            batch_size=batch_size,
            normalize_embeddings=True,
            show_progress_bar=False,
        )

        yield start, embeddings.tolist()


def generate_embeddings(texts: list[str]) -> list[list[float]]:
    if not texts:
        return []

    return [
        embedding
        for _, batch in generate_embedding_batches(texts)
        for embedding in batch
    ]
