import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, MessagesSquare, UploadCloud, TrendingUp, ArrowRight, FileQuestion, Plus, Sparkles, Activity, Database, CalendarDays, ListChecks, } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, } from 'recharts';
import { getDocuments, getConversations } from '@/services/storage';
import { formatBytes, relativeTime } from '@/utils/format';
import EmptyState from '@/components/ui/EmptyState';
export default function Dashboard() {
    const [docs, setDocs] = useState([]);
    const [convos, setConvos] = useState([]);
    useEffect(() => {
        setDocs(getDocuments());
        setConvos(getConversations());
    }, []);
    const totalChunks = docs.reduce((s, d) => s + d.chunks, 0);
    const totalMessages = convos.reduce((s, c) => s + c.messages.length, 0);
    const lastUpload = docs.length ? docs.map((d) => d.uploadedAt).sort()[docs.length - 1] : null;
    const stats = [
        {
            label: 'Documents',
            value: String(docs.length),
            sub: lastUpload ? `Last upload ${relativeTime(lastUpload)}` : 'No uploads yet',
            icon: FileText,
            accent: 'bg-primary-50 text-primary-600',
            to: '/library',
        },
        {
            label: 'Indexed chunks',
            value: totalChunks.toLocaleString(),
            sub: 'Embeddings stored in ChromaDB',
            icon: Database,
            accent: 'bg-secondary-50 text-secondary-600',
            to: '/library',
        },
        {
            label: 'Conversations',
            value: String(convos.length),
            sub: `${totalMessages} messages exchanged`,
            icon: MessagesSquare,
            accent: 'bg-amber-50 text-amber-600',
            to: '/tutor',
        },
        {
            label: 'Active study days',
            value: String(new Set(docs.map((d) => d.uploadedAt.slice(0, 10))).size),
            sub: 'Days with learning activity',
            icon: Activity,
            accent: 'bg-sky-50 text-sky-600',
            to: '/planner',
        },
    ];
    const uploadData = useMemo(() => {
        const byDay = new Map();
        docs.forEach((d) => {
            const day = d.uploadedAt.slice(0, 10);
            byDay.set(day, (byDay.get(day) ?? 0) + 1);
        });
        const convByDay = new Map();
        convos.forEach((c) => {
            const day = c.createdAt.slice(0, 10);
            convByDay.set(day, (convByDay.get(day) ?? 0) + c.messages.filter((m) => m.role === 'user').length);
        });
        const days = [];
        for (let i = 6; i >= 0; i--) {
            const dt = new Date();
            dt.setDate(dt.getDate() - i);
            const key = dt.toISOString().slice(0, 10);
            days.push({
                day: dt.toLocaleDateString('en-US', { weekday: 'short' }),
                uploads: byDay.get(key) ?? 0,
                questions: convByDay.get(key) ?? 0,
            });
        }
        return days;
    }, [docs, convos]);
    const hasActivity = docs.length > 0 || convos.length > 0;
    const recentDocs = docs.slice(0, 4);
    const recentConvos = convos.slice(0, 3);
    return (<div className="space-y-6">
      <section className="rounded-xl3 bg-gradient-to-br from-primary-600 via-primary-500 to-secondary-500 p-6 sm:p-8 text-white shadow-cardHover animate-fade-up">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div>
            <p className="text-primary-100 text-sm font-medium mb-1">
              {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold mb-2">Welcome back to LearnMate AI</h1>
            <p className="text-primary-100 text-sm sm:text-base max-w-xl leading-relaxed">
              Upload a document, ask questions grounded in its content, and track your study progress — all in one workspace.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/library" className="btn bg-white text-primary-700 hover:bg-primary-50 px-5 py-2.5 text-sm font-semibold shadow-button">
              <Plus className="h-4 w-4"/> Upload document
            </Link>
            <Link to="/tutor" className="btn bg-white/15 border border-white/30 text-white hover:bg-white/25 px-5 py-2.5 text-sm font-semibold">
              <Sparkles className="h-4 w-4"/> Ask the AI Tutor
            </Link>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {stats.map(({ label, value, sub, icon: Icon, accent, to }, i) => (<Link key={label} to={to} className="card p-5 flex items-start gap-4 hover:shadow-cardHover hover:-translate-y-0.5 transition-all duration-200 animate-fade-up" style={{ animationDelay: `${i * 60}ms` }}>
            <div className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${accent}`}>
              <Icon className="h-5 w-5"/>
            </div>
            <div className="min-w-0">
              <p className="text-sm text-gray-500">{label}</p>
              <p className="text-2xl font-bold text-ink leading-tight">{value}</p>
              <p className="text-xs text-gray-400 mt-0.5 truncate">{sub}</p>
            </div>
          </Link>))}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="card p-6 lg:col-span-3">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-semibold text-ink flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary-500"/>
                Study activity
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">Uploads and questions over the last 7 days</p>
            </div>
          </div>
          {hasActivity ? (<div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={uploadData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gUploads" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6D5CE8" stopOpacity={0.35}/>
                      <stop offset="100%" stopColor="#6D5CE8" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="gQuestions" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#20B8A5" stopOpacity={0.35}/>
                      <stop offset="100%" stopColor="#20B8A5" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E9ECF2" vertical={false}/>
                  <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#9CA3AF' }} axisLine={false} tickLine={false}/>
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#9CA3AF' }} axisLine={false} tickLine={false}/>
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E9ECF2', boxShadow: '0 4px 16px rgba(17,24,39,0.08)', fontSize: 13 }}/>
                  <Area type="monotone" dataKey="uploads" name="Uploads" stroke="#6D5CE8" strokeWidth={2} fill="url(#gUploads)"/>
                  <Area type="monotone" dataKey="questions" name="Questions" stroke="#20B8A5" strokeWidth={2} fill="url(#gQuestions)"/>
                </AreaChart>
              </ResponsiveContainer>
            </div>) : (<div className="h-64 flex flex-col items-center justify-center text-center">
              <Activity className="h-8 w-8 text-gray-300 mb-3"/>
              <p className="text-sm text-gray-500">No activity yet. Upload a document or ask a question to see your study trends here.</p>
            </div>)}
        </div>

        <div className="card p-6 lg:col-span-2">
          <h2 className="font-semibold text-ink mb-1 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary-500"/>
            Quick actions
          </h2>
          <p className="text-xs text-gray-500 mb-5">Jump straight into your workflow</p>
          <div className="space-y-2.5">
            {[
            { to: '/library', label: 'Upload a PDF', desc: 'Add study material to your library', icon: UploadCloud },
            { to: '/tutor', label: 'Ask a question', desc: 'Get grounded AI answers', icon: MessagesSquare },
            { to: '/quiz', label: 'Generate a quiz', desc: 'Frontend MVP feature', icon: ListChecks },
            { to: '/planner', label: 'Plan your week', desc: 'Frontend MVP feature', icon: CalendarDays },
        ].map(({ to, label, desc, icon: Icon }) => (<Link key={label} to={to} className="flex items-center gap-3 rounded-lg border border-line px-4 py-3 hover:border-primary-300 hover:bg-primary-50/40 transition group">
                <div className="h-9 w-9 rounded-lg bg-primary-50 text-primary-600 flex items-center justify-center shrink-0 group-hover:bg-primary-100 transition">
                  <Icon className="h-4.5 w-4.5"/>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-ink">{label}</p>
                  <p className="text-xs text-gray-400">{desc}</p>
                </div>
                <ArrowRight className="h-4 w-4 text-gray-300 group-hover:text-primary-500 group-hover:translate-x-0.5 transition"/>
              </Link>))}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-ink">Recently uploaded</h2>
            <Link to="/library" className="text-sm text-primary-600 hover:text-primary-700 font-medium flex items-center gap-1">
              View all <ArrowRight className="h-3.5 w-3.5"/>
            </Link>
          </div>
          {recentDocs.length === 0 ? (<EmptyState icon={FileText} title="No documents yet" description="Upload your first PDF to start asking questions about it." action={{ label: 'Go to Library', onClick: undefined }}/>) : (<div className="space-y-3">
              {recentDocs.map((d) => (<Link key={d.id} to="/tutor" className="flex items-center gap-3 p-3 rounded-lg border border-line hover:border-primary-300 hover:bg-primary-50/30 transition">
                  <div className="h-10 w-10 rounded-lg bg-red-50 text-red-500 flex items-center justify-center shrink-0">
                    <FileText className="h-5 w-5"/>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-ink truncate">{d.filename}</p>
                    <p className="text-xs text-gray-400">{d.pages} pages · {formatBytes(d.size)} · {relativeTime(d.uploadedAt)}</p>
                  </div>
                </Link>))}
            </div>)}
        </div>

        <div className="card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-ink">Recent AI conversations</h2>
            <Link to="/tutor" className="text-sm text-primary-600 hover:text-primary-700 font-medium flex items-center gap-1">
              Open Tutor <ArrowRight className="h-3.5 w-3.5"/>
            </Link>
          </div>
          {recentConvos.length === 0 ? (<EmptyState icon={MessagesSquare} title="No conversations yet" description="Ask the AI Tutor a question about one of your documents." action={{ label: 'Start chatting', onClick: undefined }}/>) : (<div className="space-y-3">
              {recentConvos.map((c) => (<Link key={c.id} to="/tutor" className="flex items-center gap-3 p-3 rounded-lg border border-line hover:border-primary-300 hover:bg-primary-50/30 transition">
                  <div className="h-10 w-10 rounded-lg bg-secondary-50 text-secondary-600 flex items-center justify-center shrink-0">
                    <FileQuestion className="h-5 w-5"/>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-ink truncate">{c.title}</p>
                    <p className="text-xs text-gray-400">{c.messages.length} messages · {relativeTime(c.createdAt)}</p>
                  </div>
                </Link>))}
            </div>)}
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-2">
        <div className="card p-5 flex items-center gap-4">
          <ListChecks className="h-8 w-8 text-primary-400 shrink-0"/>
          <div>
            <p className="text-sm font-semibold text-ink">Quiz Generator — frontend MVP</p>
            <p className="text-xs text-gray-500 leading-relaxed">Play quiz rounds on your selected documents. AI generation lands when the backend adds that endpoint.</p>
          </div>
        </div>
        <div className="card p-5 flex items-center gap-4">
          <CalendarDays className="h-8 w-8 text-secondary-400 shrink-0"/>
          <div>
            <p className="text-sm font-semibold text-ink">Study Planner — frontend MVP</p>
            <p className="text-xs text-gray-500 leading-relaxed">Set weekly goals and track completed tasks locally in your browser.</p>
          </div>
        </div>
      </section>
    </div>);
}
