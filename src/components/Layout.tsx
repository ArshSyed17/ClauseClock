import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  FileText,
  History,
  LayoutDashboard,
  Menu,
  RefreshCw,
  Settings as SettingsIcon,
  X,
} from 'lucide-react';
import { Avatar, SearchInput } from './ui';
import { useData } from '../hooks/DataContext';
import { daysBetween, todayISO } from '../lib/dates';

const NAV = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/obligations', label: 'Obligations', icon: ClipboardCheck },
  { to: '/contracts', label: 'Contracts', icon: FileText },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/activity', label: 'Activity Log', icon: History },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
];

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-900">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="8.5" stroke="#a78bfa" strokeWidth="2" />
          <path d="M12 7.5V12l3 2" stroke="#fff" strokeWidth="2" />
        </svg>
      </span>
      <span className={`text-[17px] font-bold tracking-tight ${light ? 'text-white' : 'text-navy-900'}`}>ClauseClock</span>
    </Link>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { settings } = useData();
  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-16 items-center border-b border-slate-100 px-5">
        <Logo />
      </div>
      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Main">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onNavigate}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-50 hover:text-navy-900'
              }`
            }
          >
            <Icon className="h-[18px] w-[18px]" />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-slate-100 p-3">
        <div className="rounded-lg bg-slate-50 px-3 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Workspace</p>
          <p className="text-sm font-semibold text-navy-900">{settings?.workspaceName ?? 'Acme Technologies'}</p>
        </div>
        <div className="mt-2 flex items-center gap-3 px-1 py-2">
          <Avatar name={settings?.profileName ?? 'Alex Morgan'} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-navy-900">{settings?.profileName ?? 'Alex Morgan'}</p>
            <p className="truncate text-xs text-slate-500">{settings?.profileRole ?? 'Administrator'}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

const TITLES: Record<string, string> = {
  '/': 'Overview',
  '/obligations': 'Obligations',
  '/contracts': 'Contracts',
  '/calendar': 'Calendar',
  '/activity': 'Activity Log',
  '/settings': 'Settings',
};

function useCrumbs(): { title: string; crumbs: { label: string; to?: string }[] } {
  const { pathname } = useLocation();
  const { contracts } = useData();
  if (pathname === '/') return { title: 'Overview', crumbs: [{ label: 'Home' }, { label: 'Overview' }] };
  const parts = pathname.split('/').filter(Boolean);
  const root = `/${parts[0]}`;
  const rootTitle = TITLES[root] ?? 'Page';
  if (parts[1]) {
    const c = contracts.find((x) => x.id === parts[1]);
    const name = c?.name ?? 'Details';
    return { title: name, crumbs: [{ label: 'Home', to: '/' }, { label: rootTitle, to: root }, { label: name }] };
  }
  return { title: rootTitle, crumbs: [{ label: 'Home', to: '/' }, { label: rootTitle }] };
}

const DISMISSED_KEY = 'clauseclock:dismissed-alerts';

function readDismissed(): string[] {
  try {
    const raw = localStorage.getItem(DISMISSED_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function Header({ onMenu }: { onMenu: () => void }) {
  const { title, crumbs } = useCrumbs();
  const { obligations, contracts, activities, settings } = useData();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState<string[]>(readDismissed);

  const today = todayISO(settings?.timezone);
  const prefs = settings?.notifications;
  const leadDays = prefs?.reminderLeadDays ?? 7;

  const rawAlerts = [
    ...(prefs?.overdue !== false
      ? obligations
          .filter((o) => o.status === 'Overdue')
          .map((o) => ({ id: `ov-${o.id}-${o.dueDate}`, text: `${o.title} is overdue`, tone: 'bg-rose-500', to: '/obligations' }))
      : []),
    ...(prefs?.dueSoon !== false
      ? obligations
          .filter((o) => {
            if (o.status === 'Completed' || o.status === 'Overdue') return false;
            const d = daysBetween(today, o.dueDate);
            return d >= 0 && d <= leadDays;
          })
          .map((o) => ({ id: `due-${o.id}-${o.dueDate}`, text: `${o.title} is due soon`, tone: 'bg-amber-500', to: '/obligations' }))
      : []),
    ...(prefs?.renewals !== false
      ? contracts
          .filter((c) => {
            if (c.status === 'Expired' || c.status === 'Draft') return false;
            const d = daysBetween(today, c.renewalDate);
            return c.status === 'Expiring Soon' || (d >= 0 && d <= Math.max(leadDays, 30));
          })
          .map((c) => ({
            id: `ren-${c.id}-${c.renewalDate}`,
            text: `${c.name} renews in ${Math.max(0, daysBetween(today, c.renewalDate))} days`,
            tone: 'bg-brand-500',
            to: `/contracts/${c.id}`,
          }))
      : []),
    ...(prefs?.mcpActivity
      ? activities
          .filter((a) => a.source === 'Claude via MCP')
          .slice(0, 3)
          .map((a) => ({ id: `mcp-${a.id}`, text: `Claude: ${a.description}`, tone: 'bg-brand-600', to: '/activity' }))
      : []),
  ];

  const dedupedAlerts = Array.from(new Map(rawAlerts.map((a) => [a.id, a])).values());
  const alerts = dedupedAlerts.filter((a) => !dismissed.includes(a.id)).slice(0, 8);

  const dismissAlerts = (ids: string[]) => {
    const activeIds = new Set(dedupedAlerts.map((a) => a.id));
    const next = Array.from(new Set([...dismissed.filter((id) => activeIds.has(id)), ...ids]));
    setDismissed(next);
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    } catch {
      /* ignore storage errors */
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/obligations${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
        <button className="btn-icon lg:hidden" onClick={onMenu} aria-label="Open menu">
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <nav aria-label="Breadcrumb" className="hidden items-center gap-1 text-xs text-slate-400 sm:flex">
            {crumbs.map((c, i) => (
              <span key={i} className="flex items-center gap-1">
                {i > 0 && <ChevronRight className="h-3 w-3" />}
                {c.to ? (
                  <Link to={c.to} className="hover:text-navy-800">
                    {c.label}
                  </Link>
                ) : (
                  <span className="text-slate-500">{c.label}</span>
                )}
              </span>
            ))}
          </nav>
          <h1 className="truncate text-lg font-semibold leading-tight text-navy-900">{title}</h1>
        </div>
        <form onSubmit={submit} className="hidden w-72 md:block">
          <SearchInput value={q} onChange={setQ} placeholder="Search obligations…" />
        </form>
        <div className="relative">
          <button className="btn-icon relative" aria-label="Notifications" onClick={() => setOpen((v) => !v)}>
            <Bell className="h-[18px] w-[18px]" />
            {alerts.length > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />}
          </button>
          {open && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
              <div className="absolute right-0 z-50 mt-2 w-80 max-w-[85vw] rounded-xl border border-slate-200 bg-white shadow-pop">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <span className="text-sm font-semibold text-navy-900">Notifications</span>
                  {alerts.length > 0 && (
                    <button
                      type="button"
                      className="text-xs font-medium text-brand-700 hover:underline"
                      onClick={() => dismissAlerts(alerts.map((a) => a.id))}
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                {alerts.length === 0 ? (
                  <p className="px-4 py-6 text-center text-sm text-slate-500">You're all caught up.</p>
                ) : (
                  <ul className="max-h-80 divide-y divide-slate-50 overflow-y-auto">
                    {alerts.map((a) => (
                      <li key={a.id} className="flex items-start gap-2 pr-2 hover:bg-slate-50">
                        <button
                          className="flex flex-1 items-start gap-3 py-3 pl-4 text-left text-sm text-navy-800"
                          onClick={() => {
                            dismissAlerts([a.id]);
                            setOpen(false);
                            navigate(a.to);
                          }}
                        >
                          <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${a.tone}`} />
                          <span>{a.text}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Dismiss ${a.text}`}
                          title="Dismiss"
                          className="mt-2.5 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                          onClick={() => dismissAlerts([a.id])}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
        <Avatar name={settings?.profileName ?? 'Alex Morgan'} />
      </div>
    </header>
  );
}

export function Layout(): ReactNode {
  const [mobile, setMobile] = useState(false);
  const { pathname } = useLocation();
  const { error, loading, retry } = useData();
  useEffect(() => setMobile(false), [pathname]);

  return (
    <div className="min-h-full">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-slate-200 lg:block">
        <Sidebar />
      </aside>
      {mobile && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/40" onClick={() => setMobile(false)} />
          <div className="absolute inset-y-0 left-0 w-72 shadow-pop">
            <button className="btn-icon absolute right-2 top-4 z-10" onClick={() => setMobile(false)} aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
            <Sidebar onNavigate={() => setMobile(false)} />
          </div>
        </div>
      )}
      <div className="lg:pl-64">
        <Header onMenu={() => setMobile(true)} />
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">
          {error && (
            <div role="alert" className="mb-5 flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div>
                  <p className="font-semibold">Unable to connect to ClauseClock API</p>
                  <p className="text-xs text-rose-700">{error}</p>
                </div>
              </div>
              <button
                type="button"
                className="btn-secondary shrink-0 !py-1.5 !text-xs"
                disabled={loading}
                onClick={() => void retry()}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                Retry
              </button>
            </div>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
