import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Modal } from './Modal';
import { Field } from './ui';
import type { Contract, Obligation, ObligationInput } from '../types';
import { CATEGORIES, OBLIGATION_STATUSES, PRIORITIES, SOURCES } from '../types';
import { TEAM } from '../data/seed';
import { addDays, isValidISODate, todayISO } from '../lib/dates';

type Errors = Partial<Record<keyof ObligationInput, string>>;

const empty = (contracts: Contract[], preferred?: string): ObligationInput => {
  const c = contracts.find((x) => x.id === preferred) ?? contracts[0];
  return base(c);
};

const base = (c?: Contract): ObligationInput => ({
  title: '',
  description: '',
  contractId: c?.id ?? '',
  vendor: c?.vendor ?? '',
  category: 'Payment',
  dueDate: addDays(todayISO(), 14),
  reminderDate: addDays(todayISO(), 7),
  priority: 'Medium',
  status: 'Pending',
  assignee: 'Alex Morgan',
  source: 'Manual',
});

export function validateObligation(v: ObligationInput): Errors {
  const e: Errors = {};
  if (v.title.trim().length < 3) e.title = 'Title must be at least 3 characters';
  if (v.title.trim().length > 120) e.title = 'Title must be 120 characters or fewer';
  if (!v.contractId) e.contractId = 'Select a contract';
  if (!v.vendor.trim()) e.vendor = 'Vendor is required';
  if (!CATEGORIES.includes(v.category)) e.category = 'Select a valid category';
  if (!v.dueDate) e.dueDate = 'Due date is required';
  else if (!isValidISODate(v.dueDate)) e.dueDate = 'Enter a valid due date';
  if (v.reminderDate) {
    if (!isValidISODate(v.reminderDate)) e.reminderDate = 'Enter a valid reminder date';
    else if (v.dueDate && isValidISODate(v.dueDate) && v.reminderDate > v.dueDate) {
      e.reminderDate = 'Reminder must be on or before the due date';
    }
  }
  if (!PRIORITIES.includes(v.priority)) e.priority = 'Select a valid priority';
  if (!OBLIGATION_STATUSES.includes(v.status)) e.status = 'Select a valid status';
  if (!SOURCES.includes(v.source)) e.source = 'Select a valid source';
  if (!v.assignee.trim()) e.assignee = 'Assign a person';
  return e;
}

interface Props {
  open: boolean;
  contracts: Contract[];
  obligation?: Obligation | null;
  defaultContractId?: string;
  onClose: () => void;
  onSubmit: (data: ObligationInput) => Promise<void>;
}

export function ObligationForm({ open, contracts, obligation, defaultContractId, onClose, onSubmit }: Props) {
  const [values, setValues] = useState<ObligationInput>(() => empty(contracts));
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const editing = Boolean(obligation);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (obligation) {
      const { id: _i, createdAt: _c, updatedAt: _u, completedAt: _d, ...rest } = obligation;
      setValues(rest);
    } else {
      setValues(empty(contracts, defaultContractId));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, obligation]);

  const set = <K extends keyof ObligationInput>(k: K, v: ObligationInput[K]) => {
    setValues((prev) => ({ ...prev, [k]: v }));
    setErrors((prev) => ({ ...prev, [k]: undefined }));
  };

  const onContract = (id: string) => {
    const c = contracts.find((x) => x.id === id);
    setValues((prev) => ({ ...prev, contractId: id, vendor: c?.vendor ?? prev.vendor }));
    setErrors((prev) => ({ ...prev, contractId: undefined, vendor: undefined }));
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const found = validateObligation(values);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      await onSubmit({
        ...values,
        title: values.title.trim(),
        vendor: values.vendor.trim(),
        status: values.status === 'Overdue' ? 'Pending' : values.status,
      });
    } finally {
      setSaving(false);
    }
  };

  const cls = (k: keyof ObligationInput) => `input ${errors[k] ? 'input-error' : ''}`;

  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : onClose}
      title={editing ? 'Edit obligation' : 'New obligation'}
      subtitle={editing ? 'Update the details of this commitment.' : 'Record a commitment that must be tracked.'}
      size="xl"
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="obligation-form" className="btn-primary" disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {editing ? 'Save changes' : 'Create obligation'}
          </button>
        </>
      }
    >
      <form id="obligation-form" onSubmit={submit} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Title" required error={errors.title}>
            <input className={cls('title')} value={values.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Pay Q1 hosting invoice" autoFocus />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Description">
            <textarea className="input min-h-[84px]" value={values.description} onChange={(e) => set('description', e.target.value)} placeholder="Add context, terms or clause references" />
          </Field>
        </div>
        <Field label="Contract" required error={errors.contractId}>
          <select className={cls('contractId')} value={values.contractId} onChange={(e) => onContract(e.target.value)}>
            <option value="">Select a contract</option>
            {contracts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.reference})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Vendor" required error={errors.vendor} hint="Auto-filled from the selected contract">
          <input className={cls('vendor')} value={values.vendor} onChange={(e) => set('vendor', e.target.value)} />
        </Field>
        <Field label="Category" error={errors.category}>
          <select className={cls('category')} value={values.category} onChange={(e) => set('category', e.target.value as ObligationInput['category'])}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Assigned person" required error={errors.assignee}>
          <select className={cls('assignee')} value={values.assignee} onChange={(e) => set('assignee', e.target.value)}>
            {Array.from(new Set([...TEAM, values.assignee].filter(Boolean))).map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </Field>
        <Field label="Due date" required error={errors.dueDate}>
          <input type="date" className={cls('dueDate')} value={values.dueDate} onChange={(e) => set('dueDate', e.target.value)} />
        </Field>
        <Field label="Reminder date" error={errors.reminderDate}>
          <input type="date" className={cls('reminderDate')} value={values.reminderDate} onChange={(e) => set('reminderDate', e.target.value)} />
        </Field>
        <Field label="Priority" required error={errors.priority}>
          <select className={cls('priority')} value={values.priority} onChange={(e) => set('priority', e.target.value as ObligationInput['priority'])}>
            {PRIORITIES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </Field>
        <Field label="Status" required error={errors.status} hint="Overdue is set automatically when the due date passes">
          <select className={cls('status')} value={values.status === 'Overdue' ? 'Pending' : values.status} onChange={(e) => set('status', e.target.value as ObligationInput['status'])}>
            {OBLIGATION_STATUSES.filter((s) => s !== 'Overdue').map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <Field label="Source" error={errors.source}>
          <select className={cls('source')} value={values.source} onChange={(e) => set('source', e.target.value as ObligationInput['source'])}>
            {SOURCES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
      </form>
    </Modal>
  );
}
