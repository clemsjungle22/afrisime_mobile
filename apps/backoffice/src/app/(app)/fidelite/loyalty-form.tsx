'use client';

import { formatFCFA, type LoyaltySettings, pointsFor } from '@afrisime/shared';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Alert, Card, CardHeader } from '@/components/ui/card';
import { Checkbox, TextInput } from '@/components/ui/form';
import { saveLoyaltyAction } from './actions';

const num = (v: string) => (v.trim() === '' ? 0 : Number(v.replace(/\s/g, '')));

/** Réglages du programme : modifiables par l'administrateur, en lecture seule pour le reste de l'équipe. */
export function LoyaltyForm({ settings, canEdit }: { settings: LoyaltySettings; canEdit: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [saved, setSaved] = useState(false);
  const [v, setV] = useState({
    pointsPerStep: String(settings.pointsPerStep),
    stepAmount: String(settings.stepAmount),
    pointValue: String(settings.pointValue),
    minRedeemPoints: String(settings.minRedeemPoints),
  });

  const field = (name: keyof typeof v) => ({
    name,
    value: v[name],
    onChange: (e: { target: { value: string } }) => setV((x) => ({ ...x, [name]: e.target.value })),
  });
  const fieldError = (name: string) => (error?.field === name ? error.message : undefined);
  const disabled = !canEdit || pending;

  // Exemple chiffré : une commande de 25 000 F.
  const example = { pointsPerStep: num(v.pointsPerStep), stepAmount: num(v.stepAmount) };
  const earned = example.stepAmount >= 100 && example.pointsPerStep >= 1 ? pointsFor(25_000, example) : null;
  const ratePct = earned !== null ? ((earned * num(v.pointValue)) / 25_000) * 100 : null;

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const n = (name: string) => num(String(f.get(name) ?? ''));
    const on = (name: string) => f.get(name) === 'on';
    setError(null);
    setSaved(false);
    start(async () => {
      const result = await saveLoyaltyAction({
        enabled: on('enabled'),
        pointsPerStep: n('pointsPerStep'),
        stepAmount: n('stepAmount'),
        pointValue: n('pointValue'),
        minRedeemPoints: n('minRedeemPoints'),
        expiryMonths: n('expiryMonths'),
        expiryWarningDays: n('expiryWarningDays'),
        referral: {
          enabled: on('referralEnabled'),
          referrerReward: n('referrerReward'),
          refereeReward: n('refereeReward'),
          minOrderAmount: n('minOrderAmount'),
          maxPerYear: n('maxPerYear'),
        },
      });
      if (!result.ok) {
        const short = result.field?.replace(/^referral\./, '');
        return setError({ message: result.error, field: short });
      }
      setSaved(true);
      router.refresh();
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      {error && !['pointsPerStep', 'stepAmount', 'pointValue', 'minRedeemPoints', 'expiryMonths', 'expiryWarningDays', 'referrerReward', 'refereeReward', 'minOrderAmount', 'maxPerYear'].includes(error.field ?? '') ? (
        <Alert tone="danger">{error.message}</Alert>
      ) : null}
      {saved ? <Alert tone="success">Enregistré. Valable pour les prochaines commandes livrées ; les points déjà gagnés restent.</Alert> : null}
      {!canEdit ? <Alert tone="info">Seul un administrateur peut modifier ces réglages.</Alert> : null}

      <Card>
        <CardHeader title="Points de fidélité" description="Gagnés à la commande livrée ou retirée, jamais sur une commande annulée." />
        <fieldset disabled={disabled} className="grid gap-4 p-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Checkbox name="enabled" label="Programme actif" hint="Décoché : plus aucun point gagné ni converti. Les soldes sont conservés." defaultChecked={settings.enabled} />
          </div>
          <TextInput {...field('pointsPerStep')} label="Points gagnés" type="number" min={1} required suffix="pts" error={fieldError('pointsPerStep')} />
          <TextInput {...field('stepAmount')} label="Par tranche d’achats de" hint="Articles après réductions, livraison non comptée." type="number" min={100} required suffix="F" error={fieldError('stepAmount')} />
          <TextInput {...field('pointValue')} label="Valeur d’un point en avoir" type="number" min={1} required suffix="F" error={fieldError('pointValue')} />
          <TextInput {...field('minRedeemPoints')} label="Conversion à partir de" type="number" min={1} required suffix="pts" error={fieldError('minRedeemPoints')} />
          <TextInput name="expiryMonths" label="Validité des points" hint="0 : les points n’expirent jamais." type="number" min={0} max={60} required suffix="mois" defaultValue={settings.expiryMonths} error={fieldError('expiryMonths')} />
          <TextInput name="expiryWarningDays" label="Prévenir le client avant expiration" hint="0 : pas d’alerte." type="number" min={0} max={90} required suffix="jours" defaultValue={settings.expiryWarningDays} error={fieldError('expiryWarningDays')} />
          {earned !== null && ratePct !== null ? (
            <p className="text-sm text-muted sm:col-span-2">
              Exemple : une commande de 25 000 F rapporte {earned} point{earned > 1 ? 's' : ''}, soit{' '}
              {formatFCFA(earned * num(v.pointValue))} d’avoir ({ratePct.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} % rendu au client).
              Premier bon à {formatFCFA(num(v.minRedeemPoints) * num(v.pointValue))}.
            </p>
          ) : null}
        </fieldset>
      </Card>

      <Card>
        <CardHeader title="Parrainage" description="Récompenses versées en avoir quand une commande livrée du filleul atteint le minimum." />
        <fieldset disabled={disabled} className="grid gap-4 p-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Checkbox name="referralEnabled" label="Parrainage actif" hint="Décoché : plus de nouveaux codes saisis ni de récompenses. Les parrainages en attente restent en attente." defaultChecked={settings.referral.enabled} />
          </div>
          <TextInput name="referrerReward" label="Avoir pour le parrain" hint="0 : rien pour le parrain." type="number" min={0} required suffix="F" defaultValue={settings.referral.referrerReward} error={fieldError('referrerReward')} />
          <TextInput name="refereeReward" label="Avoir de bienvenue pour le filleul" hint="0 : rien pour le filleul." type="number" min={0} required suffix="F" defaultValue={settings.referral.refereeReward} error={fieldError('refereeReward')} />
          <TextInput name="minOrderAmount" label="Commande minimum du filleul" hint="Articles après réductions. 0 : toute commande livrée." type="number" min={0} required suffix="F" defaultValue={settings.referral.minOrderAmount} error={fieldError('minOrderAmount')} />
          <TextInput name="maxPerYear" label="Filleuls récompensés par parrain sur 12 mois" hint="Au-delà, seul le filleul est récompensé. 0 : sans limite." type="number" min={0} required defaultValue={settings.referral.maxPerYear} error={fieldError('maxPerYear')} />
        </fieldset>
      </Card>

      {canEdit ? (
        <div>
          <Button type="submit" loading={pending}>
            Enregistrer les réglages
          </Button>
        </div>
      ) : null}
    </form>
  );
}
