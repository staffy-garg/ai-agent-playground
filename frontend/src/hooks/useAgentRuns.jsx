// Chat state shared by the Chat, Memory and Inspector pages.
//
// The SERVER owns the conversation history. The browser only remembers which
// conversation is open (its ID) and sends that ID with each new message.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import * as api from '../services/api.js';

const RUNS_KEY = 'agent-runs'; // execution traces for the Inspector
const ACTIVE_KEY = 'active-conversation';
const Context = createContext(null);

const newDraft = () => `draft-${crypto.randomUUID()}`; // a chat with no server ID yet
export const isDraft = (key) => key.startsWith('draft-');

function loadRuns() {
  try {
    return JSON.parse(sessionStorage.getItem(RUNS_KEY)) ?? [];
  } catch {
    return [];
  }
}

export function AgentRunsProvider({ children }) {
  const [activeKey, setActiveKey] = useState(() => localStorage.getItem(ACTIVE_KEY) ?? newDraft());
  const [conversations, setConversations] = useState([]);
  const [conversation, setConversation] = useState(null); // details of the open one
  const [pending, setPending] = useState({}); // key -> message waiting for a reply
  const [errors, setErrors] = useState({}); // key -> error text
  const [notice, setNotice] = useState(null);
  const [runs, setRuns] = useState(loadRuns);
  // Lets async code see which chat is open *now*, not when the request started.
  const activeRef = useRef(activeKey);

  const open = useCallback((key) => {
    activeRef.current = key;
    setActiveKey(key);
    setNotice(null);
    setConversation((current) => (current?.conversationId === key ? current : null));
    if (isDraft(key)) localStorage.removeItem(ACTIVE_KEY);
    else localStorage.setItem(ACTIVE_KEY, key);
  }, []);
  const startNew = useCallback(() => open(newDraft()), [open]);

  const setError = (key, text) => setErrors((all) => ({ ...all, [key]: text }));

  const refreshList = useCallback(async () => {
    try {
      setConversations(await api.getConversations());
    } catch (error) {
      setNotice(api.errorMessage(error));
    }
  }, []);

  const loadConversation = useCallback(async (id) => {
    try {
      const data = await api.getConversation(id);
      if (activeRef.current === id) setConversation(data);
    } catch (error) {
      if (activeRef.current !== id) return;
      if (error.response?.status === 404) {
        startNew();
        setNotice(api.errorMessage(error));
      } else setNotice(api.errorMessage(error));
    }
  }, [startNew]);

  useEffect(() => { refreshList(); }, [refreshList]);
  useEffect(() => { if (!isDraft(activeKey)) loadConversation(activeKey); }, [activeKey, loadConversation]);
  useEffect(() => {
    try {
      sessionStorage.setItem(RUNS_KEY, JSON.stringify(runs.slice(-10)));
    } catch {
      // Storage is full: traces just will not survive a reload.
    }
  }, [runs]);

  const send = useCallback(
    async (message, agentId) => {
      const key = activeRef.current;
      const run = { id: crypto.randomUUID(), message, time: new Date().toISOString() };
      setPending((all) => ({ ...all, [key]: message }));
      setError(key, null);
      setNotice(null);

      let conversationId = isDraft(key) ? undefined : key;
      try {
        const reply = await api.sendChat({ message, conversationId, ...(!conversationId && { agentId }) });
        conversationId = reply.conversationId;
        setRuns((all) => [...all, { ...run, conversationId, trace: reply.trace }]);
        if (activeRef.current === key) open(conversationId);
        await loadConversation(conversationId);
      } catch (error) {
        const body = error.response?.data;
        const text = api.errorMessage(error);
        if (body?.trace) setRuns((all) => [...all, { ...run, conversationId: body.conversationId, error: text, trace: body.trace }]);
        if (body?.error?.code === 'conversation_not_found' && activeRef.current === key) {
          startNew();
          setNotice(text);
        } else setError(key, text);
      } finally {
        setPending(({ [key]: done, ...rest }) => rest);
        refreshList();
      }
    },
    [open, startNew, loadConversation, refreshList],
  );

  const change = useCallback(
    async (action, id) => {
      try {
        await action(id);
        setRuns((all) => all.filter((run) => run.conversationId !== id));
        if (activeRef.current === id) {
          if (action === api.deleteConversation) startNew();
          else await loadConversation(id);
        }
      } catch (error) {
        setNotice(api.errorMessage(error));
      }
      refreshList();
    },
    [startNew, loadConversation, refreshList],
  );

  const value = {
    activeKey,
    conversations,
    conversation: conversation?.conversationId === activeKey ? conversation : null,
    pendingMessage: pending[activeKey],
    error: errors[activeKey],
    notice,
    runs,
    open,
    startNew,
    send,
    remove: (id) => change(api.deleteConversation, id),
    clear: (id) => change(api.clearConversation, id),
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const useAgentRuns = () => useContext(Context);
