import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

function timingSafeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createStaticBearerAuthMiddleware(expectedToken: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.header('authorization') ?? '';
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (!match || !timingSafeEquals(match[1].trim(), expectedToken)) {
      res
        .status(401)
        .setHeader('WWW-Authenticate', 'Bearer realm="ClauseClock MCP"')
        .json({
          error: 'unauthorized',
          error_description: 'Valid Bearer token is required',
        });
      return;
    }
    next();
  };
}
