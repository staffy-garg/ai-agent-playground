// CONVERSATION STATE: what the server remembers about each chat.
// It lives in a Map, so it is lost when the process restarts.
import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

const MAX_STORED_MESSAGES = 200; // per conversation
const MAX_WAITING = 3; // requests queued on one conversation

const notFound = () =>
  new AppError('Conversation not found. It may have been deleted, or the backend restarted.', {
    status: 404, code: 'conversation_not_found',
  });

export function createConversationStore({ maxConversations = env.MEMORY_MAX_CONVERSATIONS } = {}) {
  const conversations = new Map();
  const locks = new Map(); // id -> { tail: Promise, count: number }

  function get(id) {
    const conversation = conversations.get(id);
    if (!conversation) throw notFound();
    return conversation;
  }

  function create({ agentId }) {
    if (conversations.size >= maxConversations) {
      // Make room by dropping the conversation that has been idle longest.
      const oldest = [...conversations.values()]
        .filter((c) => !locks.has(c.id))
        .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))[0];
      if (!oldest) throw new AppError('Too many active conversations', { status: 429, code: 'too_many_conversations' });
      conversations.delete(oldest.id);
    }
    const now = new Date().toISOString();
    const conversation = { id: randomUUID(), agentId, title: 'New conversation', messages: [], createdAt: now, updatedAt: now };
    conversations.set(conversation.id, conversation);
    return conversation;
  }

  // RACE CONDITIONS: two messages for one conversation must not both read the old
  // history and then write over each other. Each call waits for the previous one.
  // Different conversations have different queues and run at the same time.
  async function withLock(id, task) {
    const lock = locks.get(id) ?? { tail: Promise.resolve(), count: 0 };
    if (lock.count > MAX_WAITING) {
      throw new AppError('This conversation is busy. Wait for the current reply.', { status: 429, code: 'conversation_busy' });
    }
    lock.count++;
    locks.set(id, lock);
    const result = lock.tail.then(task);
    lock.tail = result.catch(() => {}); // a failure must not block the queue
    try {
      return await result;
    } finally {
      if (--lock.count === 0) locks.delete(id);
    }
  }

  // Saves one complete turn at once, so history never holds half a tool sequence.
  function appendTurn(conversation, messages) {
    // The conversation may have been deleted while the model was working.
    if (conversations.get(conversation.id) !== conversation) throw notFound();
    const now = new Date().toISOString();
    conversation.messages.push(...messages.map((message) => ({ ...message, createdAt: now })));
    // Trim whole turns (a turn starts at a user message), never part of one.
    while (conversation.messages.length > MAX_STORED_MESSAGES) {
      const nextTurn = conversation.messages.findIndex((m, i) => i > 0 && m.role === 'user');
      if (nextTurn === -1) break;
      conversation.messages.splice(0, nextTurn);
    }
    if (conversation.title === 'New conversation') conversation.title = messages[0].content.slice(0, 60);
    conversation.updatedAt = now;
  }

  function clear(id) {
    const conversation = get(id);
    // Replace the object, so a reply still being generated cannot be written back.
    const fresh = { ...conversation, title: 'New conversation', messages: [], updatedAt: new Date().toISOString() };
    conversations.set(id, fresh);
    return fresh;
  }

  function remove(id) {
    if (!conversations.delete(id)) throw notFound();
  }

  return {
    create, get, remove, clear, appendTurn, withLock,
    list: () => [...conversations.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    status: (id) => (locks.has(id) ? 'processing' : 'active'),
  };
}

export const conversationStore = createConversationStore();
