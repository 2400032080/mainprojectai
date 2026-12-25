import { GraduationCap } from 'lucide-react';
export default function Logo({ compact = false }) {
    return (<div className="flex items-center gap-2.5">
      <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center shadow-button">
        <GraduationCap className="h-5 w-5 text-white"/>
      </div>
      {!compact && (<div className="leading-tight">
          <span className="block font-bold text-ink">LearnMate AI</span>
          <span className="block text-[11px] text-gray-500 font-medium">Intelligent Learning Assistant</span>
        </div>)}
    </div>);
}
