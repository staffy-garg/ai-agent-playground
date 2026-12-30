// CONTEXT MANAGEMENT: chooses which stored messages are sent to the model.
//
// Stored history can be long, but every message costs tokens. We keep the newest
// turns that fit the limits. Trimming happens by whole TURN (user message up to
// the final answer), because Groq rejects a "tool" message whose assistant
// tool_calls message is missing, and the other way round.
import { env } from '../config/env.js';

// Only these fields go to Groq. createdAt, meta and so on stay on the server.
const toApiMessage = ({ role, content, tool_calls, tool_call_id, name }) => ({
  role,
  content,
  ...(tool_calls && { tool_calls }),
  ...(tool_call_id && { tool_call_id, name }),
});

export function groupTurns(messages) {
  const turns = [];
  for (const message of messages) {
    if (message.role === 'user' || turns.length === 0) turns.push([]);
    turns.at(-1).push(message);
  }
  return turns;
}

const size = (messages) => JSON.stringify(messages.map(toApiMessage)).length;

export function buildContext(stored, { maxMessages = env.MEMORY_MAX_MESSAGES, maxChars = env.MEMORY_MAX_CHARS } = {}) {
  let selected = [];
  let chars = 0;
  for (const turn of groupTurns(stored).reverse()) {
    // If a full turn is too big (for example long search results), keep just the
    // question and final answer, which is still a valid sequence.
    const compact = turn.filter((m) => m.role === 'user' || (m.role === 'assistant' && !m.tool_calls));
    const fits = (candidate) =>
      selected.length + candidate.length <= maxMessages && chars + size(candidate) <= maxChars;
    const choice = [turn, compact].find(fits);
    if (!choice) break; // stop here: never leave a gap in the middle of the history
    selected = [...choice, ...selected];
    chars += size(choice);
  }
  const included = new Set(selected);
  return { messages: selected.map(toApiMessage), included, total: stored.length, omitted: stored.length - selected.length };
}
