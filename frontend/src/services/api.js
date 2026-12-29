
import axios from 'axios';

const BASE_URL =
    import.meta.env.VITE_API_BASE_URL ||
'https://learnmate-ai-backend-k2gw.onrender.com';

const client = axios.create({
    baseURL: BASE_URL,
    timeout: 60000,
    withCredentials: true,
});

export function getApiBaseUrl() {
    return BASE_URL;
}

// Authentication API

export async function registerUser(name, email, password) {
    const res = await client.post('/auth/register', {
        name,
        email,
        password,
    });

    return res.data.user;
}

export async function loginUser(email, password) {
    const res = await client.post('/auth/login', {
        email,
        password,
    });

    return res.data;
}

export async function getCurrentUser() {
    const res = await client.get('/auth/me');
    return res.data.user;
}

export async function logoutUser() {
    try {
        await client.post('/auth/logout');
        return true;
    } catch (error) {
        if (
            axios.isAxiosError(error) &&
            error.response?.status === 401
        ) {
            return true;
        }

        return false;
    }
}

// PDF Upload API

export async function uploadPdf(file) {
    const form = new FormData();
    form.append('file', file);

    const res = await client.post('/upload-pdf', form);
    const d = res.data;

    return {
        documentId: d.document_id,
        filename: d.filename,
        totalPages: d.total_pages,
        totalChunks: d.total_chunks,
        embeddingsGenerated: d.embeddings_generated,
        vectorDimensions: d.vector_dimensions,
    };
}

// AI Tutor API

export async function askQuestion(documentId, question) {
    const res = await client.post('/ask', {
        document_id: documentId,
        question,
    });

    return {
        answer: res.data.answer,
        sources: Array.isArray(res.data.sources)
            ? res.data.sources
            : [],
    };
}

// Backend Health Check

export async function checkHealth() {
    try {
        await client.get('/health', { timeout: 5000 });
        return true;
    } catch {
        return false;
    }
}

// Error Handling

export function getErrorMessage(err) {
    if (axios.isAxiosError(err)) {
        if (err.code === 'ECONNABORTED') {
            return 'The request timed out. Please try again.';
        }

        if (!err.response) {
            return (
                'Cannot reach the backend. Make sure your FastAPI server is running at ' +
                BASE_URL
            );
        }

        const detail =
            err.response.data?.detail ??
            err.response.data?.message;

        if (typeof detail === 'string') {
            return detail;
        }

        return `Server error (${err.response.status}). Please try again.`;
    }

    return 'Something went wrong. Please try again.';
}

// Quiz Generation API

export async function generateQuiz(
    documentId,
    totalQuestions,
    pdfQuestions,
    difficulty
) {
    const response = await client.post('/generate-quiz', {
        document_id: documentId,
        total_questions: totalQuestions,
        pdf_questions: pdfQuestions,
        difficulty,
    });

    return response.data;
}

// Secure Quiz Submission API

export async function submitQuiz(quizId, answers) {
    const response = await client.post('/submit-quiz', {
        quiz_id: quizId,
        answers,
    });

    return response.data;
}

// Study Planner API

function mapPlannerTask(task) {
    return {
        id: task.id,
        title: task.title,
        day: task.day,
        done: Boolean(task.done),
        createdAt: task.created_at,
    };
}

export async function getPlanner() {
    const res = await client.get('/planner');

    return {
        goal: res.data.goal,
        tasks: Array.isArray(res.data.tasks)
            ? res.data.tasks.map(mapPlannerTask)
            : [],
    };
}

export async function updatePlannerGoal(goal) {
    const res = await client.put('/planner/goal', { goal });
    return res.data.goal;
}

export async function createPlannerTask(title, day) {
    const res = await client.post('/planner/tasks', {
        title,
        day,
    });

    return mapPlannerTask(res.data.task);
}

export async function updatePlannerTask(taskId, done) {
    const res = await client.patch(
        `/planner/tasks/${encodeURIComponent(taskId)}`,
        { done }
    );

    return mapPlannerTask(res.data.task);
}

export async function deletePlannerTask(taskId) {
    await client.delete(
        `/planner/tasks/${encodeURIComponent(taskId)}`
    );
}
