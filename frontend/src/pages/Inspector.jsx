import { Link, useNavigate, useParams } from 'react-router-dom';
import Answer from '../components/Answer.jsx';
import { ErrorBox, Json, PageHeader, StatusIcon } from '../components/common.jsx';
import { useAgentRuns } from '../hooks/useAgentRuns.jsx';

function Step({ number, title, open, children }) {
  return (
    <li className="card">
      <details open={open}>
        <summary className="cursor-pointer text-sm font-semibold">{number}. {title}</summary>
        <div className="mt-3 space-y-3">{children}</div>
      </details>
    </li>
  );
}

const Label = ({ children }) => <p className="text-xs font-semibold text-slate-400 uppercase">{children}</p>;

// Turns one trace entry from the backend into a readable step.
function describe(step) {
  switch (step.type) {
    case 'user_message':
      return { title: `User message (${step.agent})`, open: true, body: <p className="text-sm">{step.content}</p> };
    case 'memory':
      return {
        title: `Memory: ${step.historyMessagesSent} earlier messages loaded`,
        open: true,
        body: <Json value={{ stored: step.historyMessagesStored, sent: step.historyMessagesSent, omitted: step.historyMessagesOmitted }} />,
      };
    case 'llm_request': {
      const { tools, messages, ...settings } = step.request;
      return {
        title: `${step.iteration === 1 ? 'Groq request' : 'Follow-up Groq request'} (model call ${step.iteration}, ${messages.length} messages)`,
        body: (
          <>
            <Label>Settings</Label><Json value={settings} />
            <Label>Messages sent</Label><Json value={messages} />
            <Label>Tool definitions supplied ({tools.length})</Label><Json value={tools} />
          </>
        ),
      };
    }
    case 'llm_response':
      return {
        title: step.toolCalls.length
          ? `Groq selected ${step.toolCalls.length} tool call(s): ${step.toolCalls.map((c) => c.function.name).join(', ')}`
          : 'Groq replied with text',
        open: true,
        body: (
          <>
            <Label>finish_reason: {step.finishReason}</Label>
            <Json value={step.toolCalls.length ? step.toolCalls : step.content} />
            {step.usage && <><Label>Token usage</Label><Json value={step.usage} /></>}
          </>
        ),
      };
    case 'tool_execution':
      return {
        title: <span className="inline-flex items-center gap-2">Backend execution: {step.name} <StatusIcon ok={step.ok} /> <span className="font-normal text-slate-400">{step.durationMs} ms{step.parallel ? ', in parallel' : ''}</span></span>,
        body: (
          <>
            <Label>tool_call_id</Label><Json value={step.id} />
            <Label>Arguments from Groq (raw string)</Label><Json value={step.rawArguments ?? ''} />
            <Label>Arguments after validation</Label><Json value={step.args} />
            <Label>Actual tool response</Label><Json value={step.result} />
          </>
        ),
      };
    default:
      return { title: `Final answer (${step.status})`, open: true, body: <Answer text={step.content} /> };
  }
}

export default function Inspector() {
  const { runId } = useParams();
  const navigate = useNavigate();
  const { runs } = useAgentRuns();
  const traced = runs.filter((run) => run.trace);
  const run = traced.find((r) => r.id === runId) ?? traced.at(-1);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Execution Inspector">Every step of an agent request. API keys are never part of this data.</PageHeader>
      {!run ? (
        <p className="card text-sm">No executions yet. <Link className="text-indigo-600 underline" to="/chat">Send a message</Link> first.</p>
      ) : (
        <>
          <select className="input mb-4" aria-label="Choose a request" value={run.id} onChange={(e) => navigate(`/inspector/${e.target.value}`)}>
            {[...traced].reverse().map((r) => <option key={r.id} value={r.id}>{new Date(r.time).toLocaleTimeString()} — {r.message}</option>)}
          </select>
          {run.error && <div className="mb-3"><ErrorBox>{run.error}</ErrorBox></div>}
          <ol className="space-y-3">
            {run.trace.map((step, index) => {
              const { title, body, open } = describe(step);
              return <Step key={`${run.id}-${index}`} number={index + 1} title={title} open={open}>{body}</Step>;
            })}
          </ol>
        </>
      )}
    </div>
  );
}
