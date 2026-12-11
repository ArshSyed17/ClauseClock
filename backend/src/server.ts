import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/db';
import { getServerEnv } from './config/env';

async function start(): Promise<void> {
  const env = getServerEnv();
  await connectDatabase(env.MONGODB_URI);
  console.log('Connected to MongoDB');

  const app = createApp();
  const server = app.listen(env.PORT, '0.0.0.0', () => {
    console.log(`ClauseClock API listening on port ${env.PORT} (${env.NODE_ENV})`);
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}, shutting down gracefully...`);

    const forceTimer = setTimeout(() => {
      console.error('Forced shutdown after timeout.');
      process.exit(1);
    }, 10000);
    forceTimer.unref();

    server.close(async () => {
      await disconnectDatabase();
      clearTimeout(forceTimer);
      process.exit(0);
    });
    server.closeIdleConnections?.();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`Failed to start server: ${message}`);
  process.exit(1);
});
