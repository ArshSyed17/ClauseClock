import cors from 'cors';
import express, { type Express } from 'express';
import { getAppEnv } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import { authenticateMcpHeader } from './middleware/mcpAuth';
import { notFoundHandler } from './middleware/notFound';
import { createRateLimiter, securityHeaders } from './middleware/security';
import activityRoutes from './routes/activityRoutes';
import contractRoutes from './routes/contractRoutes';
import healthRoutes from './routes/healthRoutes';
import obligationRoutes from './routes/obligationRoutes';
import settingsRoutes from './routes/settingsRoutes';

export function createApp(): Express {
  const env = getAppEnv();
  const allowedOrigins = env.FRONTEND_URL.split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(securityHeaders);

  app.use(
    cors({
      origin(origin, callback) {
        const normalized = origin?.replace(/\/+$/, '');
        if (!normalized || allowedOrigins.includes(normalized)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Accept', 'Authorization'],
    }),
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(authenticateMcpHeader);

  app.use('/health', healthRoutes);
  app.use('/api', createRateLimiter(300, 15 * 60 * 1000));
  app.use('/api/obligations', obligationRoutes);
  app.use('/api/contracts', contractRoutes);
  app.use('/api/activity', activityRoutes);
  app.use('/api/settings', settingsRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
