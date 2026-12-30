// Every environment variable is read and validated here, in one place.
// Nothing else in the backend touches process.env.
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

// Resolve backend/.env relative to this file, so the start folder does not matter.
dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });

const int = (fallback, min, max) => z.coerce.number().int().min(min).max(max).default(fallback);

const schema = z.object({
  GROQ_API_KEY: z.string().trim().default(''),
  GROQ_MODEL: z.string().trim().min(1).default('openai/gpt-oss-120b'),
  GROQ_ALLOW_UNLISTED_MODEL: z.enum(['true', 'false']).default('false'),
  TAVILY_API_KEY: z.string().trim().default(''),
  PORT: int(4000, 1, 65535),
  HOST: z.string().default('127.0.0.1'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  AGENT_MAX_ITERATIONS: int(6, 1, 15),
  AGENT_MAX_TOOL_CALLS: int(12, 1, 50),
  AGENT_TIMEOUT_MS: int(120000, 5000, 600000),
  MEMORY_MAX_MESSAGES: int(30, 0, 200),
  MEMORY_MAX_CHARS: int(16000, 0, 200000),
  MEMORY_MAX_CONVERSATIONS: int(100, 1, 10000),
  API_TIMEOUT_MS: int(15000, 1000, 120000),
  GROQ_TIMEOUT_MS: int(60000, 1000, 300000),
  RATE_LIMIT_PER_MINUTE: int(60, 1, 10000),
  AGENT_RATE_LIMIT_PER_MINUTE: int(10, 1, 10000),
});

// Treat "KEY=" (empty) the same as "not set", so defaults apply.
const raw = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== ''));

export const env = schema.parse(raw);
