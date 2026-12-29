import { createApp } from './app.js';
import { env } from './config/env.js';
import { verifyModelAvailable } from './services/groqService.js';
import { logger } from './utils/logger.js';

createApp().listen(env.PORT, env.HOST, (error) => {
  if (error) {
    logger.error('Server failed to start', { error: error.message });
    process.exit(1);
  }
  logger.info(`Backend listening on http://${env.HOST}:${env.PORT}`, { model: env.GROQ_MODEL });
  if (!env.GROQ_API_KEY) logger.warn('GROQ_API_KEY is not set: agent chat is disabled');
  if (!env.TAVILY_API_KEY) logger.warn('TAVILY_API_KEY is not set: search tools are disabled');
  verifyModelAvailable();
});
