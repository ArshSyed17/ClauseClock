import { Schema, model, type Document } from 'mongoose';
import type { SettingsDTO } from '../types/domain';

export const DEFAULT_SETTINGS: SettingsDTO = {
  workspaceName: 'Acme Technologies',
  industry: 'Software & Services',
  timezone: 'America/New_York',
  fiscalYearStart: 'January',
  profileName: 'Alex Morgan',
  profileEmail: 'alex.morgan@acmetech.com',
  profileRole: 'Administrator',
  profileTitle: 'Head of Operations',
  notifications: {
    emailDigest: true,
    dueSoon: true,
    overdue: true,
    renewals: true,
    mcpActivity: false,
    reminderLeadDays: 7,
  },
};

export interface SettingsDoc extends Document, SettingsDTO {}

const settingsSchema = new Schema<SettingsDoc>(
  {
    workspaceName: { type: String, required: true, trim: true, default: DEFAULT_SETTINGS.workspaceName },
    industry: { type: String, default: DEFAULT_SETTINGS.industry, trim: true },
    timezone: { type: String, required: true, default: DEFAULT_SETTINGS.timezone },
    fiscalYearStart: { type: String, required: true, default: DEFAULT_SETTINGS.fiscalYearStart },
    profileName: { type: String, required: true, trim: true, default: DEFAULT_SETTINGS.profileName },
    profileEmail: { type: String, required: true, trim: true, default: DEFAULT_SETTINGS.profileEmail },
    profileRole: { type: String, required: true, default: DEFAULT_SETTINGS.profileRole },
    profileTitle: { type: String, default: DEFAULT_SETTINGS.profileTitle, trim: true },
    notifications: {
      emailDigest: { type: Boolean, default: DEFAULT_SETTINGS.notifications.emailDigest },
      dueSoon: { type: Boolean, default: DEFAULT_SETTINGS.notifications.dueSoon },
      overdue: { type: Boolean, default: DEFAULT_SETTINGS.notifications.overdue },
      renewals: { type: Boolean, default: DEFAULT_SETTINGS.notifications.renewals },
      mcpActivity: { type: Boolean, default: DEFAULT_SETTINGS.notifications.mcpActivity },
      reminderLeadDays: {
        type: Number,
        default: DEFAULT_SETTINGS.notifications.reminderLeadDays,
        min: 1,
        max: 365,
      },
    },
  },
  {
    versionKey: false,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret._id;
        return ret;
      },
    },
  },
);

export const SettingsModel = model<SettingsDoc>('Settings', settingsSchema);
