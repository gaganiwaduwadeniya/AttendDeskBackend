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
    });
    logger.info('DB', 'Connecting to MongoDB...');
    await connectDatabase(env.mongodbUri);
    logger.info('DB', 'MongoDB connected successfully');
    app.listen(env.port, () => {
      logger.info('SERVER', `Server running on http://localhost:${env.port} (${env.nodeEnv}, ${env.appTimezone})`);
    });
  } catch (error) {
    logger.error('SERVER', 'Startup failed. Check the database connection, replica set and indexes.', error.name);
    process.exit(1);
  }
}

startServer();
