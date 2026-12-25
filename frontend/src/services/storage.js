const DOCS_KEY = 'learnmate.documents';
const CONVO_KEY = 'learnmate.conversations';
function read(key) {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : [];
    }
    catch {
        return [];
    }
}
function write(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
}
export function getDocuments() {
    return read(DOCS_KEY);
}
export function saveDocument(doc) {
    const docs = getDocuments().filter((d) => d.id !== doc.id);
    docs.unshift(doc);
    write(DOCS_KEY, docs);
}
export function deleteDocument(id) {
    write(DOCS_KEY, getDocuments().filter((d) => d.id !== id));
    write(CONVO_KEY, getConversations().filter((c) => c.documentId !== id));
}
export function getConversations() {
    return read(CONVO_KEY);
}
export function getConversationsForDocument(docId) {
    return getConversations()
        .filter((c) => c.documentId === docId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
export function saveConversation(conv) {
    const all = getConversations().filter((c) => c.id !== conv.id);
    all.unshift(conv);
    write(CONVO_KEY, all);
}
export function deleteConversation(id) {
    write(CONVO_KEY, getConversations().filter((c) => c.id !== id));
}
