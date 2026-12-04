'use client';

import { formatFCFA } from '@afrisime/shared';
import { Gift, Minus, Plus, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { TextArea, TextInput } from '@/components/ui/form';
import { adjustPointsAction, cancelReferralAction, type Result, rewardReferralAction } from './actions';

/** Formulaire commun : envoi, erreur, fermeture et rafraîchissement après réussite. */
function useSubmit(close: () => void) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const submit = (action: () => Promise<Result>) => {
    setError(null);
    start(async () => {
      const result = await action();
      if (!result.ok) return setError({ message: result.error, field: result.field });
      close();
      router.refresh();
    });
  };
  return { pending, error, submit };
}

/** Actions sur un parrainage en attente : verser tout de suite, ou annuler (motif). */
export function ReferralActions({
  id,
  referrerReward,
  refereeReward,
}: {
  id: string;
  referrerReward: number;
  refereeReward: number;
}) {
  return (
    <div className="flex justify-end gap-1">
      <Dialog
        title="Verser les récompenses maintenant ?"
        description={`Sans attendre la commande du filleul : ${formatFCFA(refereeReward)} d’avoir pour le filleul et ${formatFCFA(referrerReward)} pour le parrain (selon les réglages actuels et le plafond annuel).`}
        trigger={(open) => (
          <Button size="sm" variant="secondary" onClick={open}>
            <Gift className="size-4" aria-hidden /> Récompenser
          </Button>
        )}
      >
        {(close) => <RewardForm id={id} close={close} />}
      </Dialog>
      <Dialog
        title="Annuler ce parrainage ?"
        description="Aucune récompense ne sera versée, même après la commande du filleul."
        trigger={(open) => (
          <Button size="sm" variant="ghost" onClick={open} className="text-danger hover:bg-danger-50 hover:text-danger">
            <X className="size-4" aria-hidden /> Annuler
          </Button>
        )}
      >
        {(close) => <CancelForm id={id} close={close} />}
      </Dialog>
    </div>
  );
}

function RewardForm({ id, close }: { id: string; close: () => void }) {
  const { pending, error, submit } = useSubmit(close);
  return (
    <div className="flex flex-col gap-4">
      {error ? <Alert tone="danger">{error.message}</Alert> : null}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={close} type="button">
          Retour
        </Button>
        <Button loading={pending} onClick={() => submit(() => rewardReferralAction(id))}>
          Verser les récompenses
        </Button>
      </div>
    </div>
  );
}

function CancelForm({ id, close }: { id: string; close: () => void }) {
  const { pending, error, submit } = useSubmit(close);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const reason = String(new FormData(e.currentTarget).get('reason') ?? '').trim();
    submit(() => cancelReferralAction(id, reason));
  };
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {error && error.field !== 'reason' ? <Alert tone="danger">{error.message}</Alert> : null}
      <TextArea
        name="reason"
        label="Motif"
        hint="Gardé dans l’historique (non montré au client)."
        required
        minLength={3}
        maxLength={300}
        error={error?.field === 'reason' ? error.message : undefined}
      />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={close} type="button">
          Retour
        </Button>
        <Button variant="danger" type="submit" loading={pending}>
          Annuler le parrainage
        </Button>
      </div>
    </form>
  );
}

/** Ajouter ou retirer des points à un client (motif obligatoire). */
export function AdjustPointsDialog({ customerId, balance }: { customerId: string; balance: number }) {
  return (
    <Dialog
      title="Ajuster les points"
      description={`Solde actuel : ${balance.toLocaleString('fr-FR')} point${balance > 1 ? 's' : ''}. Les points ajoutés suivent la durée de validité du programme.`}
      trigger={(open) => (
        <Button size="sm" variant="secondary" onClick={open}>
          Ajuster
        </Button>
      )}
    >
      {(close) => <AdjustForm customerId={customerId} close={close} />}
    </Dialog>
  );
}

function AdjustForm({ customerId, close }: { customerId: string; close: () => void }) {
  const { pending, error, submit } = useSubmit(close);
  const [sign, setSign] = useState<1 | -1>(1);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const points = Number(String(f.get('points') ?? '0').replace(/\s/g, '')) * sign;
    const reason = String(f.get('reason') ?? '').trim();
    submit(() => adjustPointsAction(customerId, { points, reason }));
  };
  const fieldError = (name: string) => (error?.field === name ? error.message : undefined);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {error && !['points', 'reason'].includes(error.field ?? '') ? <Alert tone="danger">{error.message}</Alert> : null}
      <div className="flex gap-2" role="radiogroup" aria-label="Sens de l’ajustement">
        <Button type="button" variant={sign === 1 ? 'primary' : 'secondary'} onClick={() => setSign(1)} aria-pressed={sign === 1}>
          <Plus className="size-4" aria-hidden /> Ajouter
        </Button>
        <Button type="button" variant={sign === -1 ? 'primary' : 'secondary'} onClick={() => setSign(-1)} aria-pressed={sign === -1}>
          <Minus className="size-4" aria-hidden /> Retirer
        </Button>
      </div>
      <TextInput name="points" label="Nombre de points" type="number" min={1} required suffix="pts" error={fieldError('points')} />
      <TextInput
        name="reason"
        label="Motif"
        hint="Ex. geste commercial, correction d’une erreur."
        required
        minLength={3}
        maxLength={200}
        error={fieldError('reason')}
      />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={close} type="button">
          Retour
        </Button>
        <Button type="submit" loading={pending}>
          {sign === 1 ? 'Ajouter les points' : 'Retirer les points'}
        </Button>
      </div>
    </form>
  );
}
