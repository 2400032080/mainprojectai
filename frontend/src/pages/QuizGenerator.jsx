
import { useEffect, useState } from 'react';
import {
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    ListChecks,
    RotateCcw,
    Trophy,
    XCircle,
    Sparkles,
    LoaderCircle,
    BookOpen,
    Brain,
} from 'lucide-react';

import {
    generateQuiz,
    submitQuiz,
    getErrorMessage,
} from '@/services/api';

import { getDocuments } from '@/services/storage';
import EmptyState from '@/components/ui/EmptyState';

export default function QuizGenerator() {
    const [docs, setDocs] = useState([]);
    const [docId, setDocId] = useState('');
    const [difficulty, setDifficulty] = useState('medium');
    const [count, setCount] = useState(5);
    const [pdfCount, setPdfCount] = useState(3);

    const [stage, setStage] = useState('setup');
    const [questions, setQuestions] = useState([]);
    const [quizId, setQuizId] = useState('');
    const [quizResult, setQuizResult] = useState(null);

    const [current, setCurrent] = useState(0);
    const [answers, setAnswers] = useState({});

    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        const documents = getDocuments();
        setDocs(documents);

        if (documents.length > 0) {
            setDocId(documents[0].id);
        }
    }, []);

    const extraCount = count - pdfCount;

    const startQuiz = async () => {
        if (!docId) {
            setError('Please select a document first.');
            return;
        }

        setLoading(true);
        setError('');
        setQuizResult(null);
        setQuizId('');

        try {
            const result = await generateQuiz(
                docId,
                count,
                pdfCount,
                difficulty
            );

            if (!result.quiz_id || !Array.isArray(result.questions)) {
                throw new Error('Invalid quiz response from server.');
            }

            // Only public question data is stored in frontend state.
            // Correct answers and explanations remain on the backend.
            const generatedQuestions = result.questions.map((q) => ({
                id: q.id,
                question: q.question,
                options: q.options,
                category: q.category,
            }));

            setQuizId(result.quiz_id);
            setQuestions(generatedQuestions);
            setAnswers({});
            setCurrent(0);
            setStage('running');
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    const finishQuiz = async () => {
        if (!quizId || !allAnswered || submitting) {
            return;
        }

        setSubmitting(true);
        setError('');

        try {
            // The backend calculates and returns the final score.
            const result = await submitQuiz(quizId, answers);

            setQuizResult(result);
            setStage('results');
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setSubmitting(false);
        }
    };

    const question = questions[current];

    const answered = question
        ? answers[question.id] !== undefined
        : false;

    const allAnswered =
        questions.length > 0 &&
        questions.every((q) => answers[q.id] !== undefined);

    const resetToSetup = () => {
        setStage('setup');
        setQuestions([]);
        setQuizId('');
        setQuizResult(null);
        setAnswers({});
        setCurrent(0);
        setError('');
    };

    if (docs.length === 0) {
        return (
            <div className="max-w-3xl">
                <h1 className="text-2xl font-bold text-ink mb-1">
                    Quiz Generator
                </h1>

                <p className="text-sm text-gray-500 mb-6">
                    Test your understanding using AI-generated questions.
                </p>

                <div className="card">
                    <EmptyState
                        icon={ListChecks}
                        title="No documents to quiz on"
                        description="Upload a PDF in the Document Library first — quizzes are generated from your study material."
                    />
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-3xl space-y-6">

            {/* Header */}
            <div className="animate-fade-up">
                <div className="flex items-center gap-2 mb-1">
                    <h1 className="text-2xl font-bold text-ink">
                        Quiz Generator
                    </h1>

                    <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 border border-primary-200 px-2.5 py-0.5 text-[11px] font-semibold text-primary-700">
                        <Sparkles className="h-3 w-3" />
                        AI Powered
                    </span>
                </div>

                <p className="text-sm text-gray-500">
                    Generate personalized quizzes using your PDFs and
                    additional topic-related knowledge.
                </p>
            </div>

            {/* Setup */}
            {stage === 'setup' && (
                <div className="card p-6 sm:p-8 space-y-6 animate-fade-up">

                    <div>
                        <label htmlFor="quiz-doc" className="label">
                            Study document
                        </label>

                        <select
                            id="quiz-doc"
                            value={docId}
                            onChange={(e) => setDocId(e.target.value)}
                            className="input-field"
                            disabled={loading}
                        >
                            {docs.map((doc) => (
                                <option key={doc.id} value={doc.id}>
                                    {doc.filename}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <span className="label">Difficulty level</span>

                        <div className="grid grid-cols-3 gap-3">
                            {['easy', 'medium', 'hard'].map((level) => (
                                <button
                                    key={level}
                                    onClick={() => setDifficulty(level)}
                                    disabled={loading}
                                    className={`rounded-lg border px-4 py-2.5 text-sm font-medium capitalize transition ${
                                        difficulty === level
                                            ? 'border-primary-400 bg-primary-50 text-primary-700 shadow-focus'
                                            : 'border-line text-gray-600 hover:border-primary-200 hover:bg-primary-50/40'
                                    }`}
                                    aria-pressed={difficulty === level}
                                >
                                    {level}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div>
                        <label htmlFor="quiz-count" className="label">
                            Total questions: {count}
                        </label>

                        <input
                            id="quiz-count"
                            type="range"
                            min={3}
                            max={20}
                            step={1}
                            value={count}
                            disabled={loading}
                            onChange={(e) => {
                                const nextCount = Number(e.target.value);
                                setCount(nextCount);
                                setPdfCount((previous) =>
                                    Math.min(previous, nextCount)
                                );
                            }}
                            className="w-full accent-[#6D5CE8]"
                        />

                        <div className="flex justify-between text-xs text-gray-400 mt-1">
                            <span>3 questions</span>
                            <span>20 questions</span>
                        </div>
                    </div>

                    <div>
                        <label htmlFor="pdf-count" className="label">
                            Questions from PDF: {pdfCount}
                        </label>

                        <input
                            id="pdf-count"
                            type="range"
                            min={0}
                            max={count}
                            step={1}
                            value={pdfCount}
                            disabled={loading}
                            onChange={(e) =>
                                setPdfCount(Number(e.target.value))
                            }
                            className="w-full accent-[#6D5CE8]"
                        />

                        <div className="flex justify-between text-xs text-gray-400 mt-1">
                            <span>0 PDF questions</span>
                            <span>{count} PDF questions</span>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div className="rounded-xl border border-line bg-primary-50/50 p-4">
                            <div className="flex items-center gap-2 text-primary-700 mb-2">
                                <BookOpen className="h-4 w-4" />
                                <span className="text-xs font-medium">
                                    PDF based
                                </span>
                            </div>

                            <p className="text-2xl font-bold text-ink">
                                {pdfCount}
                            </p>

                            <p className="text-xs text-gray-500">
                                Document questions
                            </p>
                        </div>

                        <div className="rounded-xl border border-line bg-secondary-50/50 p-4">
                            <div className="flex items-center gap-2 text-secondary-700 mb-2">
                                <Brain className="h-4 w-4" />
                                <span className="text-xs font-medium">
                                    Extra knowledge
                                </span>
                            </div>

                            <p className="text-2xl font-bold text-ink">
                                {extraCount}
                            </p>

                            <p className="text-xs text-gray-500">
                                Related topic questions
                            </p>
                        </div>
                    </div>

                    <p className="text-xs text-gray-500">
                        Your quiz will contain {count} questions in total.
                        The additional questions will explore concepts related
                        to your selected PDF.
                    </p>

                    {error && (
                        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                            {error}
                        </div>
                    )}

                    <button
                        onClick={startQuiz}
                        disabled={loading || !docId}
                        className="btn-primary w-full sm:w-auto disabled:opacity-60"
                    >
                        {loading ? (
                            <>
                                <LoaderCircle className="h-4 w-4 animate-spin" />
                                Generating AI quiz...
                            </>
                        ) : (
                            <>
                                <Sparkles className="h-4 w-4" />
                                Generate quiz
                                <ArrowRight className="h-4 w-4" />
                            </>
                        )}
                    </button>

                    {loading && (
                        <p className="text-xs text-gray-500">
                            Gemini is preparing your questions. This may take
                            a little time.
                        </p>
                    )}
                </div>
            )}

            {/* Running quiz */}
            {stage === 'running' && question && (
                <div className="card p-6 sm:p-8 animate-fade-up">

                    <div className="flex items-center justify-between mb-6">
                        <span className="text-sm font-medium text-gray-500">
                            Question {current + 1} of {questions.length}
                        </span>

                        <span
                            className={`text-xs font-semibold rounded-full px-3 py-1 ${
                                question.category === 'pdf'
                                    ? 'bg-primary-50 text-primary-700'
                                    : 'bg-secondary-50 text-secondary-700'
                            }`}
                        >
                            {question.category === 'pdf'
                                ? 'PDF based'
                                : 'Extra knowledge'}
                        </span>
                    </div>

                    <div className="flex gap-1.5 mb-6">
                        {questions.map((q, index) => (
                            <span
                                key={q.id}
                                className={`h-2 flex-1 rounded-full transition ${
                                    index === current
                                        ? 'bg-primary-500'
                                        : answers[q.id] !== undefined
                                            ? 'bg-secondary-500'
                                            : 'bg-gray-200'
                                }`}
                            />
                        ))}
                    </div>

                    <h2 className="text-lg font-semibold text-ink leading-snug mb-6">
                        {question.question}
                    </h2>

                    <div className="space-y-3">
                        {question.options.map((option, index) => {
                            const selected =
                                answers[question.id] === index;

                            return (
                                <button
                                    key={index}
                                    onClick={() =>
                                        setAnswers((previous) => ({
                                            ...previous,
                                            [question.id]: index,
                                        }))
                                    }
                                    disabled={submitting}
                                    className={`w-full text-left rounded-lg border px-4 py-3.5 text-sm transition flex items-center gap-3 ${
                                        selected
                                            ? 'border-primary-400 bg-primary-50/70 text-primary-800 font-medium shadow-focus'
                                            : 'border-line hover:border-primary-200 hover:bg-primary-50/30'
                                    }`}
                                    aria-pressed={selected}
                                >
                                    <span
                                        className={`h-6 w-6 rounded-full border flex items-center justify-center text-xs font-semibold shrink-0 ${
                                            selected
                                                ? 'border-primary-500 bg-primary-500 text-white'
                                                : 'border-gray-300 text-gray-500'
                                        }`}
                                    >
                                        {String.fromCharCode(65 + index)}
                                    </span>

                                    {option}
                                </button>
                            );
                        })}
                    </div>

                    {error && (
                        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 mt-5">
                            {error}
                        </div>
                    )}

                    <div className="flex justify-between mt-8">
                        <button
                            onClick={() =>
                                setCurrent((previous) =>
                                    Math.max(0, previous - 1)
                                )
                            }
                            disabled={current === 0 || submitting}
                            className="btn-secondary disabled:opacity-50"
                        >
                            <ArrowLeft className="h-4 w-4" />
                            Previous
                        </button>

                        {current < questions.length - 1 ? (
                            <button
                                onClick={() =>
                                    setCurrent((previous) => previous + 1)
                                }
                                disabled={submitting}
                                className="btn-primary disabled:opacity-50"
                            >
                                Next
                                <ArrowRight className="h-4 w-4" />
                            </button>
                        ) : (
                            <button
                                onClick={finishQuiz}
                                disabled={!allAnswered || submitting}
                                className="btn-primary disabled:opacity-50"
                            >
                                {submitting ? (
                                    <>
                                        <LoaderCircle className="h-4 w-4 animate-spin" />
                                        Checking answers...
                                    </>
                                ) : (
                                    <>
                                        Finish quiz
                                        <CheckCircle2 className="h-4 w-4" />
                                    </>
                                )}
                            </button>
                        )}
                    </div>

                    {!answered && (
                        <p className="text-xs text-gray-400 text-center mt-4">
                            Select an answer before moving forward.
                        </p>
                    )}
                </div>
            )}

            {/* Results */}
            {stage === 'results' && quizResult && (
                <div className="card p-6 sm:p-8 text-center animate-fade-up">

                    <div className="h-16 w-16 rounded-full bg-secondary-50 flex items-center justify-center mx-auto mb-4">
                        <Trophy className="h-8 w-8 text-secondary-500" />
                    </div>

                    <h2 className="text-2xl font-bold text-ink mb-1">
                        {quizResult.score} / {quizResult.total_questions} correct
                    </h2>

                    <p className="text-sm text-gray-500 mb-6">
                        {quizResult.score === quizResult.total_questions
                            ? 'Perfect score — you have mastered this material!'
                            : quizResult.score >= quizResult.total_questions / 2
                                ? 'Good work. Review the explanations and improve your score.'
                                : 'Keep studying — review the explanations and try again.'}
                    </p>

                    <div className="max-w-xs mx-auto mb-8">
                        <div className="flex justify-between text-xs text-gray-500 mb-2">
                            <span>Your score</span>
                            <span>{quizResult.percentage}%</span>
                        </div>

                        <div className="h-2.5 rounded-full bg-gray-100 overflow-hidden">
                            <div
                                className="h-full rounded-full bg-secondary-500 transition-all"
                                style={{
                                    width: `${quizResult.percentage}%`,
                                }}
                            />
                        </div>
                    </div>

                    {/* Server-generated answer review */}
                    <div className="text-left space-y-4 mb-8">
                        {quizResult.questions.map((q) => (
                            <div
                                key={q.id}
                                className="rounded-lg border border-line p-4"
                            >
                                <div className="flex items-start gap-2.5">

                                    {q.correct ? (
                                        <CheckCircle2 className="h-5 w-5 text-secondary-500 shrink-0 mt-0.5" />
                                    ) : (
                                        <XCircle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
                                    )}

                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium text-ink">
                                            {q.question}
                                        </p>

                                        <p className="text-xs text-gray-500 mt-2">
                                            Your answer:{' '}
                                            <span
                                                className={
                                                    q.correct
                                                        ? 'text-secondary-600 font-medium'
                                                        : 'text-red-600 font-medium'
                                                }
                                            >
                                                {q.options[q.selected_index]}
                                            </span>
                                        </p>

                                        {!q.correct && (
                                            <p className="text-xs text-gray-500 mt-1">
                                                Correct answer:{' '}
                                                <span className="text-secondary-600 font-medium">
                                                    {q.options[q.answer_index]}
                                                </span>
                                            </p>
                                        )}

                                        <div className="mt-3 rounded-lg bg-gray-50 p-3">
                                            <p className="text-xs font-semibold text-ink mb-1">
                                                Explanation
                                            </p>

                                            <p className="text-xs text-gray-600 leading-relaxed">
                                                {q.explanation}
                                            </p>
                                        </div>

                                        <span className="inline-block mt-3 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                                            {q.category === 'pdf'
                                                ? 'PDF question'
                                                : 'Extra knowledge question'}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="flex flex-col sm:flex-row justify-center gap-3">
                        <button
                            onClick={startQuiz}
                            disabled={loading}
                            className="btn-primary disabled:opacity-60"
                        >
                            {loading ? (
                                <>
                                    <LoaderCircle className="h-4 w-4 animate-spin" />
                                    Generating...
                                </>
                            ) : (
                                <>
                                    <RotateCcw className="h-4 w-4" />
                                    Generate new quiz
                                </>
                            )}
                        </button>

                        <button
                            onClick={resetToSetup}
                            className="btn-secondary"
                        >
                            New quiz setup
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
