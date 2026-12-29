// In-memory history of tool executions. It resets when the server restarts.
import { randomUUID } from 'node:crypto';
import { redact } from '../utils/redact.js';

const MAX_RECENT = 50;
let recent = [];
let total = 0;
const perTool = new Map();

export function recordExecution({ tool, args, ok, error, durationMs, origin }) {
  const entry = redact({
    id: randomUUID(),
    time: new Date().toISOString(),
    tool,
    args,
    ok,
    error: error ?? null,
    durationMs,
    origin, // "agent" or "manual"
  });
  total += 1;
  recent = [entry, ...recent].slice(0, MAX_RECENT);
  const stats = perTool.get(tool) ?? { count: 0, failures: 0, last: null };
  perTool.set(tool, { count: stats.count + 1, failures: stats.failures + (ok ? 0 : 1), last: entry });
  return entry;
}

export const getExecutionSummary = () => ({ totalExecutions: total, recent });
export const getToolStats = (tool) => perTool.get(tool) ?? { count: 0, failures: 0, last: null };
