import { Activity, Bot, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ErrorBox, PageHeader, Spinner, StatusIcon } from '../components/common.jsx';
import { useLoad } from '../hooks/useLoad.js';
import { getAgents, getExecutions, getHealth, getTools } from '../services/api.js';

const Stat = ({ icon: Icon, label, value }) => (
  <div className="card flex items-center gap-3">
    <Icon className="text-indigo-600" />
    <div><p className="text-2xl font-semibold">{value}</p><p className="text-xs text-slate-500">{label}</p></div>
  </div>
);

const loadDashboard = async () => {
  const [agents, tools, executions, health] = await Promise.all([getAgents(), getTools(), getExecutions(), getHealth()]);
  return { agents, tools, executions, health };
};

export default function Dashboard() {
  const { data, error, loading } = useLoad(loadDashboard);
  if (loading) return <Spinner />;
  if (!data) return <ErrorBox>{error}</ErrorBox>;
  const { agents, tools, executions, health } = data;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title="Dashboard">Model: {health.model} · max {health.maxIterations} model calls per request</PageHeader>
      {(!health.groqConfigured || !health.tavilyConfigured) && (
        <ErrorBox>
          Missing in backend/.env: {[!health.groqConfigured && 'GROQ_API_KEY', !health.tavilyConfigured && 'TAVILY_API_KEY'].filter(Boolean).join(', ')}. Add it and restart the backend.
        </ErrorBox>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat icon={Bot} label="Agents" value={agents.length} />
        <Stat icon={Wrench} label="Tools" value={tools.length} />
        <Stat icon={Activity} label="Total tool executions" value={executions.totalExecutions} />
      </div>

      <section>
        <h2 className="mb-2 font-semibold">Available agents</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {agents.map((agent) => (
            <Link key={agent.id} to={`/chat?agent=${agent.id}`} className="card hover:border-indigo-400">
              <p className="font-medium">{agent.name}</p>
              <p className="text-sm text-slate-500">{agent.description}</p>
              <p className="mt-2 text-xs text-slate-400">{agent.tools.join(' · ')}</p>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-2 font-semibold">Available tools</h2>
        <div className="flex flex-wrap gap-2">
          {tools.map((tool) => (
            <Link key={tool.name} to={`/tools?tool=${tool.name}`} className="rounded-full border border-slate-200 bg-white px-3 py-1 text-sm hover:border-indigo-400">
              {tool.name}{!tool.configured && <span className="text-amber-600"> (needs key)</span>}
            </Link>
          ))}
        </div>
      </section>

      <section className="card">
        <h2 className="mb-2 font-semibold">Recent executions</h2>
        {executions.recent.length === 0 ? (
          <p className="text-sm text-slate-500">Nothing yet. Try the chat or the Tool Explorer.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {executions.recent.slice(0, 10).map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <StatusIcon ok={item.ok} />
                <b>{item.tool}</b>
                <code className="min-w-0 break-all text-xs text-slate-500">{JSON.stringify(item.args)}</code>
                <span className="ml-auto text-xs text-slate-400">{item.origin} · {item.durationMs} ms · {new Date(item.time).toLocaleTimeString()}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
