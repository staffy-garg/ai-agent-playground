import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { createRouter } from './routes/index.js';
import { AppError } from './utils/errors.js';
import { logger } from './utils/logger.js';
import { redact } from './utils/redact.js';

export function createApp() {
  const app = express();
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN }));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api', createRouter());

  app.use((req, res) => res.status(404).json({ error: { code: 'not_found', message: 'Not found' } }));

  // Central error handler: never leaks stack traces or unexpected messages.
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const known = error instanceof AppError;
    // body-parser errors (bad JSON, too large) carry a 4xx status.
    const status = known ? error.status : error.status >= 400 && error.status < 500 ? error.status : 500;
    if (status >= 500) logger.error('Request failed', { path: req.path, error: error.message });

    res.status(status).json(
      redact({
        error: {
          code: known ? error.code : status === 500 ? 'internal_error' : 'bad_request',
          message: known ? error.message : status === 500 ? 'Something went wrong' : 'Invalid request body',
        },
        ...(error.conversationId && { conversationId: error.conversationId }),
        ...(error.trace && { trace: error.trace, toolCalls: error.toolCalls }),
      }),
    );
  });

  return app;
}
