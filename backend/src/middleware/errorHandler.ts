import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { AppError } from './validate';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      message: err.message,
      ...(err.errors ? { errors: err.errors } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    const errors = err.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    res.status(400).json({
      message: errors[0] ?? 'Validation failed',
      errors,
    });
    return;
  }

  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ message: 'Invalid JSON request body' });
    return;
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const errors = Object.values(err.errors).map((e) => e.message);
    res.status(400).json({
      message: errors[0] ?? 'Database validation failed',
      errors,
    });
    return;
  }

  if (err instanceof mongoose.Error.CastError) {
    res.status(400).json({ message: 'Invalid identifier format' });
    return;
  }

  if (
    err instanceof Error &&
    (err.name === 'MongoNetworkError' || err.name === 'MongoServerSelectionError')
  ) {
    res.status(503).json({ message: 'Database connection is unavailable. Please try again shortly.' });
    return;
  }

  if (
    err &&
    typeof err === 'object' &&
    'code' in err &&
    (err as { code?: number }).code === 11000
  ) {
    res.status(409).json({ message: 'A record with those unique details already exists' });
    return;
  }

  if (process.env.NODE_ENV !== 'production') {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[Error]', message);
  }

  res.status(500).json({ message: 'Internal server error' });
}
