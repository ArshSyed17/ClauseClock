import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Activity, Contract, ContractInput, Obligation, ObligationInput, Settings } from '../types';
import * as obligationService from '../services/obligationService';
import * as contractService from '../services/contractService';
import * as activityService from '../services/activityService';
import * as settingsService from '../services/settingsService';
import { todayISO } from '../lib/dates';
import { useToast } from '../components/Toast';

interface DataState {
  loading: boolean;
  error: string | null;
  obligations: Obligation[];
  contracts: Contract[];
  activities: Activity[];
  settings: Settings | null;
  retry: () => Promise<void>;
  createObligation: (d: ObligationInput) => Promise<Obligation | null>;
  updateObligation: (id: string, d: Partial<ObligationInput>) => Promise<Obligation | null>;
  deleteObligation: (id: string) => Promise<boolean>;
  completeObligation: (id: string) => Promise<boolean>;
  createContract: (d: ContractInput) => Promise<Contract | null>;
  updateContract: (id: string, d: Partial<ContractInput>) => Promise<Contract | null>;
  deleteContract: (id: string) => Promise<boolean>;
  saveSettings: (d: Partial<Settings>) => Promise<boolean>;
  resetDemo: () => Promise<void>;
}

const Ctx = createContext<DataState | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [obligations, setObligations] = useState<Obligation[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);

  const refresh = useCallback(async () => {
    const [o, c, a, s] = await Promise.all([
      obligationService.getObligations(),
      contractService.getContracts(),
      activityService.getActivities(),
      settingsService.getSettings(),
    ]);
    const today = todayISO(s.timezone);
    setObligations(
      o.map((item) => ({
        ...item,
        status: obligationService.effectiveStatus(item, today),
      })),
    );
    setContracts(
      c.map((item) => ({
        ...item,
        status: contractService.effectiveContractStatus(item, today),
      })),
    );
    setActivities(a);
    setSettings(s);
    setError(null);
  }, []);

  const retry = useCallback(async () => {
    setLoading(true);
    try {
      await refresh();
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Failed to load workspace data';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [refresh, toast]);

  useEffect(() => {
    void retry();
  }, [retry]);

  const run = useCallback(
    async <T,>(fn: () => Promise<T>, success: string): Promise<T | null> => {
      try {
        const result = await fn();
        await refresh();
        toast.success(success);
        return result;
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Something went wrong');
        return null;
      }
    },
    [refresh, toast],
  );

  const value = useMemo<DataState>(
    () => ({
      loading,
      error,
      obligations,
      contracts,
      activities,
      settings,
      retry,
      createObligation: (d) => run(() => obligationService.createObligation(d), 'Obligation created'),
      updateObligation: (id, d) => run(() => obligationService.updateObligation(id, d), 'Obligation updated'),
      deleteObligation: async (id) =>
        (await run(() => obligationService.deleteObligation(id).then(() => true), 'Obligation deleted')) ?? false,
      completeObligation: async (id) =>
        (await run(() => obligationService.completeObligation(id).then(() => true), 'Marked as completed')) ?? false,
      createContract: (d) => run(() => contractService.createContract(d), 'Contract added'),
      updateContract: (id, d) => run(() => contractService.updateContract(id, d), 'Contract updated'),
      deleteContract: async (id) =>
        (await run(() => contractService.deleteContract(id).then(() => true), 'Contract deleted')) ?? false,
      saveSettings: async (d) => (await run(() => settingsService.updateSettings(d).then(() => true), 'Settings saved')) ?? false,
      resetDemo: async () => {
        setLoading(true);
        try {
          await settingsService.resetDemoData();
          await refresh();
          toast.success('Demo data reset');
        } catch (e) {
          toast.error(e instanceof Error ? e.message : 'Failed to reset demo data');
        } finally {
          setLoading(false);
        }
      },
    }),
    [loading, error, obligations, contracts, activities, settings, retry, run, refresh, toast],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData(): DataState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useData must be used within DataProvider');
  return v;
}
