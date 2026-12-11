import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { AppError } from './validate';

export function requireDatabase(_req: Request, _res: Response, next: NextFunction): void {
  if (mongoose.connection.readyState !== 1) {
    next(new AppError(503, 'Database connection is unavailable. Please verify MongoDB connectivity.'));
    return;
  }
  next();
}
