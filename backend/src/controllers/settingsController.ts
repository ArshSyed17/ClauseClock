import type { NextFunction, Request, Response } from 'express';
import { DEFAULT_SETTINGS, SettingsModel } from '../models/Settings';
import type { UpdateSettingsInput } from '../validators/settingsSchema';

async function getOrCreateSettings() {
  const existing = await SettingsModel.findOne();
  if (existing) return existing;
  return SettingsModel.create(DEFAULT_SETTINGS);
}

export async function getSettings(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const doc = await getOrCreateSettings();
    res.status(200).json(doc.toJSON());
  } catch (err) {
    next(err);
  }
}

export async function updateSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = req.body as UpdateSettingsInput;
    const doc = await getOrCreateSettings();

    const { notifications, ...topLevel } = body;
    doc.set(topLevel);
    if (notifications) {
      const currentNotifications = doc.toObject().notifications;
      doc.set('notifications', {
        ...currentNotifications,
        ...notifications,
      });
    }

    const updated = await doc.save();
    res.status(200).json(updated.toJSON());
  } catch (err) {
    next(err);
  }
}
