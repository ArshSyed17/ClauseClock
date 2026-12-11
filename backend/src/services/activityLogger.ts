import { ActivityModel } from '../models/Activity';
import { DEFAULT_SETTINGS, SettingsModel } from '../models/Settings';
import type { ActivityType, RecordSource } from '../types/domain';

async function resolveActor(source: RecordSource): Promise<string> {
  if (source === 'Claude via MCP') return 'Claude';
  const settings = await SettingsModel.findOne().select('profileName').lean();
  return settings?.profileName?.trim() || DEFAULT_SETTINGS.profileName;
}

export async function recordActivity(entry: {
  type: ActivityType;
  description: string;
  source?: RecordSource;
  actor?: string;
  entityId?: string;
}): Promise<void> {
  const source: RecordSource = entry.source ?? 'Manual';
  const actor = entry.actor ?? (await resolveActor(source));

  await ActivityModel.create({
    type: entry.type,
    description: entry.description,
    source,
    actor,
    timestamp: new Date().toISOString(),
    entityId: entry.entityId,
  });
}
