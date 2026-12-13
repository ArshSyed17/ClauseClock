import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react';
import { useData } from '../hooks/DataContext';
import { useObligationManager } from '../hooks/useObligationManager';
import { ContractForm } from '../components/ContractForm';
import { ConfirmDialog } from '../components/Modal';
import { ContractStatusBadge, PriorityBadge, SourceBadge, StatusBadge } from '../components/Badges';
import { EmptyState, Skeleton } from '../components/ui';
import { daysBetween, formatCurrency, formatDate, todayISO } from '../lib/dates';

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 text-sm font-medium text-navy-900">{children}</dd>
    </div>
  );
}

export default function ContractDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { contracts, obligations, settings, loading, updateContract, deleteContract } = useData();
  const mgr = useObligationManager();
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const contract = contracts.find((c) => c.id === id);
  const linked = obligations.filter((o) => o.contractId === id).sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!contract) {
    return (
      <div className="card">
        <EmptyState
          title="Contract not found"
          message="This contract may have been deleted."
          action={<Link to="/contracts" className="btn-primary">Back to contracts</Link>}
        />
      </div>
    );
  }

  const daysToRenewal = daysBetween(todayISO(settings?.timezone), contract.renewalDate);
  const open = linked.filter((o) => o.status !== 'Completed').length;

  return (
    <div className="space-y-6">
      <Link to="/contracts" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-navy-900">
        <ArrowLeft className="h-4 w-4" /> All contracts
      </Link>

      <section className="card p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold tracking-tight text-navy-900">{contract.name}</h2>
              <ContractStatusBadge status={contract.status} />
              <SourceBadge source={contract.source} />
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {contract.vendor} · <span className="font-mono text-xs">{contract.reference}</span>
            </p>
          </div>
          <div className="flex gap-2">
            <button className="btn-secondary" onClick={() => setEditOpen(true)}>
              <Pencil className="h-4 w-4" /> Edit
            </button>
            <button className="btn-secondary !text-rose-600" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="h-4 w-4" /> Delete
            </button>
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-5 border-t border-slate-100 pt-5 md:grid-cols-4">
          <Info label="Start date">{formatDate(contract.startDate)}</Info>
          <Info label="End date">{formatDate(contract.endDate)}</Info>
          <Info label="Renewal date">
            {formatDate(contract.renewalDate)}
            {daysToRenewal >= 0 && <span className="ml-1.5 text-xs font-normal text-slate-400">in {daysToRenewal} days</span>}
          </Info>
          <Info label="Contract value">{formatCurrency(contract.value, contract.currency)}</Info>
        </dl>
        {contract.notes && <p className="mt-5 rounded-lg bg-slate-50 p-3 text-sm leading-relaxed text-slate-600">{contract.notes}</p>}
      </section>

      <section className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-navy-900">Associated Obligations</h3>
            <p className="text-sm text-slate-500">
              {linked.length} total · {open} open
            </p>
          </div>
          <button className="btn-primary self-start" onClick={() => mgr.openCreate(contract.id)}>
            <Plus className="h-4 w-4" /> New obligation
          </button>
        </div>
        {linked.length === 0 ? (
          <EmptyState title="No obligations linked" message="Obligations created for this contract will appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px]">
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  {['Obligation', 'Category', 'Due date', 'Priority', 'Status', 'Assignee'].map((h) => (
                    <th key={h} className="th">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {linked.map((o) => (
                  <tr key={o.id} className="cursor-pointer hover:bg-slate-50/70" onClick={() => mgr.view(o)}>
                    <td className="td font-semibold text-navy-900">
                      {o.title}
                      {o.source === 'Claude via MCP' && <span className="ml-2"><SourceBadge source={o.source} compact /></span>}
                    </td>
                    <td className="td text-slate-600">{o.category}</td>
                    <td className="td whitespace-nowrap text-slate-600">{formatDate(o.dueDate)}</td>
                    <td className="td"><PriorityBadge priority={o.priority} /></td>
                    <td className="td"><StatusBadge status={o.status} /></td>
                    <td className="td text-slate-600">{o.assignee}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ContractForm
        open={editOpen}
        contract={contract}
        onClose={() => setEditOpen(false)}
        onSubmit={async (v) => {
          if (await updateContract(contract.id, v)) setEditOpen(false);
        }}
      />
      <ConfirmDialog
        open={confirmDelete}
        busy={busy}
        confirmDisabled={linked.length > 0}
        title={linked.length > 0 ? 'Cannot delete contract' : 'Delete contract?'}
        message={
          linked.length > 0
            ? `"${contract.name}" still has ${linked.length} linked obligation${linked.length === 1 ? '' : 's'}. Delete or reassign those obligations first.`
            : `"${contract.name}" will be permanently removed. This cannot be undone.`
        }
        confirmLabel="Delete"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setBusy(true);
          const ok = await deleteContract(contract.id);
          setBusy(false);
          if (ok) navigate('/contracts');
        }}
      />
      {mgr.element}
    </div>
  );
}
