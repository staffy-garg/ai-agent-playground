import { Plus, Trash2 } from 'lucide-react';
import { useAgentRuns } from '../hooks/useAgentRuns.jsx';

export default function ConversationList() {
  const { conversations, activeKey, open, startNew, remove } = useAgentRuns();

  return (
    <aside className="card h-fit space-y-2" aria-label="Conversations">
      <button type="button" className="btn w-full" onClick={startNew}><Plus size={16} /> New conversation</button>
      {conversations.length === 0 && <p className="text-xs text-slate-500">No saved conversations.</p>}
      <ul className="max-h-48 space-y-1 overflow-auto lg:max-h-[70vh]">
        {conversations.map((item) => (
          <li key={item.conversationId} className={`flex items-center gap-1 rounded-lg ${item.conversationId === activeKey ? 'bg-indigo-50' : 'hover:bg-slate-50'}`}>
            <button type="button" onClick={() => open(item.conversationId)} aria-current={item.conversationId === activeKey} className="min-w-0 flex-1 cursor-pointer px-2 py-1.5 text-left">
              <span className="block truncate text-sm">{item.title}</span>
              <span className="block text-xs text-slate-400">
                {item.status === 'processing' ? 'replying…' : `${item.counts.total} messages · ${new Date(item.updatedAt).toLocaleTimeString()}`}
              </span>
            </button>
            <button type="button" onClick={() => window.confirm(`Delete "${item.title}"?`) && remove(item.conversationId)} aria-label={`Delete ${item.title}`} className="cursor-pointer p-2 text-slate-400 hover:text-red-600">
              <Trash2 size={14} />
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
