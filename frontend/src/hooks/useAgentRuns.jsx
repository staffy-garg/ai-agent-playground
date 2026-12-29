// Chat state shared by the Chat and Inspector pages. A "run" is one user message
// plus everything that happened while answering it.
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { errorMessage, sendChat } from '../services/api.js';

const STORAGE_KEY = 'agent-runs';
const Context = createContext(null);

function loadRuns() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY)) ?? [];
    // A run that was still pending when the page reloaded will never finish.
    return saved.map((run) => (run.pending ? { ...run, pending: false, error: 'Interrupted by a page reload' } : run));
  } catch {
    return [];
  }
}

export function AgentRunsProvider({ children }) {
  const [runs, setRuns] = useState(loadRuns);
  const busy = runs.some((run) => run.pending);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(runs.slice(-10)));
    } catch {
      // Storage is full: history just will not survive a reload.
    }
  }, [runs]);

  const send = useCallback(
    async (message, agentId) => {
      const id = crypto.randomUUID();
      // Previous successful turns give the model conversation memory.
      const history = runs
        .filter((run) => run.answer && run.status === 'completed')
        .slice(-4)
        .flatMap((run) => [
          { role: 'user', content: run.message },
          { role: 'assistant', content: run.answer.slice(0, 8000) },
        ]);
      const update = (changes) => setRuns((all) => all.map((r) => (r.id === id ? { ...r, ...changes, pending: false } : r)));

      setRuns((all) => [...all, { id, message, agentId, pending: true, time: new Date().toISOString() }]);
      try {
        update(await sendChat({ message, agentId, history }));
      } catch (error) {
        const body = error.response?.data;
        update({ error: errorMessage(error), trace: body?.trace, toolCalls: body?.toolCalls });
      }
    },
    [runs],
  );

  const clear = useCallback(() => setRuns([]), []);

  return <Context.Provider value={{ runs, busy, send, clear }}>{children}</Context.Provider>;
}

export const useAgentRuns = () => useContext(Context);
