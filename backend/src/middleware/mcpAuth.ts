import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { AppError } from './validate';

declare global {
  namespace Express {
    interface Request {
      isTrustedMcp?: boolean;
    }
  }
}

export function authenticateMcpHeader(req: Request, _res: Response, next: NextFunction): void {
  const provided = req.header('x-mcp-secret');
  if (provided === undefined) {
    req.isTrustedMcp = false;
    next();
    return;
  }

  const expected = process.env.MCP_INTERNAL_SECRET?.trim();
  if (!expected) {
    next(new AppError(503, 'MCP internal authentication is not configured on the backend'));
    return;
  }

  const providedBuf = Buffer.from(provided, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    next(new AppError(403, 'Invalid MCP authentication secret'));
    return;
  }

  req.isTrustedMcp = true;
  next();
}
