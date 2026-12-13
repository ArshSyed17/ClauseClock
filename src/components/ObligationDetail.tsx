import { Link } from 'react-router-dom';
import { CheckCircle2, Pencil, Trash2 } from 'lucide-react';
import { Modal } from './Modal';
import { PriorityBadge, SourceBadge, StatusBadge } from './Badges';
import type { Contract, Obligation } from '../types';
import { formatDate, formatDateTime, relativeDue, todayISO } from '../lib/dates';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-center sm:gap-4">
      <dt className="w-36 shrink-0 text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="text-sm text-navy-900">{children}</dd>
    </div>
  );
}

interface Props {
  obligation: Obligation | null;
  contract?: Contract;
  timeZone?: string;
  onClose: () => void;
  onEdit: (o: Obligation) => void;
  onDelete: (o: Obligation) => void;
  onComplete: (o: Obligation) => void;
}

export function ObligationDetail({ obligation: o, contract, timeZone, onClose, onEdit, onDelete, onComplete }: Props) {
  if (!o) return null;
  return (
    <Modal
      open
      onClose={onClose}
      title={o.title}
      subtitle={o.status === 'Completed' ? 'Completed' : relativeDue(o.dueDate, todayISO(timeZone))}
      footer={
        <>
          <button className="btn-secondary !text-rose-600" onClick={() => onDelete(o)}>
            <Trash2 className="h-4 w-4" /> Delete
          </button>
          <button className="btn-secondary" onClick={() => onEdit(o)}>
            <Pencil className="h-4 w-4" /> Edit
          </button>
          {o.status !== 'Completed' && (
            <button className="btn-accent" onClick={() => onComplete(o)}>
              <CheckCircle2 className="h-4 w-4" /> Mark completed
            </button>
          )}
        </>
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <StatusBadge status={o.status} />
        <PriorityBadge priority={o.priority} />
        <SourceBadge source={o.source} />
      </div>
      {o.description && <p className="mb-3 rounded-lg bg-slate-50 p-3 text-sm leading-relaxed text-slate-600">{o.description}</p>}
      <dl className="divide-y divide-slate-100">
        <Row label="Contract">
          {contract ? (
            <Link to={`/contracts/${contract.id}`} className="font-medium text-brand-700 hover:underline">
              {contract.name}
            </Link>
          ) : (
            '—'
          )}
        </Row>
        <Row label="Vendor">{o.vendor}</Row>
        <Row label="Category">{o.category}</Row>
        <Row label="Due date">{formatDate(o.dueDate)}</Row>
        <Row label="Reminder">{formatDate(o.reminderDate)}</Row>
        <Row label="Assigned to">{o.assignee}</Row>
        {o.completedAt && <Row label="Completed">{formatDateTime(o.completedAt, timeZone)}</Row>}
        <Row label="Last updated">{formatDateTime(o.updatedAt, timeZone)}</Row>
      </dl>
    </Modal>
  );
}
