import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { chat, listAgents } from '../controllers/agentController.js';
import {
  clearConversation, deleteConversation, getConversation, listConversations,
} from '../controllers/conversationController.js';
import { executions, health } from '../controllers/systemController.js';
import { listTools, testTool } from '../controllers/toolController.js';
import { env } from '../config/env.js';

const limiter = (limit) =>
  rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: { code: 'rate_limited', message: 'Too many requests. Wait a minute and try again.' } },
  });

export function createRouter() {
  const router = Router();
  router.use(limiter(env.RATE_LIMIT_PER_MINUTE));

  router.get('/health', health);
  router.get('/agents', listAgents);
  router.get('/tools', listTools);
  router.get('/executions', executions);
  router.get('/conversations', listConversations);
  router.get('/conversations/:conversationId', getConversation);
  router.delete('/conversations/:conversationId', deleteConversation);
  router.post('/conversations/:conversationId/clear', clearConversation);
  // Express 5 forwards errors from async handlers to the error middleware.
  router.post('/tools/:name/execute', testTool);
  // Each chat can trigger several paid API calls, so it has a stricter limit.
  router.post('/agent/chat', limiter(env.AGENT_RATE_LIMIT_PER_MINUTE), chat);

  return router;
}
