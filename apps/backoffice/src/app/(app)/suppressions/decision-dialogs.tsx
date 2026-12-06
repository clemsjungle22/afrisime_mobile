'use client';

import { Trash2, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { TextArea } from '@/components/ui/form';
import { completeDeletionAction, rejectDeletionAction, type Result } from './actions';

/** Traiter une demande : supprimer le compte (après l'appel de confirmation) ou rejeter. */
export function DeletionDecision({
  id,
  phone,
  canDelete,
}: {
  id: string;
  phone: string;
  canDelete: boolean;
}) {
  return (
    <div className="flex justify-end gap-1">
      {canDelete ? (
        <Dialog
          title="Supprimer ce compte ?"
          description={`Appelez d’abord le ${phone} pour confirmer que la demande vient bien du titulaire. Le profil, les adresses et les photos d’identité seront effacés ; c’est irréversible.`}
          trigger={(open) => (
            <Button size="sm" variant="danger" onClick={open}>
              <Trash2 className="size-4" aria-hidden /> Supprimer
            </Button>
          )}
        >
          {(close) => (
            <NoteForm
              close={close}
              label="Confirmation"
              hint="Ex. identité confirmée par appel le 12/12 à 10 h."
              submitLabel="Supprimer le compte"
              danger
              action={(note) => completeDeletionAction(id, note)}
            />
          )}
        </Dialog>
      ) : null}
      <Dialog
        title="Rejeter cette demande ?"
        description="Le compte est conservé. Le motif reste dans l’historique."
        trigger={(open) => (
          <Button size="sm" variant="ghost" onClick={open}>
            <X className="size-4" aria-hidden /> Rejeter
          </Button>
        )}
      >
        {(close) => (
          <NoteForm
            close={close}
            label="Motif"
            hint="Ex. le titulaire du numéro ne confirme pas la demande."
            submitLabel="Rejeter la demande"
            action={(note) => rejectDeletionAction(id, note)}
          />
        )}
      </Dialog>
    </div>
  );
}

function NoteForm({
  close,
  label,
  hint,
  submitLabel,
  danger = false,
  action,
}: {
  close: () => void;
  label: string;
  hint: string;
  submitLabel: string;
  danger?: boolean;
  action: (note: string) => Promise<Result>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const note = String(new FormData(e.currentTarget).get('note') ?? '').trim();
    setError(null);
    start(async () => {
      const result = await action(note);
      if (!result.ok) return setError({ message: result.error, field: result.field });
      close();
      router.refresh();
    });
  };
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {error && error.field !== 'note' ? <Alert tone="danger">{error.message}</Alert> : null}
      <TextArea
        name="note"
        label={label}
        hint={hint}
        required
        minLength={3}
        maxLength={300}
        error={error?.field === 'note' ? error.message : undefined}
      />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={close} type="button">
          Retour
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} type="submit" loading={pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
