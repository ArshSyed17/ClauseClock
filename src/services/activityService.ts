import type { Activity, ActivityType, RecordSource } from '../types';
import { buildSeedActivity } from '../data/seed';
import { apiRequest, isApiMode } from './apiClient';
import { latency, newId, readStore, writeStore } from './storage';

const KEY = 'activity';

function load(): Activity[] {
  return readStore<Activity[]>(KEY, buildSeedActivity);
}

export async function getActivities(): Promise<Activity[]> {
  if (isApiMode()) {
    const items = await apiRequest<Activity[]>('/api/activity');
    return [...items].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }
  const items = load().sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  return latency(items, 300);
}

/** Internal helper used by the local demo services to record an audit entry. */
export function logActivity(entry: {
  type: ActivityType;
  description: string;
  source: RecordSource;
  actor?: string;
  entityId?: string;
}): void {
  const items = load();
  const activity: Activity = {
    id: newId('a'),
    type: entry.type,
    description: entry.description,
    source: entry.source,
    actor: entry.actor ?? (entry.source === 'Claude via MCP' ? 'Claude' : 'Alex Morgan'),
    timestamp: new Date().toISOString(),
    entityId: entry.entityId,
  };
  writeStore(KEY, [activity, ...items].slice(0, 500));
}
