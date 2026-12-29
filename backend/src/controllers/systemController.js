import { env } from '../config/env.js';
import { getExecutionSummary } from '../services/executionStore.js';
import { groqService } from '../services/groqService.js';

// Reports only *whether* keys are set, never their values.
export const health = (req, res) =>
  res.json({
    status: 'ok',
    model: groqService.model,
    modelSupportsParallelToolCalls: groqService.capabilities.parallelToolCalls,
    groqConfigured: Boolean(env.GROQ_API_KEY),
    tavilyConfigured: Boolean(env.TAVILY_API_KEY),
    maxIterations: env.AGENT_MAX_ITERATIONS,
  });

export const executions = (req, res) => res.json(getExecutionSummary());
