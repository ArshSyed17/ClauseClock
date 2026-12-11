import type { ObligationDoc } from '../models/Obligation';
import type { ObligationDTO, ObligationStatus } from '../types/domain';

export function todayISODate(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Dynamically derives Overdue when dueDate is before today,
 * while never overwriting Completed status.
 */
export function effectiveStatus(
  status: ObligationStatus,
  dueDate: string,
  today = todayISODate(),
): ObligationStatus {
  if (status === 'Completed') return 'Completed';
  if (dueDate < today) return 'Overdue';
  return status === 'Overdue' ? 'Pending' : status;
}

export function serializeObligation(doc: ObligationDoc, today = todayISODate()): ObligationDTO {
  const json = doc.toJSON() as unknown as ObligationDTO;
  return {
    ...json,
    status: effectiveStatus(json.status, json.dueDate, today),
  };
}
