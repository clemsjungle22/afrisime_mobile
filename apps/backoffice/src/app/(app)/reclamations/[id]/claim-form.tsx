'use client';

import { type AdminClaimDetail, CLAIM_STATUS_LABELS, ClaimStatus } from '@afrisime/shared';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/card';
import { SelectInput, TextArea } from '@/components/ui/form';
import { updateClaimAction } from './actions';

const OPTIONS = ClaimStatus.options.map((s) => [s, CLAIM_STATUS_LABELS[s]] as const);

/** Traitement : statut et réponse montrée au client (obligatoire pour clore). */
export function ClaimForm({ claim }: { claim: AdminClaimDetail }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<ClaimStatus>(
    claim.status === 'open' ? 'in_progress' : claim.status,
  );
  const [response, setResponse] = useState(claim.response ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const closing = status === 'resolved' || status === 'rejected';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    start(async () => {
      const result = await updateClaimAction(claim.id, {
        status,
        response: response.trim() || undefined,
      });
      if (!result.ok) return setError(result.error);
      setSaved(true);
      router.refresh();
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 px-5 py-4">
      <SelectInput
        name="status"
        label="Statut"
        options={OPTIONS}
        value={status}
        onChange={(e) => setStatus(e.target.value as ClaimStatus)}
      />
      <TextArea
        name="response"
        label="Réponse au client"
        hint={
          closing
            ? 'Obligatoire pour clore : le client la lit dans l’app.'
            : 'Facultative : le client est prévenu du changement de statut.'
        }
        rows={4}
        maxLength={1000}
        value={response}
        onChange={(e) => setResponse(e.target.value)}
        placeholder="Exemple : un sac neuf vous attend à l’agence, présentez votre code de retrait."
      />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {saved && !error ? <Alert tone="success">Enregistré : le client est prévenu.</Alert> : null}
      <div>
        <Button type="submit" loading={pending}>
          Enregistrer et prévenir le client
        </Button>
      </div>
    </form>
  );
}
