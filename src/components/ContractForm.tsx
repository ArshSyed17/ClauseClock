import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { SourceBadge } from './Badges';
import { Modal } from './Modal';
import { Field } from './ui';
import type { Contract, ContractInput } from '../types';
import { CONTRACT_STATUSES, SOURCES } from '../types';
import { addDays, isValidISODate, todayISO } from '../lib/dates';

type Errors = Partial<Record<keyof ContractInput, string>>;

const empty = (): ContractInput => ({
  name: '',
  vendor: '',
  reference: '',
  startDate: todayISO(),
  endDate: addDays(todayISO(), 365),
  renewalDate: addDays(todayISO(), 335),
  value: 0,
  currency: 'USD',
  status: 'Draft',
  source: 'Manual',
  notes: '',
});

export function validateContract(v: ContractInput): Errors {
  const e: Errors = {};
  if (v.name.trim().length < 3) e.name = 'Contract name must be at least 3 characters';
  if (v.name.trim().length > 120) e.name = 'Contract name must be 120 characters or fewer';
  if (!v.vendor.trim()) e.vendor = 'Vendor is required';
  if (!v.reference.trim()) e.reference = 'Reference is required';
  if (!v.startDate) e.startDate = 'Start date is required';
  else if (!isValidISODate(v.startDate)) e.startDate = 'Enter a valid start date';
  if (!v.endDate) e.endDate = 'End date is required';
  else if (!isValidISODate(v.endDate)) e.endDate = 'Enter a valid end date';
  else if (v.startDate && isValidISODate(v.startDate) && v.endDate < v.startDate) {
    e.endDate = 'End date must be on or after the start date';
  }
  if (!v.renewalDate) e.renewalDate = 'Renewal date is required';
  else if (!isValidISODate(v.renewalDate)) e.renewalDate = 'Enter a valid renewal date';
  else if (v.startDate && isValidISODate(v.startDate) && v.renewalDate < v.startDate) {
    e.renewalDate = 'Renewal date must be on or after the start date';
  }
  if (!Number.isFinite(v.value) || v.value < 0) e.value = 'Enter a value of 0 or more';
  if (!CONTRACT_STATUSES.includes(v.status)) e.status = 'Select a valid status';
  if (!SOURCES.includes(v.source)) e.source = 'Select a valid source';
  return e;
}

interface Props {
  open: boolean;
  contract?: Contract | null;
  onClose: () => void;
  onSubmit: (data: ContractInput) => Promise<void>;
}

export function ContractForm({ open, contract, onClose, onSubmit }: Props) {
  const [values, setValues] = useState<ContractInput>(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const editing = Boolean(contract);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (contract) {
      const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = contract;
      setValues(rest);
    } else setValues(empty());
  }, [open, contract]);

  const set = <K extends keyof ContractInput>(k: K, v: ContractInput[K]) => {
    setValues((p) => ({ ...p, [k]: v }));
    setErrors((p) => ({ ...p, [k]: undefined }));
  };
  const cls = (k: keyof ContractInput) => `input ${errors[k] ? 'input-error' : ''}`;

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const found = validateContract(values);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      await onSubmit({ ...values, name: values.name.trim(), vendor: values.vendor.trim(), reference: values.reference.trim() });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : onClose}
      title={editing ? 'Edit contract' : 'Add contract'}
      subtitle="Contract records link to the obligations they create."
      size="xl"
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="contract-form" className="btn-primary" disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {editing ? 'Save changes' : 'Add contract'}
          </button>
        </>
      }
    >
      <form id="contract-form" onSubmit={submit} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Contract name" required error={errors.name}>
            <input className={cls('name')} value={values.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Master Services Agreement" autoFocus />
          </Field>
        </div>
        <Field label="Vendor" required error={errors.vendor}>
          <input className={cls('vendor')} value={values.vendor} onChange={(e) => set('vendor', e.target.value)} />
        </Field>
        <Field label="Contract reference" required error={errors.reference}>
          <input className={cls('reference')} value={values.reference} onChange={(e) => set('reference', e.target.value)} placeholder="MSA-2026-001" />
        </Field>
        <Field label="Start date" required error={errors.startDate}>
          <input type="date" className={cls('startDate')} value={values.startDate} onChange={(e) => set('startDate', e.target.value)} />
        </Field>
        <Field label="End date" required error={errors.endDate}>
          <input type="date" className={cls('endDate')} value={values.endDate} onChange={(e) => set('endDate', e.target.value)} />
        </Field>
        <Field label="Renewal date" required error={errors.renewalDate}>
          <input type="date" className={cls('renewalDate')} value={values.renewalDate} onChange={(e) => set('renewalDate', e.target.value)} />
        </Field>
        <Field label="Contract value (USD)" error={errors.value}>
          <input type="number" min={0} step={100} className={cls('value')} value={values.value} onChange={(e) => set('value', Number(e.target.value))} />
        </Field>
        <Field label="Status" required error={errors.status}>
          <select className={cls('status')} value={values.status} onChange={(e) => set('status', e.target.value as ContractInput['status'])}>
            {CONTRACT_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <Field label="Source" hint="Set automatically (Manual in UI, Claude via MCP from MCP server)">
          <div className="flex h-[38px] items-center rounded-lg border border-slate-200 bg-slate-50 px-3">
            <SourceBadge source={values.source} />
          </div>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Notes">
            <textarea className="input min-h-[84px]" value={values.notes} onChange={(e) => set('notes', e.target.value)} />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
