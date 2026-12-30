import { Brain, Eraser, SearchCode, Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Answer from '../components/Answer.jsx';
import { ErrorBox, PageHeader, Spinner } from '../components/common.jsx';
import ConversationList from '../components/ConversationList.jsx';
import { exampleGroups } from '../components/examples.js';
import Timeline from '../components/Timeline.jsx';
import { isDraft, useAgentRuns } from '../hooks/useAgentRuns.jsx';
import { useLoad } from '../hooks/useLoad.js';
import { getAgents, getHealth } from '../services/api.js';

const UserBubble = ({ children }) => (
  <p className="ml-auto w-fit max-w-[85%] rounded-2xl bg-indigo-600 px-4 py-2 text-sm whitespace-pre-wrap text-white">{children}</p>
);

// Stored messages also include tool calls and tool results. The chat shows the
// question, the tool timeline (saved in meta) and the final answer.
function Message({ message }) {
  if (message.role === 'user') return <UserBubble>{message.content}</UserBubble>;
  if (!message.meta) return null;
  return (
    <div className="space-y-3">
      <Timeline toolCalls={message.meta.toolCalls} />
      <div className="card"><Answer text={message.content} /></div>
    </div>
  );
}

export default function Chat() {
  const { activeKey, conversation, pendingMessage, error, notice, runs, send, clear } = useAgentRuns();
  const [params, setParams] = useSearchParams();
  const [input, setInput] = useState('');
  const agents = useLoad(getAgents);
  const health = useLoad(getHealth);
  const bottom = useRef(null);
  const draft = isDraft(activeKey);
  const agentId = conversation?.agentId ?? params.get('agent') ?? 'multi';
  const messages = conversation?.messages ?? [];
  const loading = !draft && !conversation;
  const lastRun = runs.filter((run) => run.conversationId === activeKey).at(-1);

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages.length, pendingMessage]);

  function submit(event) {
    event.preventDefault();
    const message = input.trim();
    if (!message || pendingMessage || loading) return;
    setInput('');
    send(message, agentId);
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Agent Chat">Ask in plain language. The agent remembers earlier messages of the same conversation.</PageHeader>

      {agents.error && <ErrorBox>{agents.error}</ErrorBox>}
      {health.data && !health.data.groqConfigured && (
        <ErrorBox>GROQ_API_KEY is not set in backend/.env, so the agent cannot answer yet. The Tool Explorer still works.</ErrorBox>
      )}
      {notice && <ErrorBox>{notice}</ErrorBox>}

      <div className="mt-3 grid gap-4 lg:grid-cols-[16rem_1fr]">
        <ConversationList />
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <label className="text-sm font-medium" htmlFor="agent">Agent</label>
            <select id="agent" className="input w-auto" value={agentId} disabled={!draft} title={draft ? undefined : 'Start a new conversation to change the agent'} onChange={(e) => setParams({ agent: e.target.value })}>
              {(agents.data ?? []).map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
            </select>
            {health.data && <span className="text-xs text-slate-400">{health.data.model}</span>}
            {!draft && (
              <span className="ml-auto flex gap-3 text-sm text-slate-500">
                <Link to="/memory" className="flex items-center gap-1"><Brain size={14} /> Memory</Link>
                <button type="button" disabled={Boolean(pendingMessage) || messages.length === 0} onClick={() => window.confirm('Clear all messages in this conversation?') && clear(activeKey)} className="flex cursor-pointer items-center gap-1 disabled:opacity-40">
                  <Eraser size={14} /> Clear conversation
                </button>
              </span>
            )}
          </div>

          <details key={draft ? 'open' : 'closed'} className="card mb-4" open={draft && !pendingMessage}>
            <summary className="cursor-pointer text-sm font-medium">Example questions</summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {exampleGroups.map((group) => (
                <div key={group.title}>
                  <p className="mb-1 text-xs font-semibold text-slate-400 uppercase">{group.title}</p>
                  {group.questions.map((question) => (
                    <button key={question} type="button" onClick={() => setInput(question)} className="block w-full cursor-pointer rounded px-2 py-1 text-left text-sm hover:bg-indigo-50">
                      {question}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </details>

          <div className="space-y-3" aria-live="polite">
            {loading && <Spinner label="Loading conversation…" />}
            {messages.map((message, index) => <Message key={index} message={message} />)}
            {pendingMessage && (
              <>
                <UserBubble>{pendingMessage}</UserBubble>
                <Spinner label="The agent is working: calling the model and tools…" />
              </>
            )}
            {error && <ErrorBox>{error} Your message was not saved, so you can send it again.</ErrorBox>}
            {lastRun && !pendingMessage && (
              <Link to={`/inspector/${lastRun.id}`} className="flex w-fit items-center gap-1 text-xs text-indigo-600">
                <SearchCode size={14} /> Inspect the last execution
              </Link>
            )}
            <div ref={bottom} />
          </div>

          <form onSubmit={submit} className="sticky bottom-0 mt-4 flex gap-2 bg-slate-50 py-3">
            <input className="input" value={input} maxLength={2000} onChange={(e) => setInput(e.target.value)} placeholder="Ask the agent…" aria-label="Message" />
            <button className="btn" disabled={Boolean(pendingMessage) || loading || !input.trim()}><Send size={16} /> Send</button>
          </form>
        </div>
      </div>
    </div>
  );
}
