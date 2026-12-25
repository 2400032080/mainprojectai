import { useCallback, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, FileUp, Search, Trash2, UploadCloud, CheckCircle2, AlertTriangle, Loader2, MessagesSquare, X, } from 'lucide-react';
import { uploadPdf, getErrorMessage } from '@/services/api';
import { deleteDocument, getDocuments, saveDocument } from '@/services/storage';
import { formatBytes, formatDateTime } from '@/utils/format';
import EmptyState from '@/components/ui/EmptyState';
import Modal from '@/components/ui/Modal';
import Toast from '@/components/ui/Toast';
const MAX_SIZE = 10 * 1024 * 1024;
export default function DocumentLibrary() {
    const [docs, setDocs] = useState(() => getDocuments());
    const [query, setQuery] = useState('');
    const [dragOver, setDragOver] = useState(false);
    const [upload, setUpload] = useState({ status: 'idle' });
    const [toDelete, setToDelete] = useState(null);
    const [toast, setToast] = useState(null);
    const inputRef = useRef(null);
    const refresh = useCallback(() => setDocs(getDocuments()), []);
    const handleFile = useCallback(async (file) => {
        if (!file.name.toLowerCase().endsWith('.pdf')) {
            setToast({ type: 'error', message: 'Only PDF files are supported. Please choose a .pdf document.' });
            return;
        }
        if (file.size > MAX_SIZE) {
            setToast({ type: 'error', message: `File is too large (${formatBytes(file.size)}). The limit is 10 MB.` });
            return;
        }
        setUpload({ status: 'uploading', name: file.name });
        try {
            const result = await uploadPdf(file);
            saveDocument({
                id: result.documentId,
                filename: result.filename,
                pages: result.totalPages,
                chunks: result.totalChunks,
                uploadedAt: new Date().toISOString(),
                size: file.size,
            });
            refresh();
            setUpload({ status: 'success', result });
            setToast({ type: 'success', message: `"${result.filename}" was processed and indexed successfully.` });
        }
        catch (err) {
            setUpload({ status: 'error', message: getErrorMessage(err) });
            setToast({ type: 'error', message: getErrorMessage(err) });
        }
    }, [refresh]);
    const onDrop = useCallback((e) => {
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer.files?.[0];
        if (file)
            void handleFile(file);
    }, [handleFile]);
    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q)
            return docs;
        return docs.filter((d) => d.filename.toLowerCase().includes(q));
    }, [docs, query]);
    const confirmDelete = () => {
        if (!toDelete)
            return;
        deleteDocument(toDelete.id);
        refresh();
        setToast({ type: 'info', message: `"${toDelete.filename}" was removed from your library.` });
        setToDelete(null);
    };
    return (<div className="space-y-6 max-w-6xl">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 animate-fade-up">
        <div>
          <h1 className="text-2xl font-bold text-ink">Document Library</h1>
          <p className="text-sm text-gray-500 mt-1">
            Upload PDFs, and LearnMate indexes every page into searchable embeddings.
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <FileText className="h-4 w-4 text-primary-500"/>
          {docs.length} document{docs.length === 1 ? '' : 's'} stored
        </div>
      </div>

      <section className={`card border-dashed transition-colors duration-200 ${dragOver ? 'border-primary-400 bg-primary-50/60' : ''}`} onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
        }} onDragLeave={() => setDragOver(false)} onDrop={onDrop}>
        <div className="p-8 sm:p-10 flex flex-col items-center text-center">
          <div className="h-16 w-16 rounded-xl2 bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center mb-4 shadow-button">
            <UploadCloud className="h-8 w-8 text-white"/>
          </div>
          <h2 className="text-lg font-semibold mb-1">Drag &amp; drop your PDF here</h2>
          <p className="text-sm text-gray-500 mb-5 max-w-sm leading-relaxed">
            PDF files only, up to 10 MB. Pages are chunked and embedded for question answering.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button className="btn-primary" onClick={() => inputRef.current?.click()} disabled={upload.status === 'uploading'}>
              {upload.status === 'uploading' ? (<>
                  <Loader2 className="h-4 w-4 animate-spin"/> Uploading…
                </>) : (<>
                  <FileUp className="h-4 w-4"/> Choose PDF
                </>)}
            </button>
            <input ref={inputRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => {
            const f = e.target.files?.[0];
            if (f)
                void handleFile(f);
            e.target.value = '';
        }}/>
            <Link to="/tutor" className="btn-secondary">
              <MessagesSquare className="h-4 w-4"/> Ask about a document
            </Link>
          </div>
          <input type="file" accept="application/pdf" className="sr-only" aria-hidden="true" tabIndex={-1}/>
          {upload.status === 'uploading' && (<div className="w-full max-w-sm mt-6 animate-fade-in">
              <div className="flex items-center justify-between text-xs text-gray-500 mb-1.5">
                <span className="truncate">{upload.name}</span>
                <span>Processing…</span>
              </div>
              <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-primary-400 to-primary-600 animate-pulse"/>
              </div>
              <p className="text-xs text-gray-400 mt-2">Chunking pages and generating embeddings — this can take a moment.</p>
            </div>)}
          {upload.status === 'success' && (<div className="w-full max-w-md mt-6 rounded-lg border border-secondary-200 bg-secondary-50 p-4 flex items-start gap-3 animate-fade-up">
              <CheckCircle2 className="h-5 w-5 text-secondary-600 shrink-0 mt-0.5"/>
              <div className="flex-1 text-left">
                <p className="text-sm font-medium text-secondary-800">{upload.result.filename} indexed</p>
                <p className="text-xs text-secondary-700 mt-0.5">
                  {upload.result.totalPages} pages · {upload.result.totalChunks} chunks ·{' '}
                  {upload.result.embeddingsGenerated} embeddings ({upload.result.vectorDimensions}-dim vectors)
                </p>
              </div>
              <button onClick={() => setUpload({ status: 'idle' })} aria-label="Dismiss" className="text-secondary-600 hover:text-secondary-800">
                <X className="h-4 w-4"/>
              </button>
            </div>)}

          {upload.status === 'error' && (<div className="w-full max-w-md mt-6 rounded-lg border border-red-200 bg-red-50 p-4 flex items-start gap-3 animate-fade-up">
              <AlertTriangle className="h-5 w-5 text-red-500 shrink-0 mt-0.5"/>
              <div className="flex-1 text-left">
                <p className="text-sm font-medium text-red-700">Upload failed</p>
                <p className="text-xs text-red-600 mt-0.5 leading-relaxed">{upload.message}</p>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => inputRef.current?.click()} className="text-xs font-medium text-red-700 hover:text-red-800 underline underline-offset-2">
                  Retry
                </button>
                <button onClick={() => setUpload({ status: 'idle' })} aria-label="Dismiss" className="text-red-400 hover:text-red-600">
                  <X className="h-4 w-4"/>
                </button>
              </div>
            </div>)}
        </div>
      </section>

      <section className="card">
        <div className="p-5 border-b border-line flex flex-col sm:flex-row sm:items-center gap-3 sm:justify-between">
          <h2 className="font-semibold text-ink">Your documents</h2>
          <div className="relative sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400"/>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by filename…" aria-label="Search documents" className="input-field pl-9"/>
          </div>
        </div>

        {filtered.length === 0 ? (<EmptyState icon={query ? Search : FileText} title={query ? 'No matches found' : 'No documents yet'} description={query
                ? `No documents match "${query}". Try a different search term.`
                : 'Upload your first PDF above — it will be chunked, embedded, and ready for AI questions.'} action={query ? { label: 'Clear search', onClick: () => setQuery('') } : undefined}/>) : (<div className="p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((d, i) => (<article key={d.id} className="rounded-xl2 border border-line bg-white p-4 hover:shadow-cardHover hover:-translate-y-0.5 transition-all duration-200 animate-fade-up" style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
                <div className="flex items-start gap-3">
                  <div className="h-11 w-11 rounded-lg bg-red-50 text-red-500 flex items-center justify-center shrink-0">
                    <FileText className="h-5 w-5"/>
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-semibold text-ink truncate" title={d.filename}>
                      {d.filename}
                    </h3>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {d.pages} page{d.pages === 1 ? '' : 's'} · {d.chunks} chunks
                    </p>
                  </div>
                </div>
                <dl className="mt-3 space-y-1 text-xs text-gray-500">
                  <div className="flex justify-between gap-2">
                    <dt>Size</dt>
                    <dd className="font-medium text-gray-600">{formatBytes(d.size)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Uploaded</dt>
                    <dd className="font-medium text-gray-600" title={d.uploadedAt}>
                      {formatDateTime(d.uploadedAt)}
                    </dd>
                  </div>
                </dl>
                <div className="mt-4 flex items-center gap-2">
                  <Link to="/tutor" className="btn-primary flex-1 !py-2 !px-3 text-xs">
                    <MessagesSquare className="h-3.5 w-3.5"/> Ask AI
                  </Link>
                  <button onClick={() => setToDelete(d)} aria-label={`Delete ${d.filename}`} className="p-2 rounded-lg border border-line text-gray-400 hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition">
                    <Trash2 className="h-4 w-4"/>
                  </button>
                </div>
              </article>))}
          </div>)}
      </section>

      <Modal open={!!toDelete} onClose={() => setToDelete(null)} title="Delete document?">
        <p className="text-sm text-gray-600 leading-relaxed">
          This removes <span className="font-medium text-ink">{toDelete?.filename}</span> from your library and deletes its saved
          conversations. The indexed data on your backend is not removed.
        </p>
        <div className="flex justify-end gap-3 mt-6">
          <button className="btn-secondary" onClick={() => setToDelete(null)}>
            Cancel
          </button>
          <button className="btn bg-red-600 text-white hover:bg-red-700 px-5 py-2.5 text-sm" onClick={confirmDelete}>
            <Trash2 className="h-4 w-4"/> Delete
          </button>
        </div>
      </Modal>

      {toast && <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)}/>}
    </div>);
}
