import type { ObligationDoc } from '../models/Obligation';
import type { ObligationDTO, ObligationStatus } from '../types/domain';

export function todayISODate(now = new Date(), timeZone?: string): string {
  if (timeZone) {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(now);
    } catch {
      /* fallback to UTC calendar date if timezone string is invalid */
    }
  }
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
