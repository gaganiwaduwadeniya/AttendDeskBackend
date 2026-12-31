import app from './app.js';
import { env } from './config/env.js';
import { connectDatabase } from './config/db.js';
import { logger } from './utils/logger.js';

async function startServer() {
  try {
    logger.info('SERVER', 'Starting server...', {
      port: env.port,
      nodeEnv: env.nodeEnv,
      timezone: env.appTimezone,
      brevoConfigured: Boolean(env.brevoApiKey && env.emailFrom),
      brevoKeyPrefix: env.brevoApiKey ? env.brevoApiKey.slice(0, 8) : '(empty)',
      brevoKeyLength: env.brevoApiKey ? env.brevoApiKey.length : 0,
      emailFrom: env.emailFrom || '(empty)',
    });
    logger.info('DB', 'Connecting to MongoDB...');
    await connectDatabase(env.mongodbUri);
    logger.info('DB', 'MongoDB connected successfully');
    app.listen(env.port, () => {
      logger.info('SERVER', `Server running on http://localhost:${env.port} (${env.nodeEnv}, ${env.appTimezone})`);
    });
  } catch (error) {
    logger.error('SERVER', 'Failed to start server', error.message);
    process.exit(1);
  }
}

startServer();
