import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useEffect } from 'react';
export default function Toast({ type, message, onClose }) {
    useEffect(() => {
        const t = setTimeout(onClose, 4500);
        return () => clearTimeout(t);
    }, [onClose]);
    const icon = type === 'success' ? (<CheckCircle2 className="h-5 w-5 text-secondary-500 shrink-0"/>) : type === 'error' ? (<AlertTriangle className="h-5 w-5 text-red-500 shrink-0"/>) : (<Info className="h-5 w-5 text-primary-500 shrink-0"/>);
    return (<div role="status" className="fixed bottom-6 right-6 z-[100] flex items-start gap-3 rounded-xl2 border border-line bg-white px-4 py-3.5 shadow-cardHover animate-fade-up max-w-sm">
      {icon}
      <p className="text-sm text-ink leading-relaxed pr-2">{message}</p>
      <button onClick={onClose} aria-label="Dismiss notification" className="text-gray-400 hover:text-ink transition shrink-0">
        <X className="h-4 w-4"/>
      </button>
    </div>);
}
