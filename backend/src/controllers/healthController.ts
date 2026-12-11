import type { Request, Response } from 'express';
import { getDatabaseState } from '../config/db';

export function getHealth(_req: Request, res: Response): void {
  res.status(200).json({
    status: 'ok',
    service: 'clauseclock-backend',
    database: getDatabaseState(),
    timestamp: new Date().toISOString(),
  });
}
