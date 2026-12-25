import { FileQuestion } from 'lucide-react';
export default function EmptyState({ icon: Icon = FileQuestion, title, description, action }) {
    return (<div className="flex flex-col items-center justify-center text-center py-16 px-6">
      <div className="h-14 w-14 rounded-xl2 bg-primary-50 flex items-center justify-center mb-4">
        <Icon className="h-7 w-7 text-primary-400"/>
      </div>
      <h3 className="text-base font-semibold mb-1.5">{title}</h3>
      <p className="text-sm text-gray-500 max-w-xs leading-relaxed mb-5">{description}</p>
      {action && (<button onClick={action.onClick} className="btn-primary">
          {action.label}
        </button>)}
    </div>);
}
