import { requireBearerAuth } from '@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js';
import {
  getOAuthProtectedResourceMetadataUrl,
  mcpAuthRouter,
} from '@modelcontextprotocol/sdk/server/auth/router.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import cors from 'cors';
import express, {
  type Express,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import { ClauseClockOAuthProvider } from './auth/mcpOAuthProvider.js';
import { getMcpAppEnv } from './config/env.js';
import { createStaticBearerAuthMiddleware } from './middleware/clientAuth.js';
import { ClauseClockBackendClient } from './services/backendClient.js';
import { createClauseClockMcpServer } from './tools/registerTools.js';

function createPasscodeRateLimiter(maxAttempts = 10, windowMs = 15 * 60 * 1000): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = req.ip || 'unknown';
    const current = hits.get(key);
    if (!current || current.resetAt <= now) {
      if (hits.size > 1000) hits.clear();
      hits.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (current.count >= maxAttempts) {
      res.status(429).type('text/plain').send('Too many authorization attempts. Please wait and try again.');
      return;
    }
    current.count += 1;
    next();
  };
}

export interface McpAuthConfig {
  oauth?: {
    publicUrl: string;
    passcode: string;
    signingSecret: string;
  };
  clientToken?: string;
}

export interface CreateMcpExpressOptions {
  backendClient?: ClauseClockBackendClient;
  authConfig?: McpAuthConfig;
  allowedOrigins?: string[];
}

export function createMcpApp(options: CreateMcpExpressOptions = {}): Express {
  const env = getMcpAppEnv();
  const backend =
    options.backendClient ??
    new ClauseClockBackendClient({
      backendUrl: env.BACKEND_URL,
      mcpSecret: env.MCP_INTERNAL_SECRET ?? '',
      timeoutMs: env.REQUEST_TIMEOUT_MS,
    });

  const oauthConfig =
    options.authConfig?.oauth ??
    (env.MCP_PUBLIC_URL && env.MCP_OAUTH_PASSCODE && env.MCP_OAUTH_SIGNING_SECRET
      ? {
          publicUrl: env.MCP_PUBLIC_URL,
          passcode: env.MCP_OAUTH_PASSCODE,
          signingSecret: env.MCP_OAUTH_SIGNING_SECRET,
        }
      : undefined);

  const clientToken = options.authConfig?.clientToken ?? env.MCP_CLIENT_TOKEN;
  const authMode: 'oauth2.1' | 'bearer' | 'none' = oauthConfig
    ? 'oauth2.1'
    : clientToken
      ? 'bearer'
      : 'none';

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  const allowedOrigins = (
    options.allowedOrigins ??
    (env.ALLOWED_ORIGINS ?? '').split(',')
  )
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = origin.replace(/\/+$/, '');
        if (allowedOrigins.length === 0) {
          callback(null, env.NODE_ENV !== 'production');
          return;
        }
        callback(null, allowedOrigins.includes(normalized));
      },
      methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
      allowedHeaders: [
        'Content-Type',
        'Accept',
        'Authorization',
        'mcp-session-id',
        'Last-Event-ID',
      ],
      exposedHeaders: ['mcp-session-id'],
    }),
  );

  app.use(express.json({ limit: '1mb' }));

  let mcpAuthMiddleware: RequestHandler = (_req, _res, next) => next();

  if (oauthConfig) {
    const issuerUrl = new URL(oauthConfig.publicUrl);
    const resourceServerUrl = new URL('/mcp', issuerUrl);
    const provider = new ClauseClockOAuthProvider({
      passcode: oauthConfig.passcode,
      signingSecret: oauthConfig.signingSecret,
      staticClientToken: clientToken,
      resourceServerUrl,
    });

    app.use(
      mcpAuthRouter({
        provider,
        issuerUrl,
        resourceServerUrl,
        resourceName: 'ClauseClock MCP Server',
        scopesSupported: ['mcp:tools'],
      }),
    );
    app.post(
      '/oauth/approve',
      createPasscodeRateLimiter(),
      express.urlencoded({ extended: false }),
      provider.handleApprovalPost,
    );

    mcpAuthMiddleware = requireBearerAuth({
      verifier: provider,
      requiredScopes: ['mcp:tools'],
      resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(resourceServerUrl),
      expectedResource: resourceServerUrl,
    });
  } else if (clientToken) {
    mcpAuthMiddleware = createStaticBearerAuthMiddleware(clientToken);
  }

  app.get('/health', async (_req: Request, res: Response) => {
    const backendHealth = await backend.checkHealth();
    res.status(200).json({
      status: 'ok',
      service: 'clauseclock-mcp-server',
      transport: 'streamable-http',
      endpoint: '/mcp',
      authMode,
      backend: backendHealth.reachable ? 'reachable' : 'unreachable',
      backendDatabase: backendHealth.database ?? 'unknown',
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/mcp', mcpAuthMiddleware, async (req: Request, res: Response) => {
    const server = createClauseClockMcpServer(backend);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    res.on('close', () => {
      void transport.close();
      void server.close();
    });

    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      if (process.env.NODE_ENV !== 'production') {
        const msg = err instanceof Error ? err.message : String(err);
        console.error('[MCP Error]', msg);
      }
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: 'Internal server error',
          },
          id: null,
        });
      }
    }
  });

  const methodNotAllowed = (_req: Request, res: Response) => {
    res.status(405).json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method not allowed. Use POST /mcp for Streamable HTTP requests.',
      },
      id: null,
    });
  };

  app.get('/mcp', mcpAuthMiddleware, methodNotAllowed);
  app.delete('/mcp', mcpAuthMiddleware, methodNotAllowed);

  app.use((req: Request, res: Response) => {
    res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({
        jsonrpc: '2.0',
        error: { code: -32700, message: 'Invalid JSON payload' },
        id: null,
      });
      return;
    }
    res.status(500).json({ message: 'Internal server error' });
  });

  return app;
}
