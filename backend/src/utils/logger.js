import { redact } from './redact.js';

function write(level, message, meta) {
  if (process.env.NODE_ENV === 'test') return;
  const line = { time: new Date().toISOString(), level, message, ...redact(meta ?? {}) };
  console[level === 'error' ? 'error' : 'log'](JSON.stringify(line));
}

export const logger = {
  info: (message, meta) => write('info', message, meta),
  warn: (message, meta) => write('warn', message, meta),
  error: (message, meta) => write('error', message, meta),
};
