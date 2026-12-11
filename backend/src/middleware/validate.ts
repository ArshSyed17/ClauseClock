import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { isValidObjectId } from '../validators/common';

export class AppError extends Error {
  readonly statusCode: number;
  readonly errors?: string[];

  constructor(statusCode: number, message: string, errors?: string[]) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.errors = errors;
  }
}

export function validateBody<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const messages = parsed.error.issues.map((issue) => {
        const field = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
        return `${field}${issue.message}`;
      });
      next(new AppError(400, messages[0] ?? 'Validation failed', messages));
      return;
    }
    req.body = parsed.data;
    next();
  };
}

export function validateObjectIdParam(paramName = 'id') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const value = req.params[paramName];
    if (!value || !isValidObjectId(value)) {
      next(new AppError(400, `Invalid ${paramName} parameter`));
      return;
    }
    next();
  };
}
