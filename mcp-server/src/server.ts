import { createMcpApp } from './app.js';
import { getMcpServerEnv } from './config/env.js';
import { ClauseClockBackendClient } from './services/backendClient.js';

function start(): void {
  const env = getMcpServerEnv();
  const backendClient = new ClauseClockBackendClient({
    backendUrl: env.BACKEND_URL,
    mcpSecret: env.MCP_INTERNAL_SECRET,
    timeoutMs: env.REQUEST_TIMEOUT_MS,
  });

  const app = createMcpApp({ backendClient });
  const server = app.listen(env.PORT, '0.0.0.0', () => {
    console.log(`ClauseClock MCP server listening on port ${env.PORT} (${env.NODE_ENV})`);
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}, shutting down MCP server...`);

    const forceTimer = setTimeout(() => {
      console.error('Forced MCP server shutdown after timeout.');
      process.exit(1);
    }, 10000);
    forceTimer.unref();

    server.close(() => {
      clearTimeout(forceTimer);
      process.exit(0);
    });
    server.closeIdleConnections?.();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

try {
  start();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`Failed to start MCP server: ${message}`);
  process.exit(1);
}
