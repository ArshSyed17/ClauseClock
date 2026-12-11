import type { Obligation, ObligationInput, ObligationStatus } from '../types';
import { buildSeedObligations } from '../data/seed';
import { todayISO } from '../lib/dates';
import { ApiError, apiRequest, isApiMode } from './apiClient';
import { latency, newId, readStore, writeStore } from './storage';
import { logActivity } from './activityService';

/**
 * Obligation service.
 * Uses the REST API when VITE_API_BASE_URL is configured; otherwise falls back to
 * the localStorage demonstration layer.
 */

const KEY = 'obligations';

function load(): Obligation[] {
  return readStore<Obligation[]>(KEY, buildSeedObligations);
}

function save(items: Obligation[]): void {
  writeStore(KEY, items);
}

/** Overdue is derived from the due date so it can never go stale. */
export function effectiveStatus(o: Pick<Obligation, 'status' | 'dueDate'>, today = todayISO()): ObligationStatus {
  if (o.status === 'Completed') return 'Completed';
  if (o.dueDate < today) return 'Overdue';
  return o.status === 'Overdue' ? 'Pending' : o.status;
}

function normalise(o: Obligation): Obligation {
  return { ...o, status: effectiveStatus(o) };
}

export async function getObligations(): Promise<Obligation[]> {
  if (isApiMode()) {
    const items = await apiRequest<Obligation[]>('/api/obligations');
    return items.map(normalise);
  }
  return latency(load().map(normalise));
}

export async function getObligation(id: string): Promise<Obligation | undefined> {
  if (isApiMode()) {
    try {
      const found = await apiRequest<Obligation>(`/api/obligations/${encodeURIComponent(id)}`);
      return normalise(found);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return undefined;
      throw e;
    }
  }
  const found = load().find((o) => o.id === id);
  return latency(found ? normalise(found) : undefined, 150);
}

export async function createObligation(data: ObligationInput): Promise<Obligation> {
  if (isApiMode()) {
    const created = await apiRequest<Obligation>('/api/obligations', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return normalise(created);
  }

  const now = new Date().toISOString();
  const obligation: Obligation = {
    ...data,
    status: data.status,
    id: newId('o'),
    createdAt: now,
    updatedAt: now,
    completedAt: data.status === 'Completed' ? now : undefined,
  };
  save([obligation, ...load()]);
  logActivity({
    type: 'obligation_created',
    description: `Created obligation "${obligation.title}"`,
    source: obligation.source,
    entityId: obligation.id,
  });
  return latency(normalise(obligation));
}

export async function updateObligation(id: string, data: Partial<ObligationInput>): Promise<Obligation> {
  if (isApiMode()) {
    const updated = await apiRequest<Obligation>(`/api/obligations/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    return normalise(updated);
  }

  const items = load();
  const idx = items.findIndex((o) => o.id === id);
  if (idx === -1) throw new Error('Obligation not found');
  const prev = items[idx];
  const next: Obligation = {
    ...prev,
    ...data,
    updatedAt: new Date().toISOString(),
    completedAt:
      (data.status ?? prev.status) === 'Completed' ? prev.completedAt ?? new Date().toISOString() : undefined,
  };
  items[idx] = next;
  save(items);

  if (data.dueDate && data.dueDate !== prev.dueDate) {
    logActivity({
      type: 'due_date_changed',
      description: `Changed due date of "${next.title}" from ${prev.dueDate} to ${next.dueDate}`,
      source: 'Manual',
      entityId: id,
    });
  } else {
    logActivity({
      type: 'obligation_updated',
      description: `Updated obligation "${next.title}"`,
      source: 'Manual',
      entityId: id,
    });
  }
  return latency(normalise(next));
}

export async function deleteObligation(id: string): Promise<void> {
  if (isApiMode()) {
    await apiRequest<void>(`/api/obligations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return;
  }

  const items = load();
  const target = items.find((o) => o.id === id);
  if (!target) throw new Error('Obligation not found');
  save(items.filter((o) => o.id !== id));
  logActivity({
    type: 'obligation_deleted',
    description: `Deleted obligation "${target.title}"`,
    source: 'Manual',
    entityId: id,
  });
  await latency(undefined, 250);
}

export async function completeObligation(id: string): Promise<Obligation> {
  if (isApiMode()) {
    const completed = await apiRequest<Obligation>(`/api/obligations/${encodeURIComponent(id)}/complete`, {
      method: 'PATCH',
    });
    return normalise(completed);
  }

  const items = load();
  const idx = items.findIndex((o) => o.id === id);
  if (idx === -1) throw new Error('Obligation not found');
  const now = new Date().toISOString();
  const next: Obligation = { ...items[idx], status: 'Completed', completedAt: now, updatedAt: now };
  items[idx] = next;
  save(items);
  logActivity({
    type: 'obligation_completed',
    description: `Marked "${next.title}" as completed`,
    source: 'Manual',
    entityId: id,
  });
  return latency(next, 250);
}
