import { buildSeedContracts, buildSeedObligations } from '../data/seed';
import { daysBetween, todayISO } from '../lib/dates';
import type { Contract, ContractInput, ContractStatus, Obligation } from '../types';
import { ApiError, apiRequest, isApiMode } from './apiClient';
import { latency, newId, readStore, writeStore } from './storage';
import { logActivity } from './activityService';

/**
 * Contract service.
 * Uses the REST API when VITE_API_BASE_URL is configured; otherwise falls back to
 * the localStorage demonstration layer.
 */

const KEY = 'contracts';

export function effectiveContractStatus(
  c: Pick<Contract, 'status' | 'endDate' | 'renewalDate'>,
  today = todayISO(),
): ContractStatus {
  if (c.status === 'Draft') return 'Draft';
  if (c.endDate < today) return 'Expired';
  const daysToEnd = daysBetween(today, c.endDate);
  const daysToRenewal = daysBetween(today, c.renewalDate);
  if ((daysToEnd >= 0 && daysToEnd <= 45) || (daysToRenewal >= 0 && daysToRenewal <= 45)) {
    return 'Expiring Soon';
  }
  return 'Active';
}

function normalise(c: Contract): Contract {
  return { ...c, status: effectiveContractStatus(c) };
}

function load(): Contract[] {
  return readStore<Contract[]>(KEY, buildSeedContracts);
}

function save(items: Contract[]): void {
  writeStore(KEY, items);
}

export async function getContracts(): Promise<Contract[]> {
  if (isApiMode()) {
    const items = await apiRequest<Contract[]>('/api/contracts');
    return items.map(normalise);
  }
  return latency(load().map(normalise));
}

export async function getContract(id: string): Promise<Contract | undefined> {
  if (isApiMode()) {
    try {
      const found = await apiRequest<Contract>(`/api/contracts/${encodeURIComponent(id)}`);
      return normalise(found);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return undefined;
      throw e;
    }
  }
  const found = load().find((c) => c.id === id);
  return latency(found ? normalise(found) : undefined, 150);
}

export async function createContract(data: ContractInput): Promise<Contract> {
  if (isApiMode()) {
    const created = await apiRequest<Contract>('/api/contracts', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return normalise(created);
  }

  const now = new Date().toISOString();
  const contract: Contract = { ...data, id: newId('c'), createdAt: now, updatedAt: now };
  save([contract, ...load()]);
  logActivity({
    type: 'contract_created',
    description: `Added contract "${contract.name}" (${contract.reference})`,
    source: contract.source,
    entityId: contract.id,
  });
  return latency(normalise(contract));
}

export async function updateContract(id: string, data: Partial<ContractInput>): Promise<Contract> {
  if (isApiMode()) {
    const updated = await apiRequest<Contract>(`/api/contracts/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    return normalise(updated);
  }

  const items = load();
  const idx = items.findIndex((c) => c.id === id);
  if (idx === -1) throw new Error('Contract not found');
  const next: Contract = { ...items[idx], ...data, updatedAt: new Date().toISOString() };
  items[idx] = next;
  save(items);
  logActivity({
    type: 'contract_updated',
    description: `Updated contract "${next.name}"`,
    source: 'Manual',
    entityId: id,
  });
  return latency(normalise(next));
}

export async function deleteContract(id: string): Promise<void> {
  if (isApiMode()) {
    await apiRequest<void>(`/api/contracts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return;
  }

  const items = load();
  const target = items.find((c) => c.id === id);
  if (!target) throw new Error('Contract not found');
  const linkedCount = readStore<Obligation[]>('obligations', buildSeedObligations).filter(
    (o) => o.contractId === id,
  ).length;
  if (linkedCount > 0) {
    throw new Error(
      `Cannot delete contract while ${linkedCount} obligation${linkedCount === 1 ? '' : 's'} remain linked to it. Reassign or delete linked obligations first.`,
    );
  }
  save(items.filter((c) => c.id !== id));
  logActivity({
    type: 'contract_deleted',
    description: `Deleted contract "${target.name}"`,
    source: 'Manual',
    entityId: id,
  });
  await latency(undefined, 250);
}
