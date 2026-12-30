import { RefreshCw } from 'lucide-react';
import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import ConversationList from '../components/ConversationList.jsx';
import { ErrorBox, Json, PageHeader, Spinner } from '../components/common.jsx';
import { isDraft, useAgentRuns } from '../hooks/useAgentRuns.jsx';
import { useLoad } from '../hooks/useLoad.js';
import { getConversation } from '../services/api.js';

const roleStyle = {
  user: 'bg-indigo-100 text-indigo-800',
  assistant: 'bg-emerald-100 text-emerald-800',
  tool: 'bg-amber-100 text-amber-800',
};

function Details({ id }) {
  const loader = useCallback(() => getConversation(id), [id]);
  const { data, error, loading, reload } = useLoad(loader);
  if (loading) return <Spinner />;
  if (!data) return <ErrorBox>{error}</ErrorBox>;

  const stats = [
    ['Messages', data.counts.total], ['User', data.counts.user], ['Assistant', data.counts.assistant],
    ['Tool calls', data.counts.toolCalls], ['Tool results', data.counts.toolResults],
  ];

  return (
    <div className="space-y-4">
      {error && <ErrorBox>{error}</ErrorBox>}
      <section className="card space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <code className="min-w-0 text-xs break-all">{data.conversationId}</code>
          <button type="button" onClick={reload} className="ml-auto flex cursor-pointer items-center gap-1 text-sm text-indigo-600"><RefreshCw size={14} /> Refresh</button>
        </div>
        <p className="text-xs text-slate-500">
          Created {new Date(data.createdAt).toLocaleString()} · updated {new Date(data.updatedAt).toLocaleString()} · agent {data.agentId} · {data.status}
        </p>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {stats.map(([label, value]) => (
            <div key={label} className="rounded-lg bg-slate-50 p-2">
              <dt className="text-xs text-slate-500">{label}</dt>
              <dd className="text-xl font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="text-sm text-slate-500">
        This is the stored history in order. “In next request” marks what Groq would receive with your next question.
        A tool result links to its tool call through <code>tool_call_id</code>. The system prompt is added on each request and is not stored.
      </p>
      <ol className="space-y-2">
        {data.messages.map((message, index) => (
          <li key={index} className={`card ${message.inContext ? '' : 'opacity-60'}`}>
            <p className="mb-2 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-400">{index + 1}</span>
              <span className={`rounded-full px-2 py-0.5 font-medium ${roleStyle[message.role]}`}>{message.role}</span>
              {message.tool_calls && <b>tool call</b>}
              {message.tool_call_id && <code className="break-all">{message.name} → {message.tool_call_id}</code>}
              <span className="ml-auto text-slate-400">{message.inContext ? 'In next request' : 'Trimmed from context'}</span>
            </p>
            {message.tool_calls ? (
              <Json value={message.tool_calls} />
            ) : message.role === 'tool' ? (
              <details><summary className="cursor-pointer text-xs text-slate-500">Result JSON</summary><Json value={message.content} /></details>
            ) : (
              <p className="text-sm break-words whitespace-pre-wrap">{message.content}</p>
            )}
          </li>
        ))}
      </ol>
      {data.messages.length === 0 && <p className="card text-sm">This conversation has no messages.</p>}
    </div>
  );
}

export default function Memory() {
  const { activeKey, conversation } = useAgentRuns();

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Memory Inspector">What the server remembers about a conversation.</PageHeader>
      <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
        <ConversationList />
        <div className="min-w-0">
          {isDraft(activeKey) ? (
            <p className="card text-sm">Choose a conversation, or <Link to="/chat" className="text-indigo-600 underline">start chatting</Link>.</p>
          ) : (
            <Details key={`${activeKey}-${conversation?.updatedAt}`} id={activeKey} />
          )}
        </div>
      </div>
    </div>
  );
}
