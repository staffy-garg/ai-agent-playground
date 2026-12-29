import { StatusIcon } from './common.jsx';
import ToolResult from './ToolResult.jsx';

export default function Timeline({ toolCalls }) {
  if (!toolCalls?.length) return null;
  return (
    <ol className="space-y-2 border-l-2 border-indigo-200 pl-3" aria-label="Tool activity">
      {toolCalls.map((call, index) => (
        <li key={`${call.id}-${index}`} className="rounded-lg border border-slate-200 bg-white p-3">
          <details>
            <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
              <StatusIcon ok={call.ok} />
              <b>{call.name}</b>
              <code className="min-w-0 break-all text-xs text-slate-500">{JSON.stringify(call.args)}</code>
              <span className="ml-auto text-xs text-slate-400">turn {call.iteration} · {call.durationMs} ms</span>
            </summary>
            <div className="mt-2">
              {call.ok ? <ToolResult data={call.result} /> : <p className="text-sm text-red-700">{call.result.error}</p>}
            </div>
          </details>
        </li>
      ))}
    </ol>
  );
}
