# LearnMate AI

**An AI-powered personal learning assistant that helps students learn smarter from their own study materials.**

LearnMate AI is a full-stack application that combines document processing, Retrieval-Augmented Generation (RAG), and generative AI to create a personalized learning experience. Students can upload PDF documents, ask questions about their content, generate quizzes, and organize their learning with a planner.

## Features

### AI Learning Assistant
- Ask questions about uploaded PDF documents.
- Get AI-generated answers using document-based context.
- Retrieve relevant document information through semantic search.

### Document Library
- Upload and manage PDF study materials.
- Process documents into smaller text chunks.
- Generate and store vector embeddings for semantic retrieval.
- Keep document access isolated between users.

### AI Quiz Generator
- Generate quizzes from uploaded PDF content.
- Include additional knowledge-based questions.
- Choose the number of questions and difficulty level.
- Submit answers and receive scores and explanations.
- Evaluate answers securely on the backend.

### Learning Planner
- Set daily learning goals.
- Create and manage study tasks.
- Track task completion and learning progress.

### Authentication and Security
- User registration and login.
- JWT-based authentication using secure HttpOnly cookies.
- Session revocation during logout.
- Password hashing with bcrypt.
- API rate limiting.
- User and document ownership validation.
- Protected quiz answers and server-side evaluation.
- PDF upload validation and size restrictions.
- Restricted CORS origins and security headers.
- Environment-based application configuration.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, JavaScript, Vite |
| Backend | Python, FastAPI |
| AI / LLM | Google Gemini |
| RAG | ChromaDB |
| Embeddings | Sentence Transformers |
| Database | SQLite |
| Authentication | JWT, bcrypt, HttpOnly cookies |
| API | REST |
| Testing | Pytest |
| Version Control | Git, GitHub |

## Architecture

```text
                 LEARNMATE AI
                       |
          +------------+------------+
          |                         |
       Frontend                  Backend
       React                     FastAPI
          |                         |
          |              +----------+----------+
          |              |          |          |
          |           Auth API   Learning    Planner
          |              |        APIs        API
          |              |          |
          |              |      Gemini AI
          |              |          |
          |              |       RAG Pipeline
          |              |          |
          |              |       ChromaDB
          |              |
          +---------- REST API -----+
                       |
                    SQLite
```

## Project Structure

```text
LearnMate-AI/
|
|-- backend/
|   |-- main.py
|   |-- tests/
|   |-- requirements.txt
|   |-- ...
|
|-- frontend/
|   |-- src/
|   |-- public/
|   |-- package.json
|   |-- ...
|
|-- .gitignore
|-- README.md
```

## Getting Started

### Prerequisites

- Python 3.12
- Node.js and npm
- Git
- A Google Gemini API key

### 1. Clone the repository

```bash
git clone https://github.com/2400032080/mainprojectai.git
cd LearnMate-AI
```

### 2. Backend setup

Open a terminal:

```powershell
cd backend

python -m venv venv
.\venv\Scripts\Activate.ps1

pip install -r requirements.txt
```

Configure the backend environment variables required by the application, including your Gemini API key and authentication settings. Keep secrets in your local environment file and never commit them.

Start the backend:

```powershell
python -m uvicorn main:app --reload
```

Backend URL:

```text
http://localhost:8000
```

Interactive API documentation is available at:

```text
http://localhost:8000/docs
```

### 3. Frontend setup

Open another terminal:

```powershell
cd frontend

npm install
```

Configure the frontend API URL in the frontend `.env` file:

```env
VITE_API_BASE_URL=http://localhost:8000
```

Start the frontend:

```powershell
npm run dev
```

Frontend URL:

```text
http://localhost:5173
```

## Testing

Run backend regression tests from the backend directory:

```powershell
python -m pytest -q
```

Check the backend health endpoint:

```text
http://localhost:8000/health
```

## Security

Security is an important part of LearnMate AI. The application includes:

- Secure session handling and logout revocation.
- Password hashing.
- Authentication and authorization checks.
- Per-user resource ownership validation.
- API rate limiting.
- Input and PDF upload validation.
- Quiz answer protection.
- Server-side quiz scoring.
- CORS restrictions and security response headers.
- Separate development and production configuration.

For production deployment, configure HTTPS, production secrets, trusted frontend origins, and shared rate-limit storage.

## Future Improvements

- Cloud deployment.
- Improved learning analytics and progress visualization.
- Additional document formats.
- More personalized AI learning recommendations.
- Enhanced automated security and integration testing.

## Author

**Chinnu**

GitHub: [2400032080](https://github.com/2400032080)

---

*LearnMate AI — Learn smarter, one document at a time.*
