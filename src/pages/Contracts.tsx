import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, FileText, Pencil, Plus, SearchX, Trash2 } from 'lucide-react';
import { useData } from '../hooks/DataContext';
import { ContractForm } from '../components/ContractForm';
import { ConfirmDialog } from '../components/Modal';
import { ContractStatusBadge, SourceBadge } from '../components/Badges';
import { EmptyState, Pagination, SearchInput, SelectFilter, TableSkeleton } from '../components/ui';
import { formatCurrency, formatDate } from '../lib/dates';
import type { Contract, ContractStatus } from '../types';
import { CONTRACT_STATUSES } from '../types';

const PAGE_SIZE = 10;

export default function Contracts() {
  const { contracts, obligations, loading, createContract, updateContract, deleteContract } = useData();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<ContractStatus | 'All'>('All');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Contract | null>(null);
  const [deleting, setDeleting] = useState<Contract | null>(null);
  const [busy, setBusy] = useState(false);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    obligations.forEach((o) => m.set(o.contractId, (m.get(o.contractId) ?? 0) + 1));
    return m;
  }, [obligations]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contracts
      .filter((c) => (status === 'All' || c.status === status) && (!q || [c.name, c.vendor, c.reference].some((s) => s.toLowerCase().includes(q))))
      .sort((a, b) => a.renewalDate.localeCompare(b.renewalDate));
  }, [contracts, query, status]);

  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    if (page > maxPage) setPage(maxPage);
  }, [rows.length, page]);

  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy-900">Contracts</h2>
          <p className="mt-1 text-sm text-slate-500">Agreements, renewal dates and the obligations attached to each.</p>
        </div>
        <button
          className="btn-primary self-start"
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          <Plus className="h-4 w-4" /> Add contract
        </button>
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center">
          <div className="sm:w-72">
            <SearchInput value={query} onChange={(v) => { setQuery(v); setPage(1); }} placeholder="Search name, vendor, reference…" />
          </div>
          <SelectFilter label="statuses" value={status} options={CONTRACT_STATUSES} onChange={(v) => { setStatus(v); setPage(1); }} />
        </div>

        {loading ? (
          <TableSkeleton cols={6} />
        ) : rows.length === 0 ? (
          query || status !== 'All' ? (
            <EmptyState icon={<SearchX className="h-5 w-5" />} title="No matching contracts" message="Try adjusting your search or filter." />
          ) : (
            <EmptyState icon={<FileText className="h-5 w-5" />} title="No contracts yet" message="Add a contract to begin tracking its obligations." />
          )
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1040px]">
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    {['Contract', 'Vendor', 'Reference', 'Start', 'End', 'Renewal', 'Value', 'Status'].map((h) => (
                      <th key={h} className="th">{h}</th>
                    ))}
                    <th className="th text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pageRows.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="td max-w-[260px]">
                        <Link to={`/contracts/${c.id}`} className="block truncate font-semibold text-navy-900 hover:text-brand-700">
                          {c.name}
                        </Link>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                          {counts.get(c.id) ?? 0} obligations
                          <SourceBadge source={c.source} compact />
                        </div>
                      </td>
                      <td className="td whitespace-nowrap text-slate-600">{c.vendor}</td>
                      <td className="td whitespace-nowrap font-mono text-xs text-slate-600">{c.reference}</td>
                      <td className="td whitespace-nowrap text-slate-600">{formatDate(c.startDate)}</td>
                      <td className="td whitespace-nowrap text-slate-600">{formatDate(c.endDate)}</td>
                      <td className="td whitespace-nowrap text-slate-600">{formatDate(c.renewalDate)}</td>
                      <td className="td whitespace-nowrap font-medium text-navy-900">{formatCurrency(c.value, c.currency)}</td>
                      <td className="td"><ContractStatusBadge status={c.status} /></td>
                      <td className="td">
                        <div className="flex justify-end gap-0.5">
                          <Link to={`/contracts/${c.id}`} className="btn-icon" title="View" aria-label={`View ${c.name}`}>
                            <Eye className="h-4 w-4" />
                          </Link>
                          <button className="btn-icon" title="Edit" aria-label={`Edit ${c.name}`} onClick={() => { setEditing(c); setFormOpen(true); }}>
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button className="btn-icon hover:!text-rose-600" title="Delete" aria-label={`Delete ${c.name}`} onClick={() => setDeleting(c)}>
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={PAGE_SIZE} total={rows.length} onPage={setPage} />
          </>
        )}
      </div>

      <ContractForm
        open={formOpen}
        contract={editing}
        onClose={() => setFormOpen(false)}
        onSubmit={async (values) => {
          const ok = editing ? await updateContract(editing.id, values) : await createContract(values);
          if (ok) setFormOpen(false);
        }}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        busy={busy}
        confirmDisabled={Boolean(deleting && counts.get(deleting.id))}
        title={deleting && counts.get(deleting.id) ? 'Cannot delete contract' : 'Delete contract?'}
        message={
          deleting && counts.get(deleting.id)
            ? `"${deleting.name}" still has ${counts.get(deleting.id)} linked obligation${counts.get(deleting.id) === 1 ? '' : 's'}. Delete or reassign those obligations first.`
            : `"${deleting?.name ?? ''}" will be permanently removed. This cannot be undone.`
        }
        confirmLabel="Delete"
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          setBusy(true);
          await deleteContract(deleting.id);
          setBusy(false);
          setDeleting(null);
        }}
      />
    </div>
  );
}
