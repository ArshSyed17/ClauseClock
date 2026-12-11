import type { NextFunction, Request, Response } from 'express';
import { ActivityModel } from '../models/Activity';

export async function listActivities(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const docs = await ActivityModel.find().sort({ timestamp: -1 }).limit(500);
    res.status(200).json(docs.map((d) => d.toJSON()));
  } catch (err) {
    next(err);
  }
}
