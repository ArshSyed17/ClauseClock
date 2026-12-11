import { useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle, Loader2, Plug } from 'lucide-react';
import { useData } from '../hooks/DataContext';
import { Avatar, EmptyState, Field, Skeleton } from '../components/ui';
import { ConfirmDialog } from '../components/Modal';
import { isApiMode } from '../services/apiClient';
import { MCP_ACTION_SPECS } from '../services/mcpContract';
import type { Settings } from '../types';

function Section({ title, description, children, footer }: { title: string; description: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <section className="card overflow-hidden">
      <div className="border-b border-slate-100 px-5 py-4">
        <h3 className="text-base font-semibold text-navy-900">{title}</h3>
        <p className="text-sm text-slate-500">{description}</p>
      </div>
      <div className="p-5">{children}</div>
      {footer && <div className="flex justify-end border-t border-slate-100 bg-slate-50/60 px-5 py-3">{footer}</div>}
    </section>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div>
        <p className="text-sm font-medium text-navy-900">{label}</p>
        <p className="text-xs text-slate-500">{hint}</p>
      </div>
      <button
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${checked ? 'bg-brand-600' : 'bg-slate-300'}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
      </button>
    </div>
  );
}

export default function SettingsPage() {
  const { settings, loading, error, retry, saveSettings, resetDemo } = useData();
  const [draft, setDraft] = useState<Settings | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const apiMode = isApiMode();

  useEffect(() => {
    if (settings) setDraft(settings);
  }, [settings]);

  if (loading) {
    return (
      <div className="space-y-5">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-48 w-full" />)}
      </div>
    );
  }

  if (!draft) {
    return (
      <div className="card">
        <EmptyState
          icon={<AlertTriangle className="h-5 w-5" />}
          title="Unable to load settings"
          message={error ?? 'Workspace settings could not be loaded from the server.'}
          action={
            <button type="button" className="btn-primary" onClick={() => void retry()}>
              Retry
            </button>
          }
        />
      </div>
    );
  }

  const patch = (p: Partial<Settings>) => setDraft((d) => (d ? { ...d, ...p } : d));
  const save = async (section: string, data: Partial<Settings>, validate?: () => Record<string, string>) => {
    const errs = validate?.() ?? {};
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(section);
    await saveSettings(data);
    setSaving(null);
  };
  const SaveBtn = ({ section, onClick }: { section: string; onClick: () => void }) => (
    <button className="btn-primary" onClick={onClick} disabled={saving === section}>
      {saving === section && <Loader2 className="h-4 w-4 animate-spin" />} Save changes
    </button>
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-navy-900">Settings</h2>
        <p className="mt-1 text-sm text-slate-500">Manage your workspace, profile and preferences.</p>
      </div>

      <Section
        title="Workspace details"
        description="Shown to everyone in your organisation."
        footer={
          <SaveBtn
            section="workspace"
            onClick={() =>
              save('workspace', { workspaceName: draft.workspaceName, industry: draft.industry, timezone: draft.timezone, fiscalYearStart: draft.fiscalYearStart }, (): Record<string, string> =>
                draft.workspaceName.trim() ? {} : { workspaceName: 'Workspace name is required' },
              )
            }
          />
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Workspace name" required error={errors.workspaceName}>
            <input className={`input ${errors.workspaceName ? 'input-error' : ''}`} value={draft.workspaceName} onChange={(e) => patch({ workspaceName: e.target.value })} />
          </Field>
          <Field label="Industry">
            <input className="input" value={draft.industry} onChange={(e) => patch({ industry: e.target.value })} />
          </Field>
          <Field label="Time zone">
            <select className="input" value={draft.timezone} onChange={(e) => patch({ timezone: e.target.value })}>
              {['America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Europe/London', 'Europe/Berlin', 'Asia/Kolkata', 'Asia/Singapore', 'Australia/Sydney'].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Field>
          <Field label="Fiscal year starts">
            <select className="input" value={draft.fiscalYearStart} onChange={(e) => patch({ fiscalYearStart: e.target.value })}>
              {['January', 'April', 'July', 'October'].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </Field>
        </div>
      </Section>

      <Section
        title="User profile"
        description="Your personal information."
        footer={
          <SaveBtn
            section="profile"
            onClick={() =>
              save('profile', { profileName: draft.profileName, profileEmail: draft.profileEmail, profileTitle: draft.profileTitle }, () => {
                const e: Record<string, string> = {};
                if (!draft.profileName.trim()) e.profileName = 'Name is required';
                if (!/^\S+@\S+\.\S+$/.test(draft.profileEmail)) e.profileEmail = 'Enter a valid email address';
                return e;
              })
            }
          />
        }
      >
        <div className="mb-5 flex items-center gap-4">
          <Avatar name={draft.profileName || 'A M'} size="lg" />
          <div>
            <p className="text-sm font-semibold text-navy-900">{draft.profileName}</p>
            <p className="text-xs text-slate-500">{draft.profileRole}</p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" required error={errors.profileName}>
            <input className={`input ${errors.profileName ? 'input-error' : ''}`} value={draft.profileName} onChange={(e) => patch({ profileName: e.target.value })} />
          </Field>
          <Field label="Email" required error={errors.profileEmail}>
            <input type="email" className={`input ${errors.profileEmail ? 'input-error' : ''}`} value={draft.profileEmail} onChange={(e) => patch({ profileEmail: e.target.value })} />
          </Field>
          <Field label="Job title">
            <input className="input" value={draft.profileTitle} onChange={(e) => patch({ profileTitle: e.target.value })} />
          </Field>
          <Field label="Role" hint="Managed by workspace administrators">
            <input className="input" value={draft.profileRole} disabled />
          </Field>
        </div>
      </Section>

      <Section
        title="Notification preferences"
        description="Choose which alerts you receive."
        footer={<SaveBtn section="notifications" onClick={() => save('notifications', { notifications: draft.notifications })} />}
      >
        <div className="divide-y divide-slate-100">
          {(
            [
              ['emailDigest', 'Weekly email digest', 'A summary of upcoming and overdue obligations.'],
              ['dueSoon', 'Due soon alerts', 'Notify when an obligation is approaching its due date.'],
              ['overdue', 'Overdue alerts', 'Notify immediately when an obligation becomes overdue.'],
              ['renewals', 'Renewal reminders', 'Notify before contracts reach their renewal date.'],
              ['mcpActivity', 'Claude activity', 'Notify when records are created or changed through MCP.'],
            ] as const
          ).map(([key, label, hint]) => (
            <Toggle
              key={key}
              label={label}
              hint={hint}
              checked={draft.notifications[key]}
              onChange={(v) => patch({ notifications: { ...draft.notifications, [key]: v } })}
            />
          ))}
        </div>
        <div className="mt-4 max-w-xs">
          <Field label="Default reminder lead time">
            <select
              className="input"
              value={draft.notifications.reminderLeadDays}
              onChange={(e) => patch({ notifications: { ...draft.notifications, reminderLeadDays: Number(e.target.value) } })}
            >
              {[1, 3, 7, 14, 30].map((d) => (
                <option key={d} value={d}>{d} day{d > 1 ? 's' : ''} before</option>
              ))}
            </select>
          </Field>
        </div>
      </Section>

      <Section title="Claude integration (MCP)" description="Records created by Claude are labelled “Created via Claude”.">
        <div className="mb-4 flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 text-slate-500">
            <Plug className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-navy-900">Not connected</p>
            <p className="text-xs text-slate-500">The MCP server and backend API have not been set up yet. No data is received from Claude in this prototype.</p>
          </div>
        </div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Prepared actions</p>
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {MCP_ACTION_SPECS.map((s) => (
            <li key={s.action} className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="font-mono text-xs font-semibold text-navy-900">{s.action}</span>
              <span className="text-xs text-slate-500">{s.description}</span>
              <span className="font-mono text-[11px] text-slate-400">{s.endpoint}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Account settings" description="Security and data management.">
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-navy-900">Reset demo data</p>
              <p className="text-xs text-slate-500">
                {apiMode
                  ? 'Only available in local demonstration mode when VITE_API_BASE_URL is not configured.'
                  : 'Clears everything stored in this browser and restores the seeded sample records.'}
              </p>
            </div>
            <button
              className="btn-secondary !text-rose-600"
              disabled={apiMode}
              onClick={() => setConfirmReset(true)}
            >
              Reset demo data
            </button>
          </div>
        </div>
      </Section>

      <ConfirmDialog
        open={confirmReset}
        title="Reset demo data?"
        message="All obligations, contracts, activity and settings stored in this browser will be replaced with the original sample data."
        confirmLabel="Reset"
        onCancel={() => setConfirmReset(false)}
        onConfirm={async () => {
          await resetDemo();
          setConfirmReset(false);
        }}
      />
    </div>
  );
}
