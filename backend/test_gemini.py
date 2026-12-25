
from services.gemini_service import generate_answer


question = "What is Retrieval Augmented Generation?"

context = """
Retrieval Augmented Generation (RAG) is a technique
that retrieves relevant information from external
documents and provides that information to a language
model to generate context-aware answers.
"""

answer = generate_answer(question, context)

print("\nQUESTION:")
print(question)

print("\nGEMINI ANSWER:")
print(answer)

print("\nGemini connection successful!")
