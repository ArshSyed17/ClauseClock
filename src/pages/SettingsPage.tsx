import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, Check, CheckCircle2, Copy, Loader2, Plug, RefreshCw } from 'lucide-react';
import { useData } from '../hooks/DataContext';
import { useToast } from '../components/Toast';
import { Avatar, EmptyState, Field, Skeleton } from '../components/ui';
import { ConfirmDialog } from '../components/Modal';
import { getMcpServerUrl, isApiMode } from '../services/apiClient';
import { MCP_ACTION_SPECS } from '../services/mcpContract';
import type { Settings } from '../types';

const FALLBACK_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

interface McpHealthResponse {
  status: string;
  transport?: string;
  endpoint?: string;
  authMode?: string;
  backend?: string;
  backendDatabase?: string;
}

type McpProbeState =
  | { state: 'not_configured'; reason: string }
  | { state: 'checking' }
  | { state: 'unavailable'; endpoint: string; reason: string }
  | { state: 'configured'; endpoint: string; authMode: string; transport: string };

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
  const { settings, activities, loading, error, retry, saveSettings, resetDemo } = useData();
  const toast = useToast();
  const [draft, setDraft] = useState<Settings | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [copiedEndpoint, setCopiedEndpoint] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const apiMode = isApiMode();
  const mcpServerUrl = getMcpServerUrl();
  const isLocalhostMcpInProd =
    import.meta.env.PROD && /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(mcpServerUrl);

  const [mcpStatus, setMcpStatus] = useState<McpProbeState>(() => {
    if (!apiMode) {
      return {
        state: 'not_configured',
        reason: 'Running in local demonstration mode. Configure VITE_API_BASE_URL and VITE_MCP_SERVER_URL to connect the backend and MCP server.',
      };
    }
    if (!mcpServerUrl) {
      return {
        state: 'not_configured',
        reason: 'VITE_MCP_SERVER_URL is not configured in the frontend environment. Deploy mcp-server and configure your Claude client with its public /mcp endpoint.',
      };
    }
    return { state: 'checking' };
  });

  const probeMcp = useCallback(async () => {
    if (!apiMode || !mcpServerUrl) return;
    setMcpStatus({ state: 'checking' });
    const endpoint = `${mcpServerUrl}/mcp`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch(`${mcpServerUrl}/health`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) {
        setMcpStatus({
          state: 'unavailable',
          endpoint,
          reason: `MCP health endpoint returned HTTP ${res.status}.`,
        });
        return;
      }
      const data = (await res.json()) as McpHealthResponse;
      if (data.status !== 'ok' || data.backend !== 'reachable') {
        setMcpStatus({
          state: 'unavailable',
          endpoint,
          reason: 'MCP server is reachable, but its connection to the ClauseClock backend API is unavailable.',
        });
        return;
      }
      setMcpStatus({
        state: 'configured',
        endpoint,
        authMode: data.authMode ?? 'none',
        transport: data.transport ?? 'streamable-http',
      });
    } catch {
      setMcpStatus({
        state: 'unavailable',
        endpoint,
        reason: 'Could not reach the MCP server health endpoint. Verify that mcp-server is running and CORS allows this origin.',
      });
    } finally {
      clearTimeout(timer);
    }
  }, [apiMode, mcpServerUrl]);

  useEffect(() => {
    void probeMcp();
  }, [probeMcp]);

  const timezones = useMemo(() => {
    let list: string[];
    try {
      const supported = (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone');
      list = supported && supported.length > 0 ? supported : FALLBACK_TIMEZONES;
    } catch {
      list = FALLBACK_TIMEZONES;
    }
    return Array.from(new Set([...(draft?.timezone ? [draft.timezone] : []), ...list]));
  }, [draft?.timezone]);

  const mcpActivityCount = useMemo(
    () => activities.filter((a) => a.source === 'Claude via MCP').length,
    [activities],
  );

  const copyEndpoint = async (endpoint: string) => {
    try {
      await navigator.clipboard.writeText(endpoint);
      setCopiedEndpoint(true);
      toast.success('MCP endpoint copied');
      setTimeout(() => setCopiedEndpoint(false), 2000);
    } catch {
      toast.error('Could not copy to clipboard');
    }
  };

  const authSummary = (authMode: string) => {
    if (authMode === 'oauth2.1') {
      return 'OAuth 2.1 (PKCE) is active. Add this HTTPS endpoint in Claude Connectors and approve with your admin passcode.';
    }
    if (authMode === 'bearer') {
      return 'Bearer token authentication is active. Configure Claude Desktop (mcp-remote) with your client Authorization Bearer token.';
    }
    return 'Local development mode (no client authentication). Configure OAuth 2.1 or a client Bearer token before public deployment.';
  };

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
              {timezones.map((t) => (
                <option key={t} value={t}>{t}</option>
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
        description="Control in-app header alerts and reminder lead time. Automated email delivery is not enabled in this release."
        footer={<SaveBtn section="notifications" onClick={() => save('notifications', { notifications: draft.notifications })} />}
      >
        <div className="divide-y divide-slate-100">
          {(
            [
              ['emailDigest', 'Weekly email digest', 'Saved preference only — automated email delivery is not enabled yet.'],
              ['dueSoon', 'Due soon alerts', 'Show in-app alerts when an obligation is within your reminder lead time.'],
              ['overdue', 'Overdue alerts', 'Show in-app alerts for overdue obligations.'],
              ['renewals', 'Renewal reminders', 'Show in-app alerts before contracts reach their renewal date.'],
              ['mcpActivity', 'Claude activity', 'Show recent Claude via MCP changes in your notification bell.'],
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

      <Section title="Claude integration (MCP)" description="External Claude clients interact with ClauseClock over Streamable HTTP MCP. Records created through MCP are labelled “Created via Claude”.">
        <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3.5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <span
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                  mcpStatus.state === 'configured'
                    ? 'bg-brand-100 text-brand-700'
                    : mcpStatus.state === 'unavailable'
                      ? 'bg-rose-100 text-rose-600'
                      : 'bg-slate-200 text-slate-500'
                }`}
              >
                {mcpStatus.state === 'checking' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : mcpStatus.state === 'configured' ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : mcpStatus.state === 'unavailable' ? (
                  <AlertTriangle className="h-4 w-4" />
                ) : (
                  <Plug className="h-4 w-4" />
                )}
              </span>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-navy-900">
                  {mcpStatus.state === 'checking'
                    ? 'Checking MCP server status…'
                    : mcpStatus.state === 'configured'
                      ? 'Configured (ready for Claude)'
                      : mcpStatus.state === 'unavailable'
                        ? 'Service unavailable'
                        : 'Not configured'}
                </p>
                {mcpStatus.state === 'configured' ? (
                  <div className="space-y-2 text-xs text-slate-600">
                    <p>
                      MCP server is healthy and connected to the backend API (transport:{' '}
                      <span className="font-mono">{mcpStatus.transport}</span>, auth:{' '}
                      <span className="font-mono">{mcpStatus.authMode}</span>).
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="break-all rounded border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-navy-900">
                        {mcpStatus.endpoint}
                      </code>
                      <button
                        type="button"
                        className="btn-secondary !px-2.5 !py-1 !text-xs"
                        onClick={() => void copyEndpoint(mcpStatus.endpoint)}
                      >
                        {copiedEndpoint ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedEndpoint ? 'Copied' : 'Copy endpoint'}
                      </button>
                    </div>
                    <p>{authSummary(mcpStatus.authMode)}</p>
                    {isLocalhostMcpInProd && (
                      <p className="font-medium text-amber-700">
                        Localhost MCP URL detected in a production build. Update VITE_MCP_SERVER_URL to your public HTTPS MCP endpoint.
                      </p>
                    )}
                    <p className="text-slate-500">
                      {mcpActivityCount > 0
                        ? `${mcpActivityCount} verified Claude via MCP activity ${mcpActivityCount === 1 ? 'entry' : 'entries'} recorded in this workspace.`
                        : 'No Claude via MCP activity recorded in this workspace yet.'}
                    </p>
                  </div>
                ) : mcpStatus.state === 'unavailable' ? (
                  <div className="space-y-1 text-xs text-slate-600">
                    <p>{mcpStatus.reason}</p>
                    <p className="break-all font-mono text-[11px] text-slate-500">Endpoint: {mcpStatus.endpoint}</p>
                  </div>
                ) : mcpStatus.state === 'not_configured' ? (
                  <p className="text-xs text-slate-600">{mcpStatus.reason}</p>
                ) : (
                  <p className="text-xs text-slate-500">Probing MCP service health endpoint…</p>
                )}
              </div>
            </div>
            {apiMode && mcpServerUrl && (
              <button
                type="button"
                className="btn-secondary shrink-0 !py-1.5 !text-xs"
                disabled={mcpStatus.state === 'checking'}
                onClick={() => void probeMcp()}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${mcpStatus.state === 'checking' ? 'animate-spin' : ''}`} />
                Check status
              </button>
            )}
          </div>
        </div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Prepared MCP tools</p>
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {MCP_ACTION_SPECS.map((s) => (
            <li key={s.action} className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="font-mono text-xs font-semibold text-navy-900">{s.action}</span>
              <span className="text-xs text-slate-500">{s.description}</span>
              <span className="break-all font-mono text-[11px] text-slate-400">{s.endpoint}</span>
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
