'use client';

import { type AdminPromoCode, formatFCFA } from '@afrisime/shared';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Alert, Card, CardHeader } from '@/components/ui/card';
import { Checkbox, TextInput } from '@/components/ui/form';
import { fromLocalInput, toLocalInput } from '@/lib/catalog';
import { savePromoAction } from './actions';

const toInt = (v: string) => (v.trim() === '' ? null : Number(v.replace(/\s/g, '')));

/** Création ou modification d'un code promo (administrateur). */
export function PromoForm({ promo }: { promo: AdminPromoCode | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [saved, setSaved] = useState(false);
  const [code, setCode] = useState(promo?.code ?? '');
  const [percent, setPercent] = useState(promo ? String(promo.percent) : '10');
  const [maxDiscount, setMaxDiscount] = useState(promo?.maxDiscount ? String(promo.maxDiscount) : '');

  const normalized = code.trim().toUpperCase();
  const pct = Number(percent);
  // Exemple chiffré pour un panier de 20 000 F.
  const example =
    pct >= 1 && pct <= 90
      ? Math.min(Math.floor((20_000 * pct) / 100), toInt(maxDiscount) ?? Infinity)
      : null;

  const fieldError = (name: string) => (error?.field === name ? error.message : undefined);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (name: string) => String(f.get(name) ?? '').trim();
    setError(null);
    setSaved(false);
    start(async () => {
      const result = await savePromoAction(promo?.id ?? null, {
        code: normalized,
        description: text('description') || null,
        percent: pct,
        maxDiscount: toInt(maxDiscount),
        minOrderAmount: toInt(text('minOrderAmount')) ?? 0,
        startsAt: text('startsAt') ? fromLocalInput(text('startsAt')) : null,
        endsAt: text('endsAt') ? fromLocalInput(text('endsAt')) : null,
        maxUses: toInt(text('maxUses')),
        oncePerCustomer: f.get('oncePerCustomer') === 'on',
        firstOrderOnly: f.get('firstOrderOnly') === 'on',
        isActive: f.get('isActive') === 'on',
      });
      if (!result.ok) return setError({ message: result.error, field: result.field });
      if (!promo) return router.push(`/codes-promo/${result.id}?cree=1`);
      setSaved(true);
      router.refresh();
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      {error && !error.field ? <Alert tone="danger">{error.message}</Alert> : null}
      {saved ? <Alert tone="success">Enregistré. Les prochains devis de l’app en tiennent compte.</Alert> : null}

      <Card>
        <CardHeader title="Code et réduction" description="Le client saisit le code au moment de commander." />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <TextInput
            name="code"
            label="Code"
            hint={
              promo && promo.uses > 0
                ? 'Déjà utilisé : le texte du code ne peut plus changer.'
                : 'Lettres et chiffres, 3 à 20 caractères (ex. BIENVENUE10).'
            }
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            maxLength={20}
            required
            readOnly={!!promo && promo.uses > 0}
            error={fieldError('code')}
            className="font-mono tracking-wide uppercase"
          />
          <TextInput
            name="description"
            label="Note interne"
            hint="Jamais montrée au client (ex. campagne radio de décembre)."
            defaultValue={promo?.description ?? ''}
            maxLength={200}
          />
          <TextInput
            name="percent"
            label="Réduction"
            type="number"
            min={1}
            max={90}
            required
            suffix="%"
            value={percent}
            onChange={(e) => setPercent(e.target.value)}
            error={fieldError('percent')}
          />
          <TextInput
            name="maxDiscount"
            label="Réduction maximale"
            hint="Vide : sans plafond."
            type="number"
            min={1}
            suffix="F"
            value={maxDiscount}
            onChange={(e) => setMaxDiscount(e.target.value)}
            error={fieldError('maxDiscount')}
          />
          {example !== null ? (
            <p className="text-sm text-muted sm:col-span-2">
              Exemple : pour 20 000 F d’articles, le client paie {formatFCFA(20_000 - example)} (
              {formatFCFA(example)} de réduction).
            </p>
          ) : null}
        </div>
      </Card>

      <Card>
        <CardHeader title="Conditions" description="Vérifiées par le serveur à chaque devis et à la commande." />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <TextInput
            name="minOrderAmount"
            label="Montant minimum d’articles"
            hint="Vide ou 0 : pas de minimum."
            type="number"
            min={0}
            suffix="F"
            defaultValue={promo?.minOrderAmount ? String(promo.minOrderAmount) : ''}
            error={fieldError('minOrderAmount')}
          />
          <TextInput
            name="maxUses"
            label="Nombre total d’utilisations"
            hint="Vide : illimité. Une commande annulée rend son utilisation."
            type="number"
            min={1}
            defaultValue={promo?.maxUses ? String(promo.maxUses) : ''}
            error={fieldError('maxUses')}
          />
          <TextInput
            name="startsAt"
            label="Début (heure de Lomé)"
            hint="Vide : valable tout de suite."
            type="datetime-local"
            defaultValue={promo?.startsAt ? toLocalInput(new Date(promo.startsAt)) : ''}
            error={fieldError('startsAt')}
          />
          <TextInput
            name="endsAt"
            label="Fin (heure de Lomé)"
            hint="Vide : sans date de fin."
            type="datetime-local"
            defaultValue={promo?.endsAt ? toLocalInput(new Date(promo.endsAt)) : ''}
            error={fieldError('endsAt')}
          />
          <div className="flex flex-col gap-3 sm:col-span-2">
            <Checkbox
              name="oncePerCustomer"
              label="Une seule utilisation par client"
              defaultChecked={promo?.oncePerCustomer ?? true}
            />
            <Checkbox
              name="firstOrderOnly"
              label="Réservé à la première commande"
              hint="Code de bienvenue : refusé aux clients qui ont déjà commandé."
              defaultChecked={promo?.firstOrderOnly ?? false}
            />
            <Checkbox
              name="isActive"
              label="Code actif"
              hint="Décochez pour suspendre le code sans le supprimer."
              defaultChecked={promo?.isActive ?? true}
            />
          </div>
        </div>
      </Card>

      <div>
        <Button type="submit" loading={pending}>
          {promo ? 'Enregistrer' : 'Créer le code'}
        </Button>
      </div>
    </form>
  );
}
