import { Loader2 } from 'lucide-react';
export default function Spinner({ label }) {
    return (<div className="flex items-center justify-center gap-2 py-10 text-gray-500" role="status" aria-live="polite">
      <Loader2 className="h-5 w-5 animate-spin text-primary-500"/>
      {label && <span className="text-sm">{label}</span>}
    </div>);
}
