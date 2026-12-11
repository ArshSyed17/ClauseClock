import type { Settings } from '../types';
import { DEFAULT_SETTINGS } from '../data/seed';
import { apiRequest, isApiMode } from './apiClient';
import { clearStore, latency, readStore, writeStore } from './storage';

const KEY = 'settings';

export async function getSettings(): Promise<Settings> {
  if (isApiMode()) {
    return apiRequest<Settings>('/api/settings');
  }
  return latency(readStore<Settings>(KEY, () => DEFAULT_SETTINGS), 200);
}

export async function updateSettings(data: Partial<Settings>): Promise<Settings> {
  if (isApiMode()) {
    return apiRequest<Settings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }
  const current = readStore<Settings>(KEY, () => DEFAULT_SETTINGS);
  const next = { ...current, ...data, notifications: { ...current.notifications, ...data.notifications } };
  writeStore(KEY, next);
  return latency(next, 250);
}

/** Clears local demonstration data so the seeded sample data is regenerated on next load. */
export async function resetDemoData(): Promise<void> {
  if (isApiMode()) {
    throw new Error('Reset demo data is only available in local demonstration mode.');
  }
  clearStore();
  await latency(undefined, 300);
}
