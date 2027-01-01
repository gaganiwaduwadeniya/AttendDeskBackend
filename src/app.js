import { randomUUID } from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { verifyOriginOnStateChange } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { logger } from './utils/logger.js';
import authRoutes from './routes/auth.routes.js';
import employeeRoutes from './routes/employee.routes.js';
import attendanceRoutes from './routes/attendance.routes.js';
import reportRoutes from './routes/report.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';

const app = express();

app.set('trust proxy', env.trustProxyHops);
app.use(helmet());
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  const requestId = randomUUID();
  res.set('X-Request-Id', requestId);
  const start = Date.now();
  res.on('finish', () => {
    logger.info('HTTP', 'Request completed', {
      requestId, method: req.method, route: req.route?.path || 'unmatched',
      status: res.statusCode, durationMs: Date.now() - start,
    });
  });
  next();
});
app.use('/api', verifyOriginOnStateChange);
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      timezone: env.appTimezone,
      timestamp: new Date().toISOString(),
    },
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/reports', reportRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
