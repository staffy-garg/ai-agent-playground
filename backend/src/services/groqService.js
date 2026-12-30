// The only file that talks to Groq.
import Groq from 'groq-sdk';
import { env } from '../config/env.js';
import { getModelCapabilities } from '../config/models.js';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export function createGroqService({ client, model, capabilities, temperature = 0.2 }) {
  // Builds the request separately so the Execution Inspector can show exactly
  // what is sent (the API key lives in an HTTP header, not in this object).
  function buildRequest(messages, tools) {
    return {
      model,
      messages,
      tools,
      tool_choice: 'auto', // the model decides: answer directly, or call tools
      temperature,
      // Only send this to models that support it.
      ...(capabilities.parallelToolCalls && { parallel_tool_calls: true }),
    };
  }

  // gpt-oss and others occasionally emit a malformed tool call. Groq answers
  // with HTTP 400 "tool_use_failed"; asking again usually works.
  async function complete(request, { maxAttempts = 3, signal } = {}) {
    if (!client) {
      throw new AppError('The agent is not configured: set GROQ_API_KEY in backend/.env', {
        status: 503, code: 'llm_not_configured',
      });
    }
    for (let attempt = 1; ; attempt++) {
      try {
        const completion = await client.chat.completions.create(request, { signal });
        if (!completion.choices?.[0]?.message) {
          throw new AppError('Groq returned an empty response', { status: 502, code: 'llm_error' });
        }
        return completion;
      } catch (error) {
        if (error instanceof AppError) throw error;
        if (signal?.aborted) {
          throw new AppError('The agent ran out of time', { status: 504, code: 'agent_timeout' });
        }
        if (isToolUseFailure(error) && attempt < maxAttempts) {
          logger.warn('Groq tool_use_failed, retrying', { attempt });
          continue;
        }
        throw toAppError(error);
      }
    }
  }

  return { model, capabilities, buildRequest, complete };
}

const errorCode = (error) => error?.error?.error?.code ?? error?.error?.code;
const isToolUseFailure = (error) => error?.status === 400 && errorCode(error) === 'tool_use_failed';

// Turns SDK errors into safe messages. The SDK already retries 429 and 5xx
// responses with backoff before we get here.
export function toAppError(error) {
  const status = error?.status;
  logger.error('Groq request failed', { status, code: errorCode(error), error: error?.message });
  const make = (message, httpStatus, code, details) =>
    new AppError(message, { status: httpStatus, code, details });

  if (status === 429) {
    const retryAfter = error.headers?.get?.('retry-after') ?? error.headers?.['retry-after'];
    return make(
      `Groq rate limit reached.${retryAfter ? ` Try again in ${retryAfter} seconds.` : ' Try again shortly.'}`,
      429, 'llm_rate_limit',
    );
  }
  if (status === 401 || status === 403) return make('Groq rejected the API key', 502, 'llm_auth');
  if (status === 404) return make('Groq could not find the model. Check GROQ_MODEL.', 502, 'llm_model');
  if (status === 413) return make('The request is too large for this model or plan', 413, 'llm_too_large');
  if (isToolUseFailure(error)) return make('The model could not produce a valid tool call. Try rephrasing.', 502, 'llm_tool_use_failed');
  if (error?.name === 'APIConnectionTimeoutError') return make('Groq request timed out', 504, 'llm_timeout');
  if (status === undefined) return make('Could not reach Groq', 502, 'llm_unreachable');
  return make(`Groq request failed (HTTP ${status})`, 502, 'llm_error');
}

const client = env.GROQ_API_KEY
  ? new Groq({ apiKey: env.GROQ_API_KEY, timeout: env.GROQ_TIMEOUT_MS, maxRetries: 2 })
  : null;

export const groqService = createGroqService({
  client,
  model: env.GROQ_MODEL,
  // Throws at startup if the configured model is not known to support tools.
  capabilities: getModelCapabilities(env.GROQ_MODEL, {
    allowUnlisted: env.GROQ_ALLOW_UNLISTED_MODEL === 'true',
  }),
});

// Best-effort startup check that the model is actually available to this key.
export async function verifyModelAvailable() {
  if (!client) return;
  try {
    const { data } = await client.models.list();
    if (!data.some((item) => item.id === env.GROQ_MODEL)) {
      logger.warn('GROQ_MODEL is not in the list of models available to this API key', { model: env.GROQ_MODEL });
    }
  } catch (error) {
    logger.warn('Could not verify the model with Groq', { status: error.status });
  }
}
