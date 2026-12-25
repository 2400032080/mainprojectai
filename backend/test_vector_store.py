from services.embedding_service import generate_embeddings
from services.vector_store import (
    store_chunks,
    search_chunks,
    client
)

texts = [
    "Machine learning helps computers learn from data.",
    "Deep learning uses neural networks.",
    "RAG retrieves information from documents."
]

document_id = "test_document"
user_id = 999999
collection_name = "learnmate_test"

try:
    vectors = generate_embeddings(texts)

    store_chunks(
        chunks=texts,
        embeddings=vectors,
        source_filename="test.pdf",
        document_id=document_id,
        user_id=user_id,
        collection_name=collection_name
    )

    query = "How does a computer learn from information?"
    query_vector = generate_embeddings([query])[0]

    results = search_chunks(
        query_embedding=query_vector,
        n_results=2,
        document_id=document_id,
        user_id=user_id,
        collection_name=collection_name
    )

    print("\nSEARCH RESULTS:")
    for result in results:
        print("\nText:", result["text"])
        print("Distance:", result["distance"])

    print("\nChromaDB test completed successfully!")

finally:
    try:
        client.delete_collection(collection_name)
    except Exception:
        pass
