import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Check, Copy, FileText, Loader2, MessageSquarePlus, RotateCcw, Send, Sparkles, Trash2, User, } from 'lucide-react';
import { askQuestion, getErrorMessage } from '@/services/api';
import { deleteConversation, getDocuments, getConversationsForDocument, saveConversation } from '@/services/storage';
import { relativeTime } from '@/utils/format';
import MarkdownRenderer from '@/components/ui/MarkdownRenderer';
import Toast from '@/components/ui/Toast';
const SUGGESTED_QUESTIONS = [
    'Summarize the key concepts in this document',
    'What are the most important definitions?',
    'Explain the main ideas in simple terms',
    'Create 5 likely exam questions from this material',
];
const FOLLOW_UPS = [
    'Explain that in simpler words',
    'Give me a concrete example',
    'What should I review next?',
];
function newConversation(docId, docName) {
    return {
        id: crypto.randomUUID(),
        documentId: docId,
        title: `Chat with ${docName}`,
        createdAt: new Date().toISOString(),
        messages: [],
    };
}
export default function AITutor() {
    const [docs, setDocs] = useState([]);
    const [selectedId, setSelectedId] = useState(null);
    const [conversations, setConversations] = useState([]);
    const [activeConv, setActiveConv] = useState(null);
    const [input, setInput] = useState('');
    const [sending, setSending] = useState(false);
    const [error, setError] = useState(null);
    const [lastFailedQuestion, setLastFailedQuestion] = useState(null);
    const [toast, setToast] = useState(null);
    const [copiedId, setCopiedId] = useState(null);
    const bottomRef = useRef(null);
    useEffect(() => {
        const d = getDocuments();
        setDocs(d);
        if (d.length > 0)
            setSelectedId((prev) => prev ?? d[0].id);
    }, []);
    useEffect(() => {
        if (!selectedId)
            return;
        const convos = getConversationsForDocument(selectedId);
        setConversations(convos);
        setActiveConv((prev) => (prev && prev.documentId === selectedId ? prev : null));
    }, [selectedId]);
    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, [activeConv?.messages.length, sending]);
    const selectedDoc = useMemo(() => docs.find((d) => d.id === selectedId) ?? null, [docs, selectedId]);
    const startConversation = () => {
        if (!selectedDoc)
            return;
        const conv = newConversation(selectedDoc.id, selectedDoc.filename);
        setActiveConv(conv);
        setError(null);
    };
    const sendMessage = async (question) => {
        const trimmed = question.trim();
        if (!trimmed || !selectedDoc || sending)
            return;
        let conv = activeConv ?? newConversation(selectedDoc.id, selectedDoc.filename);
        const userMsg = {
            id: crypto.randomUUID(),
            role: 'user',
            content: trimmed,
            timestamp: new Date().toISOString(),
        };
        const updated = { ...conv, messages: [...conv.messages, userMsg] };
        setActiveConv(updated);
        conv = updated;
        setInput('');
        setError(null);
        setLastFailedQuestion(null);
        setSending(true);
        try {
            const { answer, sources } = await askQuestion(selectedDoc.id, trimmed);
            const aiMsg = {
                id: crypto.randomUUID(),
                role: 'assistant',
                content: answer,
                timestamp: new Date().toISOString(),
                sources,
            };
            const done = {
                ...conv,
                title: conv.messages.length === 0 ? trimmed.slice(0, 60) : conv.title,
                messages: [...conv.messages, aiMsg],
            };
            setActiveConv(done);
            saveConversation(done);
            setConversations(getConversationsForDocument(selectedDoc.id));
        }
        catch (err) {
            const msg = getErrorMessage(err);
            setError(msg);
            setLastFailedQuestion(trimmed);
            setToast({ type: 'error', message: msg });
        }
        finally {
            setSending(false);
        }
    };
    const handleSelectConversation = (c) => {
        setActiveConv(c);
        setError(null);
    };
    const handleDeleteConversation = (id) => {
        deleteConversation(id);
        setActiveConv((prev) => (prev?.id === id ? null : prev));
        if (selectedId)
            setConversations(getConversationsForDocument(selectedId));
    };
    const copyAnswer = async (msg) => {
        try {
            await navigator.clipboard.writeText(msg.content);
            setCopiedId(msg.id);
            setTimeout(() => setCopiedId(null), 2000);
        }
        catch {
            setToast({ type: 'error', message: 'Could not copy to clipboard. Please copy manually.' });
        }
    };
    return (<div className="flex flex-col lg:flex-row gap-6 animate-fade-up">
      {/* Left sidebar */}
      <aside className="w-full lg:w-80 shrink-0 space-y-4">
        <div className="card p-4">
          <label htmlFor="doc-select" className="label text-xs uppercase tracking-wide text-gray-500">
            Study document
          </label>
          {docs.length === 0 ? (<p className="text-sm text-gray-500 leading-relaxed">
              No documents yet. Upload a PDF in the{' '}
              <a href="/library" className="text-primary-600 font-medium underline underline-offset-2">
                Document Library
              </a>{' '}
              to start asking questions.
            </p>) : (<select id="doc-select" value={selectedId ?? ''} onChange={(e) => setSelectedId(e.target.value)} className="input-field">
              {docs.map((d) => (<option key={d.id} value={d.id}>
                  {d.filename}
                </option>))}
            </select>)}
          {selectedDoc && (<div className="mt-3 rounded-lg bg-surface border border-line p-3">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-red-500 shrink-0"/>
                <p className="text-sm font-medium text-ink truncate" title={selectedDoc.filename}>
                  {selectedDoc.filename}
                </p>
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-gray-500">
                <div className="flex justify-between">
                  <dt>Pages</dt>
                  <dd className="font-medium text-gray-600">{selectedDoc.pages}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Chunks</dt>
                  <dd className="font-medium text-gray-600">{selectedDoc.chunks}</dd>
                </div>
                <div className="col-span-2 flex justify-between">
                  <dt>Uploaded</dt>
                  <dd className="font-medium text-gray-600">{relativeTime(selectedDoc.uploadedAt)}</dd>
                </div>
              </dl>
            </div>)}
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-ink">Recent conversations</h2>
            {selectedDoc && activeConv && (<button onClick={startConversation} className="flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-700">
                <MessageSquarePlus className="h-3.5 w-3.5"/> New
              </button>)}
          </div>
          {conversations.length === 0 ? (<p className="text-xs text-gray-400 leading-relaxed">
              Saved conversations for this document will appear here.
            </p>) : (<ul className="space-y-1.5 max-h-64 overflow-y-auto">
              {conversations.map((c) => (<li key={c.id} className="group relative">
                  <button onClick={() => handleSelectConversation(c)} className={`w-full text-left rounded-lg border px-3 py-2.5 transition text-sm ${activeConv?.id === c.id
                    ? 'border-primary-300 bg-primary-50/70 text-primary-800'
                    : 'border-line hover:border-primary-200 hover:bg-primary-50/30'}`}>
                    <span className="block font-medium truncate pr-6">{c.title}</span>
                    <span className="block text-xs text-gray-400 mt-0.5">
                      {c.messages.length} messages · {relativeTime(c.createdAt)}
                    </span>
                  </button>
                  <button onClick={() => handleDeleteConversation(c.id)} aria-label={`Delete conversation: ${c.title}`} className="absolute right-2 top-2.5 p-1 rounded text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition">
                    <Trash2 className="h-3.5 w-3.5"/>
                  </button>
                </li>))}
            </ul>)}
        </div>

        <div className="card p-4 hidden lg:block">
          <div className="flex items-center gap-2 mb-2">
            <Sparkles className="h-4 w-4 text-secondary-500"/>
            <h2 className="text-sm font-semibold text-ink">How it works</h2>
          </div>
          <p className="text-xs text-gray-500 leading-relaxed">
            Your question is matched against the document's embeddings, and the most relevant chunks are sent to Gemini with
            your question. Every answer cites the exact chunks it came from.
          </p>
        </div>
      </aside>

      {/* Main workspace */}
      <section className="flex-1 card flex flex-col min-h-[70vh] overflow-hidden">
        {!selectedDoc ? (<div className="flex-1 flex flex-col items-center justify-center text-center p-8">
            <div className="h-16 w-16 rounded-xl2 bg-primary-50 flex items-center justify-center mb-4">
              <FileText className="h-8 w-8 text-primary-400"/>
            </div>
            <h2 className="text-lg font-semibold mb-1">No document selected</h2>
            <p className="text-sm text-gray-500 max-w-sm leading-relaxed">
              Upload a PDF in the Document Library first, then come back here to chat with it.
            </p>
          </div>) : !activeConv ? (<div className="flex-1 flex flex-col items-center justify-center text-center p-8 animate-fade-in">
            <div className="h-16 w-16 rounded-xl2 bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center mb-4 shadow-button">
              <Sparkles className="h-8 w-8 text-white"/>
            </div>
            <h2 className="text-xl font-bold mb-2">Ask anything about {selectedDoc.filename}</h2>
            <p className="text-sm text-gray-500 max-w-md leading-relaxed mb-8">
              Answers are grounded in the actual pages of your document, with source references for every response.
            </p>
            <div className="w-full max-w-xl grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SUGGESTED_QUESTIONS.map((q) => (<button key={q} onClick={() => void sendMessage(q)} className="text-left rounded-xl2 border border-line bg-white p-4 text-sm text-ink hover:border-primary-300 hover:bg-primary-50/40 hover:-translate-y-0.5 hover:shadow-card transition-all duration-200">
                  {q}
                </button>))}
            </div>
          </div>) : (<>
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 space-y-5 bg-surface/60">
              {activeConv.messages.map((m) => m.role === 'user' ? (<div key={m.id} className="flex justify-end animate-fade-up">
                    <div className="flex items-start gap-3 max-w-[85%] sm:max-w-[70%]">
                      <div className="rounded-xl2 bg-primary text-white px-4 py-3 text-sm leading-relaxed shadow-button">
                        {m.content}
                      </div>
                      <div className="h-8 w-8 rounded-full bg-primary-100 text-primary-600 flex items-center justify-center shrink-0">
                        <User className="h-4 w-4"/>
                      </div>
                    </div>
                  </div>) : (<div key={m.id} className="flex justify-start animate-fade-up">
                    <div className="flex items-start gap-3 max-w-[92%] sm:max-w-[80%]">
                      <div className="h-8 w-8 rounded-full bg-secondary-100 text-secondary-700 flex items-center justify-center shrink-0">
                        <Bot className="h-4 w-4"/>
                      </div>
                      <div className="rounded-xl2 bg-white border border-line px-4 py-3 shadow-card">
                        <MarkdownRenderer content={m.content}/>
                        {m.sources && m.sources.length > 0 && (<div className="mt-3 pt-3 border-t border-line">
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Sources</p>
                            <div className="flex flex-wrap gap-2">
                              {m.sources.map((s, i) => (<span key={`${s.filename}-${s.chunk_number}-${i}`} className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 border border-primary-100 px-2.5 py-1 text-[11px] font-medium text-primary-700" title={`Vector distance: ${s.distance.toFixed(4)}`}>
                                  <FileText className="h-3 w-3"/>
                                  {s.filename} · chunk {s.chunk_number}
                                </span>))}
                            </div>
                          </div>)}
                        <div className="mt-3 flex items-center gap-1">
                          <button onClick={() => void copyAnswer(m)} className="flex items-center gap-1 text-xs text-gray-400 hover:text-primary-600 transition px-2 py-1 rounded hover:bg-primary-50" aria-label="Copy answer">
                            {copiedId === m.id ? (<>
                                <Check className="h-3.5 w-3.5 text-secondary-500"/> Copied
                              </>) : (<>
                                <Copy className="h-3.5 w-3.5"/> Copy
                              </>)}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>))}
              {sending && (<div className="flex justify-start animate-fade-in">
                  <div className="flex items-start gap-3">
                    <div className="h-8 w-8 rounded-full bg-secondary-100 text-secondary-700 flex items-center justify-center shrink-0">
                      <Bot className="h-4 w-4"/>
                    </div>
                    <div className="rounded-xl2 bg-white border border-line px-4 py-3.5 shadow-card flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin text-primary-500"/>
                      <span className="text-sm text-gray-500">Searching your document and thinking…</span>
                    </div>
                  </div>
                </div>)}
              {error && !sending && (<div className="flex justify-start">
                  <div className="rounded-xl2 bg-red-50 border border-red-200 px-4 py-3 flex items-start gap-3 max-w-[92%] sm:max-w-[80%]">
                    <div className="flex-1">
                      <p className="text-sm text-red-700">{error}</p>
                      {lastFailedQuestion && (<button onClick={() => void sendMessage(lastFailedQuestion)} className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-700 hover:text-red-800 underline underline-offset-2">
                          <RotateCcw className="h-3.5 w-3.5"/> Retry question
                        </button>)}
                    </div>
                  </div>
                </div>)}
              <div ref={bottomRef}/>
            </div>

            {!sending && activeConv.messages.some((m) => m.role === 'assistant') && (<div className="px-4 sm:px-6 pt-3">
                <div className="flex flex-wrap gap-2">
                  {FOLLOW_UPS.map((f) => (<button key={f} onClick={() => void sendMessage(f)} className="text-xs rounded-full border border-line bg-white px-3 py-1.5 text-gray-600 hover:border-primary-300 hover:text-primary-600 transition">
                      {f}
                    </button>))}
                </div>
              </div>)}

            <form className="border-t border-line bg-white p-4 sm:p-5" onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
            }}>
              <div className="flex items-end gap-3">
                <textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage(input);
                }
            }} rows={1} placeholder={`Ask about ${selectedDoc.filename}…`} aria-label="Your question" className="input-field resize-none max-h-32 py-3"/>
                <button type="submit" disabled={!input.trim() || sending} aria-label="Send message" className="btn-primary !px-4 !py-3 shrink-0">
                  {sending ? <Loader2 className="h-4 w-4 animate-spin"/> : <Send className="h-4 w-4"/>}
                </button>
              </div>
              <p className="text-[11px] text-gray-400 mt-2">
                Answers come from your document via Gemini and are not financial, medical, or legal advice.
              </p>
            </form>
          </>)}
      </section>

      {toast && <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)}/>}
    </div>);
}
