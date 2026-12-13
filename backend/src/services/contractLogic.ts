import type { ContractDoc } from '../models/Contract';
import type { ContractDTO, ContractStatus } from '../types/domain';
import { todayISODate } from './obligationLogic';

function daysBetweenISO(fromISO: string, toISO: string): number {
  const [fy, fm, fd] = fromISO.split('-').map(Number);
  const [ty, tm, td] = toISO.split('-').map(Number);
  const a = Date.UTC(fy, (fm || 1) - 1, fd || 1);
  const b = Date.UTC(ty, (tm || 1) - 1, td || 1);
  return Math.round((b - a) / 86400000);
}

/**
 * Dynamically derives Expired / Expiring Soon contract status from endDate and renewalDate
 * while always preserving Draft contracts.
 */
export function effectiveContractStatus(
  status: ContractStatus,
  endDate: string,
  renewalDate: string,
  today = todayISODate(),
): ContractStatus {
  if (status === 'Draft') return 'Draft';
  if (endDate < today) return 'Expired';
  const daysToEnd = daysBetweenISO(today, endDate);
  const daysToRenewal = daysBetweenISO(today, renewalDate);
  if ((daysToEnd >= 0 && daysToEnd <= 45) || (daysToRenewal >= 0 && daysToRenewal <= 45)) {
    return 'Expiring Soon';
  }
  return 'Active';
}

export function serializeContract(doc: ContractDoc, today = todayISODate()): ContractDTO {
  const json = doc.toJSON() as unknown as ContractDTO;
  return {
    ...json,
    status: effectiveContractStatus(json.status, json.endDate, json.renewalDate, today),
  };
}
