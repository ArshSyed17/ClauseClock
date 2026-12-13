import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, ChevronLeft, ChevronRight, ClipboardCheck, RefreshCw } from 'lucide-react';
import { useData } from '../hooks/DataContext';
import { useObligationManager } from '../hooks/useObligationManager';
import { Modal } from '../components/Modal';
import { ContractStatusBadge } from '../components/Badges';
import { Skeleton } from '../components/ui';
import { formatCurrency, formatDate, pad, parseISODate, todayISO } from '../lib/dates';
import type { Contract, Obligation } from '../types';

type Kind = 'due' | 'reminder' | 'renewal';
type Tone = 'overdue' | 'upcoming' | 'completed';

interface CalEvent {
  key: string;
  date: string;
  kind: Kind;
  tone: Tone;
  label: string;
  obligation?: Obligation;
  contract?: Contract;
}

const TONE_CLS: Record<Tone, string> = {
  overdue: 'bg-rose-50 text-rose-700 ring-rose-200',
  upcoming: 'bg-brand-50 text-brand-700 ring-brand-200',
  completed: 'bg-emerald-50 text-emerald-700 ring-emerald-200 line-through decoration-emerald-400/70',
};

const KIND_LABEL: Record<Kind, string> = { due: 'Due date', reminder: 'Reminder', renewal: 'Renewal' };
const KIND_ICON = { due: ClipboardCheck, reminder: Bell, renewal: RefreshCw };
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function CalendarPage() {
  const { obligations, contracts, settings, loading } = useData();
  const mgr = useObligationManager();
  const today = todayISO(settings?.timezone);
  const todayDate = parseISODate(today);
  const [cursor, setCursor] = useState({ y: todayDate.getFullYear(), m: todayDate.getMonth() });
  const [show, setShow] = useState<Record<Kind, boolean>>({ due: true, reminder: true, renewal: true });
  const [dayOpen, setDayOpen] = useState<string | null>(null);
  const [renewal, setRenewal] = useState<Contract | null>(null);

  const events = useMemo(() => {
    const list: CalEvent[] = [];
    for (const o of obligations) {
      const done = o.status === 'Completed';
      list.push({
        key: `d-${o.id}`,
        date: o.dueDate,
        kind: 'due',
        tone: done ? 'completed' : o.status === 'Overdue' ? 'overdue' : 'upcoming',
        label: o.title,
        obligation: o,
      });
      if (o.reminderDate && !done) {
        list.push({
          key: `r-${o.id}`,
          date: o.reminderDate,
          kind: 'reminder',
          tone: o.reminderDate < today ? 'overdue' : 'upcoming',
          label: `Reminder: ${o.title}`,
          obligation: o,
        });
      }
    }
    for (const c of contracts) {
      if (c.status === 'Draft') continue;
      list.push({
        key: `c-${c.id}`,
        date: c.renewalDate,
        kind: 'renewal',
        tone: c.renewalDate < today ? 'completed' : 'upcoming',
        label: `Renewal: ${c.name}`,
        contract: c,
      });
    }
    return list;
  }, [obligations, contracts, today]);

  const byDate = useMemo(() => {
    const m = new Map<string, CalEvent[]>();
    events
      .filter((e) => show[e.kind])
      .forEach((e) => m.set(e.date, [...(m.get(e.date) ?? []), e]));
    return m;
  }, [events, show]);

  const first = new Date(cursor.y, cursor.m, 1);
  const startOffset = first.getDay();
  const daysInMonth = new Date(cursor.y, cursor.m + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array.from({ length: startOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${cursor.y}-${pad(cursor.m + 1)}-${pad(i + 1)}`),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const shift = (d: number) => {
    const n = new Date(cursor.y, cursor.m + d, 1);
    setCursor({ y: n.getFullYear(), m: n.getMonth() });
  };

  const open = (e: CalEvent) => {
    setDayOpen(null);
    if (e.obligation) mgr.view(e.obligation);
    else if (e.contract) setRenewal(e.contract);
  };

  const monthLabel = first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const dayEvents = dayOpen ? byDate.get(dayOpen) ?? [] : [];

  const Chip = ({ e }: { e: CalEvent }) => {
    const Icon = KIND_ICON[e.kind];
    return (
      <button
        onClick={() => open(e)}
        title={`${KIND_LABEL[e.kind]} · ${e.label}`}
        className={`flex w-full items-center gap-1 truncate rounded px-1.5 py-0.5 text-left text-[11px] font-medium ring-1 ring-inset transition hover:brightness-95 ${TONE_CLS[e.tone]}`}
      >
        <Icon className="h-3 w-3 shrink-0" />
        <span className="truncate">{e.label}</span>
      </button>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy-900">Calendar</h2>
          <p className="mt-1 text-sm text-slate-500">Due dates, reminders and contract renewals in one view.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(KIND_LABEL) as Kind[]).map((k) => {
            const Icon = KIND_ICON[k];
            return (
              <button
                key={k}
                onClick={() => setShow((s) => ({ ...s, [k]: !s[k] }))}
                aria-pressed={show[k]}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  show[k] ? 'border-brand-200 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-400'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {KIND_LABEL[k]}
              </button>
            );
          })}
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-2">
            <button className="btn-icon border border-slate-200" onClick={() => shift(-1)} aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button className="btn-icon border border-slate-200" onClick={() => shift(1)} aria-label="Next month">
              <ChevronRight className="h-4 w-4" />
            </button>
            <h3 className="ml-1 text-base font-semibold text-navy-900">{monthLabel}</h3>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-rose-400" />Overdue</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brand-400" />Upcoming</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />Completed</span>
            <button className="btn-secondary !py-1 !text-xs" onClick={() => setCursor({ y: todayDate.getFullYear(), m: todayDate.getMonth() })}>
              Today
            </button>
          </div>
        </div>

        {loading ? (
          <div className="p-4"><Skeleton className="h-[480px] w-full" /></div>
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-[760px]">
              <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/60">
                {WEEKDAYS.map((d) => (
                  <div key={d} className="px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500">{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {cells.map((date, i) => {
                  const evs = date ? byDate.get(date) ?? [] : [];
                  const isToday = date === today;
                  return (
                    <div key={i} className={`min-h-[112px] border-b border-r border-slate-100 p-1.5 ${date ? 'bg-white' : 'bg-slate-50/50'} ${i % 7 === 6 ? 'border-r-0' : ''}`}>
                      {date && (
                        <>
                          <div className="mb-1 flex justify-end">
                            <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${isToday ? 'bg-navy-900 text-white' : 'text-slate-500'}`}>
                              {Number(date.slice(8))}
                            </span>
                          </div>
                          <div className="space-y-1">
                            {evs.slice(0, 3).map((e) => <Chip key={e.key} e={e} />)}
                            {evs.length > 3 && (
                              <button className="px-1 text-[11px] font-semibold text-brand-700 hover:underline" onClick={() => setDayOpen(date)}>
                                +{evs.length - 3} more
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      <Modal open={Boolean(dayOpen)} onClose={() => setDayOpen(null)} title={dayOpen ? formatDate(dayOpen) : ''} subtitle={`${dayEvents.length} events`} size="md">
        <div className="space-y-2">
          {dayEvents.map((e) => <Chip key={e.key} e={e} />)}
        </div>
      </Modal>

      <Modal
        open={Boolean(renewal)}
        onClose={() => setRenewal(null)}
        title={renewal?.name ?? ''}
        subtitle="Contract renewal"
        size="md"
        footer={
          renewal && (
            <Link to={`/contracts/${renewal.id}`} className="btn-primary">
              View contract
            </Link>
          )
        }
      >
        {renewal && (
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Vendor</dt><dd className="font-medium text-navy-900">{renewal.vendor}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Reference</dt><dd className="font-mono text-xs text-navy-900">{renewal.reference}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Renewal date</dt><dd className="font-medium text-navy-900">{formatDate(renewal.renewalDate)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Value</dt><dd className="font-medium text-navy-900">{formatCurrency(renewal.value, renewal.currency)}</dd></div>
            <div className="flex items-center justify-between"><dt className="text-slate-500">Status</dt><dd><ContractStatusBadge status={renewal.status} /></dd></div>
          </dl>
        )}
      </Modal>
      {mgr.element}
    </div>
  );
}
