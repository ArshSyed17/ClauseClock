import { useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, FilePlus2, FileText, History, PencilLine, PlusCircle, Trash2, type LucideIcon } from 'lucide-react';
import { useData } from '../hooks/DataContext';
import { SourceBadge } from '../components/Badges';
import { EmptyState, SelectFilter, Skeleton } from '../components/ui';
import { formatDateTime, timeAgo } from '../lib/dates';
import type { ActivityType, RecordSource } from '../types';
import { SOURCES } from '../types';

const ICONS: Record<ActivityType, { icon: LucideIcon; cls: string }> = {
  obligation_created: { icon: PlusCircle, cls: 'bg-brand-50 text-brand-700' },
  obligation_updated: { icon: PencilLine, cls: 'bg-blue-50 text-blue-700' },
  obligation_completed: { icon: CheckCircle2, cls: 'bg-emerald-50 text-emerald-700' },
  obligation_deleted: { icon: Trash2, cls: 'bg-rose-50 text-rose-600' },
  due_date_changed: { icon: CalendarClock, cls: 'bg-amber-50 text-amber-700' },
  contract_created: { icon: FilePlus2, cls: 'bg-brand-50 text-brand-700' },
  contract_updated: { icon: FileText, cls: 'bg-blue-50 text-blue-700' },
  contract_deleted: { icon: Trash2, cls: 'bg-rose-50 text-rose-600' },
};

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const t = new Date();
  const y = new Date();
  y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

export default function ActivityLog() {
  const { activities, loading } = useData();
  const [source, setSource] = useState<RecordSource | 'All'>('All');

  const groups = useMemo(() => {
    const filtered = activities.filter((a) => source === 'All' || a.source === source);
    const map = new Map<string, typeof filtered>();
    filtered.forEach((a) => {
      const k = dayLabel(a.timestamp);
      map.set(k, [...(map.get(k) ?? []), a]);
    });
    return [...map.entries()];
  }, [activities, source]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy-900">Activity Log</h2>
          <p className="mt-1 text-sm text-slate-500">A chronological record of every change in your workspace.</p>
        </div>
        <SelectFilter label="sources" value={source} options={SOURCES} onChange={setSource} />
      </div>

      <div className="card">
        {loading ? (
          <div className="space-y-4 p-5">
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        ) : groups.length === 0 ? (
          <EmptyState icon={<History className="h-5 w-5" />} title="No activity found" message="Changes made manually or through Claude will be recorded here." />
        ) : (
          groups.map(([label, items]) => (
            <div key={label}>
              <div className="border-b border-slate-100 bg-slate-50/60 px-5 py-2 text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</div>
              <ul className="divide-y divide-slate-100">
                {items.map((a) => {
                  const { icon: Icon, cls } = ICONS[a.type];
                  return (
                    <li key={a.id} className="flex items-start gap-4 px-5 py-4">
                      <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${cls}`}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-navy-900">{a.description}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          {a.actor} · <time dateTime={a.timestamp} title={formatDateTime(a.timestamp)}>{formatDateTime(a.timestamp)} ({timeAgo(a.timestamp)})</time>
                        </p>
                      </div>
                      <SourceBadge source={a.source} />
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
