import { useState, type ReactNode } from 'react';
import { ObligationForm } from '../components/ObligationForm';
import { ObligationDetail } from '../components/ObligationDetail';
import { ConfirmDialog } from '../components/Modal';
import { useData } from './DataContext';
import type { Obligation } from '../types';

/**
 * Wires the obligation form, detail drawer and confirmation dialogs to the data layer
 * so any page can offer full create / view / edit / complete / delete behaviour.
 */
export function useObligationManager() {
  const data = useData();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Obligation | null>(null);
  const [viewing, setViewing] = useState<Obligation | null>(null);
  const [deleting, setDeleting] = useState<Obligation | null>(null);
  const [completing, setCompleting] = useState<Obligation | null>(null);
  const [busy, setBusy] = useState(false);

  const [defaultContractId, setDefaultContractId] = useState<string | undefined>();
  const openCreate = (contractId?: unknown) => {
    setEditing(null);
    setDefaultContractId(typeof contractId === 'string' ? contractId : undefined);
    setFormOpen(true);
  };
  const openEdit = (o: Obligation) => {
    setViewing(null);
    setEditing(o);
    setFormOpen(true);
  };

  const element: ReactNode = (
    <>
      <ObligationForm
        open={formOpen}
        contracts={data.contracts}
        obligation={editing}
        defaultContractId={defaultContractId}
        onClose={() => setFormOpen(false)}
        onSubmit={async (values) => {
          const ok = editing ? await data.updateObligation(editing.id, values) : await data.createObligation(values);
          if (ok) setFormOpen(false);
        }}
      />
      <ObligationDetail
        obligation={viewing}
        contract={data.contracts.find((c) => c.id === viewing?.contractId)}
        timeZone={data.settings?.timezone}
        onClose={() => setViewing(null)}
        onEdit={openEdit}
        onDelete={(o) => {
          setViewing(null);
          setDeleting(o);
        }}
        onComplete={(o) => {
          setViewing(null);
          setCompleting(o);
        }}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        busy={busy}
        title="Delete obligation?"
        message={`"${deleting?.title ?? ''}" will be permanently removed. This action cannot be undone.`}
        confirmLabel="Delete"
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          setBusy(true);
          await data.deleteObligation(deleting.id);
          setBusy(false);
          setDeleting(null);
        }}
      />
      <ConfirmDialog
        open={Boolean(completing)}
        busy={busy}
        tone="primary"
        title="Mark as completed?"
        message={`Confirm that "${completing?.title ?? ''}" has been fulfilled.`}
        confirmLabel="Mark completed"
        onCancel={() => setCompleting(null)}
        onConfirm={async () => {
          if (!completing) return;
          setBusy(true);
          await data.completeObligation(completing.id);
          setBusy(false);
          setCompleting(null);
        }}
      />
    </>
  );

  return {
    element,
    openCreate,
    openEdit,
    view: setViewing,
    askDelete: setDeleting,
    askComplete: setCompleting,
  };
}
