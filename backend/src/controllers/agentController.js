import { agentProfiles } from '../agents/agentProfiles.js';
import { chatInConversation } from '../services/conversationService.js';
import { AppError, formatZodError } from '../utils/errors.js';
import { chatRequestSchema } from '../validators/requestSchemas.js';

export const listAgents = (req, res) => res.json({ agents: agentProfiles });

export async function chat(req, res) {
  const parsed = chatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(formatZodError(parsed.error), { status: 400, code: 'invalid_request' });
  }
  res.json(await chatInConversation(parsed.data));
}
