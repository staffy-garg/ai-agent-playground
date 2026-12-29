// A small wrapper around native fetch that adds a timeout and turns failures
// into AppErrors with safe messages.
import { env } from '../config/env.js';
import { AppError } from './errors.js';

export async function fetchJson(url, { service, fetchImpl = fetch, ...options } = {}) {
  let response;
  let body;
  try {
    response = await fetchImpl(url, { ...options, signal: AbortSignal.timeout(env.API_TIMEOUT_MS) });
    body = await response.json().catch((error) => {
      if (error.name === 'TimeoutError') throw error;
      return null;
    });
  } catch (error) {
    const timedOut = error.name === 'TimeoutError';
    throw new AppError(`${service} ${timedOut ? 'request timed out' : 'could not be reached'}`, {
      status: timedOut ? 504 : 502,
      code: timedOut ? 'upstream_timeout' : 'upstream_unreachable',
    });
  }

  if (!response.ok) {
    const reason =
      response.status === 429
        ? 'rate limit reached'
        : response.status === 401 || response.status === 403
          ? 'rejected the API key'
          : `returned HTTP ${response.status}`;
    throw new AppError(`${service} ${reason}`, {
      status: response.status === 429 ? 429 : 502,
      code: response.status === 429 ? 'upstream_rate_limit' : 'upstream_error',
    });
  }
  if (body === null) {
    throw new AppError(`${service} returned an unreadable response`, { status: 502, code: 'upstream_error' });
  }
  return body;
}
