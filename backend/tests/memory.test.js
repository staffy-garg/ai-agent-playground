// Memory logic, tested with a scripted stand-in for the model (no network).
// scripts/memory-check.js runs the same ideas against the real Groq API.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runAgent } from '../src/agents/agentRunner.js';
import { buildContext } from '../src/services/contextService.js';
import { chatInConversation } from '../src/services/conversationService.js';
import { createConversationStore } from '../src/services/conversationStore.js';
import { createGroqService } from '../src/services/groqService.js';

// Calls a tool when the question starts with "calc", otherwise answers directly.
function setup({ delayMs = 0 } = {}) {
  const requests = [];
  const client = { chat: { completions: { create: async (request) => {
    requests.push(structuredClone(request));
    await new Promise((r) => setTimeout(r, delayMs));
    const last = request.messages.at(-1);
    const message = last.role === 'user' && last.content.startsWith('calc')
      ? { role: 'assistant', content: null, tool_calls: [{ id: `call_${requests.length}`, type: 'function', function: { name: 'calculate', arguments: '{"expression":"1+1"}' } }] }
      : { role: 'assistant', content: `reply ${requests.length}` };
    return { choices: [{ message }] };
  } } } };
  const llm = createGroqService({ client, model: 'm', capabilities: {} });
  const store = createConversationStore({ maxConversations: 3 });
  const chat = (message, conversationId) =>
    chatInConversation({ message, conversationId }, { store, run: (options) => runAgent({ ...options, llm }) });
  return { chat, store, requests };
}

const contents = (request) => request.messages.map((m) => m.content);

test('history, including tool calls and results, is sent on the next turn', async () => {
  const { chat, store, requests } = setup();
  const { conversationId } = await chat('calc please');
  await chat('and again?', conversationId);

  const sent = requests.at(-1).messages;
  assert.deepEqual(sent.map((m) => m.role), ['system', 'user', 'assistant', 'tool', 'assistant', 'user']);
  assert.equal(sent[3].tool_call_id, sent[2].tool_calls[0].id);
  assert.equal(sent.some((m) => 'createdAt' in m || 'meta' in m), false);
  assert.equal(store.get(conversationId).messages.length, 6);
});

test('conversations do not share messages', async () => {
  const { chat, requests } = setup();
  await chat('My name is Rahul');
  await chat('What is my name?');
  assert.equal(contents(requests.at(-1)).includes('My name is Rahul'), false);
});

test('simultaneous messages to one conversation are processed in order', async () => {
  const { chat, store, requests } = setup({ delayMs: 20 });
  const { conversationId } = await chat('first');
  await Promise.all([chat('second', conversationId), chat('third', conversationId)]);
  assert.ok(contents(requests.at(-1)).includes('second'), 'third request sees the second turn');
  assert.deepEqual(store.get(conversationId).messages.filter((m) => m.role === 'user').map((m) => m.content), ['first', 'second', 'third']);
});

test('deleting or clearing during a reply discards that reply', async () => {
  for (const action of ['remove', 'clear']) {
    const { chat, store } = setup({ delayMs: 30 });
    const { conversationId } = await chat('first');
    const pending = chat('second', conversationId);
    await new Promise((r) => setTimeout(r, 5));
    store[action](conversationId);
    await assert.rejects(pending, { code: 'conversation_not_found' });
    if (action === 'clear') assert.equal(store.get(conversationId).messages.length, 0);
  }
});

test('a failed first message leaves no empty conversation', async () => {
  const store = createConversationStore();
  await assert.rejects(chatInConversation({ message: 'hi' }, { store, run: async () => { throw new Error('boom'); } }));
  assert.equal(store.list().length, 0);
});

test('the oldest idle conversation is evicted at the limit', async () => {
  const { chat, store } = setup();
  for (let i = 0; i < 5; i++) await chat(`m${i}`);
  assert.equal(store.list().length, 3);
});

const user = (content) => ({ role: 'user', content });
const answer = (content) => ({ role: 'assistant', content });
const toolTurn = (id, resultSize = 5) => [
  user(`q${id}`),
  { role: 'assistant', content: null, tool_calls: [{ id, type: 'function', function: { name: 'x', arguments: '{}' } }] },
  { role: 'tool', tool_call_id: id, name: 'x', content: 'r'.repeat(resultSize) },
  answer(`a${id}`),
];

test('trimming never splits a tool-call sequence', () => {
  const stored = [...toolTurn('1'), ...toolTurn('2'), ...toolTurn('3')];
  for (let maxMessages = 0; maxMessages <= 12; maxMessages++) {
    const { messages } = buildContext(stored, { maxMessages, maxChars: 100000 });
    assert.ok(messages.length <= maxMessages);
    const calls = messages.flatMap((m) => (m.tool_calls ?? []).map((c) => c.id));
    const results = messages.filter((m) => m.role === 'tool').map((m) => m.tool_call_id);
    assert.deepEqual(calls, results);
    if (messages.length) assert.equal(messages[0].role, 'user');
  }
});

test('an oversized turn is reduced to question and answer', () => {
  const stored = [...toolTurn('1'), ...toolTurn('2', 5000)];
  const context = buildContext(stored, { maxMessages: 30, maxChars: 1000 });
  assert.deepEqual(context.messages.map((m) => m.content), ['q1', null, 'rrrrr', 'a1', 'q2', 'a2']);
  assert.equal(context.omitted, 2);
});
