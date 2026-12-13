import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CalendarClock, ClipboardList, Plus, RefreshCw, type LucideIcon } from 'lucide-react';
import { useData } from '../hooks/DataContext';
import { useObligationManager } from '../hooks/useObligationManager';
import { ObligationsTable } from '../components/ObligationsTable';
import { ContractStatusBadge, SourceBadge } from '../components/Badges';
import { EmptyState, Skeleton } from '../components/ui';
import { daysBetween, formatDate, timeAgo, todayISO } from '../lib/dates';
import type { ObligationStatus } from '../types';
import { OBLIGATION_STATUSES } from '../types';

function StatCard({
  label,
  value,
  icon: Icon,
  tone,
  loading,
  hint,
  to,
}: {
  label: string;
  value: number;
  icon: LucideIcon;
  tone: string;
  loading: boolean;
  hint: string;
  to: string;
}) {
  return (
    <Link to={to} className="card group p-5 transition hover:border-brand-200 hover:shadow-pop">
      <div className="flex items-start justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${tone}`}>
          <Icon className="h-[18px] w-[18px]" />
        </span>
      </div>
      {loading ? <Skeleton className="mt-3 h-8 w-16" /> : <p className="mt-2 text-3xl font-bold tracking-tight text-navy-900">{value}</p>}
      <p className="mt-1 text-xs text-slate-400">{hint}</p>
    </Link>
  );
}

const STATUS_BAR: Record<ObligationStatus, string> = {
  Pending: 'bg-slate-400',
  'In Progress': 'bg-blue-500',
  Completed: 'bg-emerald-500',
  Overdue: 'bg-rose-500',
};

export default function Dashboard() {
  const { obligations, contracts, activities, settings, loading } = useData();
  const mgr = useObligationManager();
  const today = todayISO(settings?.timezone);
  const monthPrefix = today.slice(0, 7);

  const stats = useMemo(() => {
    const open = obligations.filter((o) => o.status !== 'Completed');
    return {
      total: obligations.length,
      dueMonth: open.filter((o) => o.dueDate.startsWith(monthPrefix) && o.dueDate >= today).length,
      overdue: obligations.filter((o) => o.status === 'Overdue').length,
      renewals: contracts.filter((c) => c.status !== 'Expired' && c.status !== 'Draft' && daysBetween(today, c.renewalDate) >= 0 && daysBetween(today, c.renewalDate) <= 90).length,
    };
  }, [obligations, contracts, monthPrefix, today]);

  const renewals = useMemo(
    () =>
      contracts
        .filter((c) => c.status !== 'Expired' && c.status !== 'Draft' && daysBetween(today, c.renewalDate) >= 0 && daysBetween(today, c.renewalDate) <= 90)
        .sort((a, b) => a.renewalDate.localeCompare(b.renewalDate)),
    [contracts, today],
  );

  const breakdown = useMemo(
    () => OBLIGATION_STATUSES.map((s) => ({ status: s, count: obligations.filter((o) => o.status === s).length })),
    [obligations],
  );

  const firstName = (settings?.profileName ?? 'Alex Morgan').split(' ')[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy-900">
            {greeting}, {firstName}
          </h2>
          <p className="mt-1 text-sm text-slate-500">Here's your contract obligation overview.</p>
        </div>
        <button className="btn-primary self-start" onClick={mgr.openCreate}>
          <Plus className="h-4 w-4" /> New obligation
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Obligations" value={stats.total} icon={ClipboardList} tone="bg-navy-50 text-navy-700" loading={loading} hint="Across all contracts" to="/obligations" />
        <StatCard label="Due This Month" value={stats.dueMonth} icon={CalendarClock} tone="bg-amber-50 text-amber-700" loading={loading} hint="Open items due today through month end" to="/calendar" />
        <StatCard label="Overdue" value={stats.overdue} icon={AlertTriangle} tone="bg-rose-50 text-rose-600" loading={loading} hint="Needs immediate attention" to="/obligations" />
        <StatCard label="Upcoming Renewals" value={stats.renewals} icon={RefreshCw} tone="bg-brand-50 text-brand-700" loading={loading} hint="Renewing in the next 90 days" to="/contracts" />
      </div>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between px-5 pt-5">
          <div>
            <h3 className="text-base font-semibold text-navy-900">Upcoming Obligations</h3>
            <p className="text-sm text-slate-500">Open commitments sorted by due date.</p>
          </div>
          <Link to="/obligations" className="text-sm font-semibold text-brand-700 hover:underline">
            View all
          </Link>
        </div>
        <ObligationsTable
          obligations={obligations}
          contracts={contracts}
          loading={loading}
          pageSize={6}
          hideCompleted
          today={today}
          emptyAction={
            <button className="btn-primary" onClick={mgr.openCreate}>
              <Plus className="h-4 w-4" /> New obligation
            </button>
          }
          onView={mgr.view}
          onEdit={mgr.openEdit}
          onDelete={mgr.askDelete}
          onComplete={mgr.askComplete}
        />
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="card xl:col-span-1">
          <div className="border-b border-slate-100 px-5 py-4">
            <h3 className="text-base font-semibold text-navy-900">Obligation Status</h3>
            <p className="text-sm text-slate-500">Distribution across all obligations.</p>
          </div>
          <div className="space-y-4 p-5">
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-8 w-full" />)
            ) : (
              <>
                <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100" role="img" aria-label="Status distribution">
                  {breakdown.map((b) => (
                    <div key={b.status} className={STATUS_BAR[b.status]} style={{ width: `${(b.count / Math.max(1, obligations.length)) * 100}%` }} />
                  ))}
                </div>
                <ul className="space-y-3">
                  {breakdown.map((b) => (
                    <li key={b.status} className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 text-slate-600">
                        <span className={`h-2.5 w-2.5 rounded-full ${STATUS_BAR[b.status]}`} />
                        {b.status}
                      </span>
                      <span className="font-semibold text-navy-900">
                        {b.count}
                        <span className="ml-1.5 text-xs font-normal text-slate-400">
                          {Math.round((b.count / Math.max(1, obligations.length)) * 100)}%
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </section>

        <section className="card xl:col-span-1">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h3 className="text-base font-semibold text-navy-900">Upcoming Renewals</h3>
              <p className="text-sm text-slate-500">Next 90 days.</p>
            </div>
            <Link to="/contracts" className="text-sm font-semibold text-brand-700 hover:underline">
              All contracts
            </Link>
          </div>
          {loading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : renewals.length === 0 ? (
            <EmptyState title="No renewals ahead" message="No contracts renew in the next 90 days." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {renewals.map((c) => {
                const d = daysBetween(today, c.renewalDate);
                return (
                  <li key={c.id}>
                    <Link to={`/contracts/${c.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-navy-900">{c.name}</p>
                        <p className="truncate text-xs text-slate-500">
                          {c.vendor} · {formatDate(c.renewalDate)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className={`text-sm font-semibold ${d <= 30 ? 'text-amber-600' : 'text-navy-800'}`}>{d}d</p>
                        <ContractStatusBadge status={c.status} />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="card xl:col-span-1">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h3 className="text-base font-semibold text-navy-900">Recent Activity</h3>
              <p className="text-sm text-slate-500">Latest changes in your workspace.</p>
            </div>
            <Link to="/activity" className="text-sm font-semibold text-brand-700 hover:underline">
              View all
            </Link>
          </div>
          {loading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : activities.length === 0 ? (
            <EmptyState title="No activity yet" message="Changes will appear here as they happen." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {activities.slice(0, 6).map((a) => (
                <li key={a.id} className="px-5 py-3">
                  <p className="text-sm text-navy-800">{a.description}</p>
                  <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                    <span>{timeAgo(a.timestamp)}</span>
                    <SourceBadge source={a.source} compact />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {mgr.element}
    </div>
  );
}
