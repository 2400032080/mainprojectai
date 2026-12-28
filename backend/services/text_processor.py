
MAX_TEXT_CHARACTERS = 5 * 1024 * 1024
MAX_CHUNK_SIZE = 1000


def chunk_text(
    text: str,
    chunk_size: int = 120,
    overlap: int = 20,
) -> list[str]:

    if not isinstance(text, str):
        raise ValueError("Input text must be a string")

    if not text.strip():
        return []

    if len(text) > MAX_TEXT_CHARACTERS:
        raise ValueError("Input text exceeds the allowed size")

    if (
        isinstance(chunk_size, bool)
        or not isinstance(chunk_size, int)
        or not 1 <= chunk_size <= MAX_CHUNK_SIZE
    ):
        raise ValueError("Invalid chunk size")

    if (
        isinstance(overlap, bool)
        or not isinstance(overlap, int)
        or overlap < 0
        or overlap >= chunk_size
    ):
        raise ValueError("Invalid overlap value")

    # Remove null bytes and normalize line endings without
    # removing ordinary PDF content.
    text = text.replace("\x00", " ")
    text = text.replace("\r\n", "\n").replace("\r", "\n")

    words = text.split()

    if not words:
        return []

    chunks = []
    start = 0

    while start < len(words):
        end = min(start + chunk_size, len(words))

        chunk = " ".join(words[start:end])

        if chunk:
            chunks.append(chunk)

        if end == len(words):
            break

        start = end - overlap

    return chunks
