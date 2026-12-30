// Ties memory to the existing agent loop:
//   load history -> trim it -> run the agent -> save the new turn
import { getAgentProfile } from '../agents/agentProfiles.js';
import { runAgent } from '../agents/agentRunner.js';
import { AppError } from '../utils/errors.js';
import { buildContext } from './contextService.js';
import { conversationStore } from './conversationStore.js';

export async function chatInConversation(
  { conversationId, message, agentId },
  { store = conversationStore, run = runAgent } = {},
) {
  if (agentId && !getAgentProfile(agentId)) {
    throw new AppError('Unknown agent', { status: 404, code: 'unknown_agent' });
  }
  const isNew = !conversationId;
  // A conversation keeps the agent it started with, so the tool calls in its
  // history always match the tools offered to the model.
  const id = isNew ? store.create({ agentId: agentId ?? 'multi' }).id : store.get(conversationId).id;

  return store.withLock(id, async () => {
    // Read inside the lock, so an earlier queued message is already included.
    const conversation = store.get(id);
    const context = buildContext(conversation.messages);
    const memory = { historyMessagesStored: context.total, historyMessagesSent: context.messages.length, historyMessagesOmitted: context.omitted };

    try {
      const { turnMessages, ...result } = await run({
        message,
        history: context.messages,
        memory,
        profile: getAgentProfile(conversation.agentId),
      });
      // Keep what the UI needs to redraw this turn on the final assistant message.
      const last = turnMessages.at(-1);
      last.meta = { status: result.status, iterations: result.iterations, toolCalls: result.toolCalls };
      store.appendTurn(conversation, turnMessages);
      return { conversationId: id, agentId: conversation.agentId, memory, ...result };
    } catch (error) {
      // A failed turn is not saved; sending the message again is safe. Do not
      // leave an empty conversation behind if the very first message failed.
      if (isNew && conversation.messages.length === 0 && error.code !== 'conversation_not_found') store.remove(id);
      else error.conversationId = id;
      throw error;
    }
  });
}
