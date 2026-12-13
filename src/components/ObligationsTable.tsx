import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, CheckCircle2, Pencil, SearchX, Trash2 } from 'lucide-react';
import type { Contract, Obligation, ObligationCategory, ObligationStatus, Priority } from '../types';
import { CATEGORIES, OBLIGATION_STATUSES, PRIORITIES } from '../types';
import { PriorityBadge, SourceBadge, StatusBadge } from './Badges';
import { EmptyState, Pagination, SearchInput, SelectFilter, TableSkeleton } from './ui';
import { formatDate, relativeDue } from '../lib/dates';

type SortKey = 'title' | 'contract' | 'vendor' | 'category' | 'dueDate' | 'priority' | 'status';
const PRIORITY_RANK: Record<Priority, number> = { Low: 0, Medium: 1, High: 2, Critical: 3 };
const STATUS_RANK: Record<ObligationStatus, number> = { Overdue: 0, 'In Progress': 1, Pending: 2, Completed: 3 };

interface Props {
  obligations: Obligation[];
  contracts: Contract[];
  loading: boolean;
  pageSize?: number;
  initialQuery?: string;
  hideCompleted?: boolean;
  today?: string;
  emptyAction?: ReactNode;
  onView: (o: Obligation) => void;
  onEdit: (o: Obligation) => void;
  onDelete: (o: Obligation) => void;
  onComplete: (o: Obligation) => void;
}

export function ObligationsTable({
  obligations,
  contracts,
  loading,
  pageSize = 10,
  initialQuery = '',
  hideCompleted = false,
  today,
  emptyAction,
  onView,
  onEdit,
  onDelete,
  onComplete,
}: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [status, setStatus] = useState<ObligationStatus | 'All'>('All');
  const [priority, setPriority] = useState<Priority | 'All'>('All');
  const [category, setCategory] = useState<ObligationCategory | 'All'>('All');
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'dueDate', dir: 'asc' });
  const [page, setPage] = useState(1);

  useEffect(() => setQuery(initialQuery), [initialQuery]);

  const contractName = useMemo(() => new Map(contracts.map((c) => [c.id, c.name])), [contracts]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = obligations.filter((o) => {
      if (hideCompleted && o.status === 'Completed') return false;
      if (status !== 'All' && o.status !== status) return false;
      if (priority !== 'All' && o.priority !== priority) return false;
      if (category !== 'All' && o.category !== category) return false;
      if (!q) return true;
      return [o.title, o.vendor, o.assignee, o.category, contractName.get(o.contractId) ?? ''].some((s) => s.toLowerCase().includes(q));
    });
    const dir = sort.dir === 'asc' ? 1 : -1;
    const val = (o: Obligation): string | number => {
      switch (sort.key) {
        case 'contract':
          return (contractName.get(o.contractId) ?? '').toLowerCase();
        case 'priority':
          return PRIORITY_RANK[o.priority];
        case 'status':
          return STATUS_RANK[o.status];
        case 'dueDate':
          return o.dueDate;
        default:
          return String(o[sort.key]).toLowerCase();
      }
    };
    return [...filtered].sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * dir);
  }, [obligations, query, status, priority, category, sort, hideCompleted, contractName]);

  useEffect(() => setPage(1), [query, status, priority, category, sort]);
  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(rows.length / pageSize));
    if (page > maxPage) setPage(maxPage);
  }, [rows.length, pageSize, page]);
  const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);
  const filtersActive = query || status !== 'All' || priority !== 'All' || category !== 'All';

  const toggle = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));

  const Head = ({ k, label }: { k: SortKey; label: string }) => {
    const active = sort.key === k;
    const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
    return (
      <th className="th" aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
        <button className={`inline-flex items-center gap-1 uppercase tracking-wider ${active ? 'text-navy-900' : ''}`} onClick={() => toggle(k)}>
          {label}
          <Icon className={`h-3 w-3 ${active ? 'text-brand-600' : 'text-slate-300'}`} />
        </button>
      </th>
    );
  };

  return (
    <div>
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center">
        <div className="lg:w-72">
          <SearchInput value={query} onChange={setQuery} placeholder="Search title, vendor, contract…" />
        </div>
        <div className="flex flex-wrap gap-2">
          <SelectFilter label="statuses" value={status} options={OBLIGATION_STATUSES} onChange={setStatus} />
          <SelectFilter label="priorities" value={priority} options={PRIORITIES} onChange={setPriority} />
          <SelectFilter label="categories" value={category} options={CATEGORIES} onChange={setCategory} />
          {filtersActive && (
            <button
              className="btn-secondary !py-1.5"
              onClick={() => {
                setQuery('');
                setStatus('All');
                setPriority('All');
                setCategory('All');
              }}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={pageSize > 6 ? 7 : pageSize} cols={6} />
      ) : rows.length === 0 ? (
        filtersActive ? (
          <EmptyState icon={<SearchX className="h-5 w-5" />} title="No matching obligations" message="Try adjusting your search or clearing the filters." />
        ) : (
          <EmptyState title="No obligations yet" message="Create your first obligation to start tracking commitments." action={emptyAction} />
        )
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px]">
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Head k="title" label="Obligation Title" />
                  <Head k="contract" label="Contract" />
                  <Head k="vendor" label="Vendor" />
                  <Head k="category" label="Category" />
                  <Head k="dueDate" label="Due Date" />
                  <Head k="priority" label="Priority" />
                  <Head k="status" label="Status" />
                  <th className="th text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pageRows.map((o) => (
                  <tr key={o.id} className="transition hover:bg-slate-50/70">
                    <td className="td max-w-[230px]">
                      <button onClick={() => onView(o)} className="block max-w-full text-left">
                        <span className="block truncate font-semibold text-navy-900 hover:text-brand-700">{o.title}</span>
                        {o.source === 'Claude via MCP' && (
                          <span className="mt-1 inline-block">
                            <SourceBadge source={o.source} />
                          </span>
                        )}
                      </button>
                    </td>
                    <td className="td max-w-[150px] truncate text-slate-600">{contractName.get(o.contractId) ?? '—'}</td>
                    <td className="td max-w-[140px] truncate text-slate-600">{o.vendor}</td>
                    <td className="td whitespace-nowrap text-slate-600">{o.category}</td>
                    <td className="td whitespace-nowrap">
                      <span className="block text-navy-900">{formatDate(o.dueDate)}</span>
                      {o.status !== 'Completed' && (
                        <span className={`text-xs ${o.status === 'Overdue' ? 'font-medium text-rose-600' : 'text-slate-400'}`}>{relativeDue(o.dueDate, today)}</span>
                      )}
                    </td>
                    <td className="td">
                      <PriorityBadge priority={o.priority} />
                    </td>
                    <td className="td">
                      <StatusBadge status={o.status} />
                    </td>
                    <td className="td">
                      <div className="flex justify-end gap-0.5">
                        {o.status !== 'Completed' && (
                          <button className="btn-icon hover:!text-emerald-600" title="Mark completed" aria-label={`Mark ${o.title} completed`} onClick={() => onComplete(o)}>
                            <CheckCircle2 className="h-4 w-4" />
                          </button>
                        )}
                        <button className="btn-icon" title="Edit" aria-label={`Edit ${o.title}`} onClick={() => onEdit(o)}>
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button className="btn-icon hover:!text-rose-600" title="Delete" aria-label={`Delete ${o.title}`} onClick={() => onDelete(o)}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={pageSize} total={rows.length} onPage={setPage} />
        </>
      )}
    </div>
  );
}
