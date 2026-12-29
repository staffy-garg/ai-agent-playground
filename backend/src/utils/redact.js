// Last line of defence: removes configured secret values (and anything that looks
// like a Groq/Tavily key) from data before it is logged or sent to the browser.
import { env } from '../config/env.js';

const KEY_PATTERN = /\b(gsk_|tvly-)[A-Za-z0-9_-]{8,}/g;

function redactString(text) {
  let result = text;
  for (const secret of [env.GROQ_API_KEY, env.TAVILY_API_KEY]) {
    if (secret.length >= 8) result = result.split(secret).join('[REDACTED]');
  }
  return result.replace(KEY_PATTERN, '[REDACTED]');
}

export function redact(value) {
  if (typeof value === 'string') return redactString(value);
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redact(v)]));
  }
  return value;
}
