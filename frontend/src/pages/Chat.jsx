import { SearchCode, Send, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Answer from '../components/Answer.jsx';
import { ErrorBox, PageHeader, Spinner } from '../components/common.jsx';
import { exampleGroups } from '../components/examples.js';
import Timeline from '../components/Timeline.jsx';
import { useAgentRuns } from '../hooks/useAgentRuns.jsx';
import { useLoad } from '../hooks/useLoad.js';
import { getAgents, getHealth } from '../services/api.js';

export default function Chat() {
  const { runs, busy, send, clear } = useAgentRuns();
  const [params, setParams] = useSearchParams();
  const agentId = params.get('agent') ?? 'multi';
  const [input, setInput] = useState('');
  const agents = useLoad(getAgents);
  const health = useLoad(getHealth);
  const bottom = useRef(null);

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth' }); }, [runs]);

  function submit(event) {
    event.preventDefault();
    const message = input.trim();
    if (!message || busy) return;
    setInput('');
    send(message, agentId);
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Agent Chat">Ask in plain language. The model decides which tools to call.</PageHeader>

      {agents.error && <ErrorBox>{agents.error}</ErrorBox>}
      {health.data && !health.data.groqConfigured && (
        <ErrorBox>GROQ_API_KEY is not set in backend/.env, so the agent cannot answer yet. The Tool Explorer still works.</ErrorBox>
      )}

      <div className="my-3 flex flex-wrap items-center gap-2">
        <label className="text-sm font-medium" htmlFor="agent">Agent</label>
        <select id="agent" className="input w-auto" value={agentId} onChange={(e) => setParams({ agent: e.target.value })}>
          {(agents.data ?? []).map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
        </select>
        {health.data && <span className="text-xs text-slate-400">{health.data.model}</span>}
        <button type="button" onClick={clear} disabled={busy || runs.length === 0} className="ml-auto flex cursor-pointer items-center gap-1 text-sm text-slate-500 disabled:opacity-40">
          <Trash2 size={14} /> Clear chat
        </button>
      </div>

      <details className="card mb-4" open={runs.length === 0}>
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

      <div className="space-y-6" aria-live="polite">
        {runs.map((run) => (
          <article key={run.id} className="space-y-3">
            <p className="ml-auto w-fit max-w-[85%] rounded-2xl bg-indigo-600 px-4 py-2 text-sm whitespace-pre-wrap text-white">{run.message}</p>
            {run.pending && <Spinner label="The agent is working: calling the model and tools…" />}
            <Timeline toolCalls={run.toolCalls} />
            {run.error && <ErrorBox>{run.error}</ErrorBox>}
            {run.answer && <div className="card"><Answer text={run.answer} /></div>}
            {run.trace && (
              <Link to={`/inspector/${run.id}`} className="flex w-fit items-center gap-1 text-xs text-indigo-600">
                <SearchCode size={14} /> Inspect this execution
              </Link>
            )}
          </article>
        ))}
        <div ref={bottom} />
      </div>

      <form onSubmit={submit} className="sticky bottom-0 mt-4 flex gap-2 bg-slate-50 py-3">
        <input className="input" value={input} maxLength={2000} onChange={(e) => setInput(e.target.value)} placeholder="Ask the agent…" aria-label="Message" />
        <button className="btn" disabled={busy || !input.trim()}><Send size={16} /> Send</button>
      </form>
    </div>
  );
}
