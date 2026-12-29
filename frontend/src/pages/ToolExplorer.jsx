import { Play } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ErrorBox, Json, PageHeader, Spinner, StatusIcon } from '../components/common.jsx';
import ToolResult from '../components/ToolResult.jsx';
import { useLoad } from '../hooks/useLoad.js';
import { errorMessage, executeTool, getTools } from '../services/api.js';

const toForm = (example) => Object.fromEntries(Object.entries(example).map(([k, v]) => [k, String(v)]));

// The form is generated from the tool's JSON Schema.
function ToolTester({ tool, onRun }) {
  const [values, setValues] = useState(() => toForm(tool.example));
  const [result, setResult] = useState(null);
  const [running, setRunning] = useState(false);
  const { properties, required = [] } = tool.parameters;

  async function run(event) {
    event.preventDefault();
    setRunning(true);
    setResult(null);
    const args = {};
    for (const [key, schema] of Object.entries(properties)) {
      const value = values[key] ?? '';
      if (value === '') continue;
      args[key] = schema.type === 'number' || schema.type === 'integer' ? Number(value) : value;
    }
    try {
      setResult(await executeTool(tool.name, args));
    } catch (error) {
      setResult(error.response?.data?.error ? error.response.data : { ok: false, error: { message: errorMessage(error) } });
    }
    setRunning(false);
    onRun();
  }

  return (
    <div className="space-y-3">
      <form onSubmit={run} className="space-y-3">
        {Object.entries(properties).map(([key, schema]) => {
          const props = {
            id: key,
            className: 'input',
            value: values[key] ?? '',
            required: required.includes(key),
            onChange: (e) => setValues({ ...values, [key]: e.target.value }),
          };
          return (
            <div key={key}>
              <label htmlFor={key} className="mb-1 block text-sm font-medium">
                {key} <span className="font-normal text-slate-400">{schema.type}{required.includes(key) ? ', required' : ''}</span>
              </label>
              {schema.enum ? (
                <select {...props}>
                  <option value="">(default)</option>
                  {schema.enum.map((option) => <option key={option}>{option}</option>)}
                </select>
              ) : (
                <input {...props} type={schema.type === 'string' ? 'text' : 'number'} step="any" min={schema.minimum} max={schema.maximum} />
              )}
              {schema.description && <p className="mt-1 text-xs text-slate-500">{schema.description}</p>}
            </div>
          );
        })}
        <button className="btn" disabled={running}><Play size={16} /> Run tool</button>
      </form>
      {running && <Spinner label="Running…" />}
      {result && (result.ok
        ? <div className="rounded-lg border border-emerald-200 p-3"><ToolResult data={result.data} /></div>
        : <ErrorBox>{result.error.message}</ErrorBox>)}
    </div>
  );
}

export default function ToolExplorer() {
  const { data: tools, error, loading, reload } = useLoad(getTools);
  const [params, setParams] = useSearchParams();
  if (loading) return <Spinner />;
  if (!tools) return <ErrorBox>{error}</ErrorBox>;
  const tool = tools.find((t) => t.name === params.get('tool')) ?? tools[0];

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Tool Explorer">Run any registered tool directly, without the model.</PageHeader>
      <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
        <ul className="space-y-1">
          {tools.map((t) => (
            <li key={t.name}>
              <button type="button" onClick={() => setParams({ tool: t.name })} className={`w-full cursor-pointer rounded-lg border px-3 py-2 text-left text-sm ${t.name === tool.name ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white'}`}>
                <span className="font-medium">{t.name}</span>
                <span className="block text-xs text-slate-400">{t.category}{t.configured ? '' : ' · needs API key'}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="min-w-0 space-y-4">
          <section className="card">
            <h2 className="text-lg font-semibold">{tool.name}</h2>
            <p className="text-sm text-slate-600">{tool.description}</p>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <span className={`rounded-full px-2 py-0.5 ${tool.configured ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                {tool.configured ? 'Ready' : 'Not configured'}
              </span>
              <span className="text-slate-500">{tool.stats.count} runs, {tool.stats.failures} failed</span>
              {tool.stats.last && <span className="flex items-center gap-1 text-slate-500">· last: <StatusIcon ok={tool.stats.last.ok} /> {tool.stats.last.durationMs} ms</span>}
            </p>
          </section>
          <section className="card">
            <h3 className="mb-2 font-medium">Test it</h3>
            <ToolTester key={tool.name} tool={tool} onRun={reload} />
          </section>
          <section className="grid gap-4 xl:grid-cols-2">
            <div className="card"><h3 className="mb-2 font-medium">Input schema</h3><Json value={tool.parameters} /></div>
            <div className="card"><h3 className="mb-2 font-medium">Example arguments</h3><Json value={tool.example} /></div>
          </section>
        </div>
      </div>
    </div>
  );
}
