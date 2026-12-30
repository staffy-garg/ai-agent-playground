// Validation for the HTTP request bodies sent by the frontend.
import { z } from 'zod';

export const conversationIdSchema = z.uuid();

// strictObject rejects anything else, such as a "history" or "role" field: the
// server owns the history, so a client cannot inject system or tool messages.
export const chatRequestSchema = z.strictObject({
  conversationId: conversationIdSchema.optional(),
  message: z.string().trim().min(1).max(2000),
  agentId: z.string().max(40).optional(), // only used when starting a conversation
});

export const toolTestSchema = z.strictObject({
  args: z.record(z.string(), z.unknown()).default({}),
});
