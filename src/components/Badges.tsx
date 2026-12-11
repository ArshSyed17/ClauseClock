import { Sparkles } from 'lucide-react';
import type { ContractStatus, ObligationStatus, Priority, RecordSource } from '../types';

const base = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset';

const statusStyles: Record<ObligationStatus, { cls: string; dot: string }> = {
  Pending: { cls: 'bg-slate-100 text-slate-700 ring-slate-200', dot: 'bg-slate-400' },
  'In Progress': { cls: 'bg-blue-50 text-blue-700 ring-blue-200', dot: 'bg-blue-500' },
  Completed: { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500' },
  Overdue: { cls: 'bg-rose-50 text-rose-700 ring-rose-200', dot: 'bg-rose-500' },
};

export function StatusBadge({ status }: { status: ObligationStatus }) {
  const s = statusStyles[status];
  return (
    <span className={`${base} ${s.cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {status}
    </span>
  );
}

const priorityStyles: Record<Priority, string> = {
  Low: 'bg-slate-50 text-slate-600 ring-slate-200',
  Medium: 'bg-sky-50 text-sky-700 ring-sky-200',
  High: 'bg-amber-50 text-amber-800 ring-amber-200',
  Critical: 'bg-rose-50 text-rose-700 ring-rose-200',
};

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <span className={`${base} ${priorityStyles[priority]}`}>{priority}</span>;
}

const contractStyles: Record<ContractStatus, string> = {
  Active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  'Expiring Soon': 'bg-amber-50 text-amber-800 ring-amber-200',
  Expired: 'bg-rose-50 text-rose-700 ring-rose-200',
  Draft: 'bg-slate-100 text-slate-600 ring-slate-200',
};

export function ContractStatusBadge({ status }: { status: ContractStatus }) {
  return <span className={`${base} ${contractStyles[status]}`}>{status}</span>;
}

/** Clearly visible indicator for records received through MCP. */
export function SourceBadge({ source, compact = false }: { source: RecordSource; compact?: boolean }) {
  if (source === 'Claude via MCP') {
    return (
      <span
        title="Created via Claude (MCP)"
        className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-200"
      >
        <Sparkles className="h-3 w-3" />
        {compact ? 'Claude' : 'Created via Claude'}
      </span>
    );
  }
  if (compact) return null;
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-md bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
      Manual
    </span>
  );
}
