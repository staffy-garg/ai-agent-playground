import { buildContext } from '../services/contextService.js';
import { conversationStore as store } from '../services/conversationStore.js';
import { AppError } from '../utils/errors.js';
import { redact } from '../utils/redact.js';
import { conversationIdSchema } from '../validators/requestSchemas.js';

function readId(req) {
  const parsed = conversationIdSchema.safeParse(req.params.conversationId);
  if (!parsed.success) throw new AppError('Invalid conversation ID', { status: 400, code: 'invalid_conversation_id' });
  return parsed.data;
}

function summarize(conversation) {
  const { messages } = conversation;
  const count = (role) => messages.filter((m) => m.role === role).length;
  return {
    conversationId: conversation.id,
    agentId: conversation.agentId,
    title: conversation.title,
    status: store.status(conversation.id),
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    counts: {
      total: messages.length,
      user: count('user'),
      assistant: count('assistant'),
      toolCalls: messages.reduce((sum, m) => sum + (m.tool_calls?.length ?? 0), 0),
      toolResults: count('tool'),
    },
  };
}

export const listConversations = (req, res) =>
  res.json({ conversations: redact(store.list().map(summarize)) });

export function getConversation(req, res) {
  const conversation = store.get(readId(req));
  const { included } = buildContext(conversation.messages);
  res.json(
    redact({
      ...summarize(conversation),
      // inContext: would this stored message be sent with the next question?
      messages: conversation.messages.map((message) => ({ ...message, inContext: included.has(message) })),
    }),
  );
}

export function deleteConversation(req, res) {
  const id = readId(req);
  store.remove(id);
  res.json({ conversationId: id, deleted: true });
}

export const clearConversation = (req, res) => res.json(summarize(store.clear(readId(req))));
