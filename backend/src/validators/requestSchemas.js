// Validation for the HTTP request bodies sent by the frontend.
import { z } from 'zod';

export const chatRequestSchema = z.strictObject({
  message: z.string().trim().min(1).max(2000),
  agentId: z.string().max(40).default('multi'),
  // Earlier turns, so follow-up questions work. Only plain user/assistant text is
  // accepted: the client cannot inject system or tool messages.
  history: z
    .array(z.strictObject({ role: z.enum(['user', 'assistant']), content: z.string().max(8000) }))
    .max(10)
    .default([]),
});

export const toolTestSchema = z.strictObject({
  args: z.record(z.string(), z.unknown()).default({}),
});
