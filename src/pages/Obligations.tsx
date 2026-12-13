import { useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useData } from '../hooks/DataContext';
import { useObligationManager } from '../hooks/useObligationManager';
import { ObligationsTable } from '../components/ObligationsTable';
import { todayISO } from '../lib/dates';

export default function Obligations() {
  const { obligations, contracts, settings, loading } = useData();
  const mgr = useObligationManager();
  const [params] = useSearchParams();
  const today = todayISO(settings?.timezone);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy-900">Obligations</h2>
          <p className="mt-1 text-sm text-slate-500">Every commitment, deadline and requirement across your contracts.</p>
        </div>
        <button className="btn-primary self-start" onClick={mgr.openCreate}>
          <Plus className="h-4 w-4" /> New obligation
        </button>
      </div>
      <div className="card overflow-hidden">
        <ObligationsTable
          obligations={obligations}
          contracts={contracts}
          loading={loading}
          pageSize={10}
          today={today}
          initialQuery={params.get('q') ?? ''}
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
      </div>
      {mgr.element}
    </div>
  );
}
