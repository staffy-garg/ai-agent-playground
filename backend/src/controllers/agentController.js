import { agentProfiles, getAgentProfile } from '../agents/agentProfiles.js';
import { runAgent } from '../agents/agentRunner.js';
import { AppError, formatZodError } from '../utils/errors.js';
import { chatRequestSchema } from '../validators/requestSchemas.js';

export const listAgents = (req, res) => res.json({ agents: agentProfiles });

export async function chat(req, res) {
  const parsed = chatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(formatZodError(parsed.error), { status: 400, code: 'invalid_request' });
  }
  const profile = getAgentProfile(parsed.data.agentId);
  if (!profile) throw new AppError('Unknown agent', { status: 404, code: 'unknown_agent' });

  res.json(await runAgent({ ...parsed.data, profile }));
}
