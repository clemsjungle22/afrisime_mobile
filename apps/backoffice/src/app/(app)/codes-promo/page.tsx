import { AdminPromoCodeList, formatFCFA, PROMO_STATUS_LABELS } from '@afrisime/shared';
import { ChevronRight, Plus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge, Card } from '@/components/ui/card';
import { requireAdmin } from '@/lib/admin';
import { api } from '@/lib/api';
import { PROMO_EDIT_ROLES, PROMO_TONES, PROMO_VIEW_ROLES, promoConditions, promoPeriod, promoReduction } from '@/lib/promo';

export const metadata: Metadata = { title: 'Codes promo' };

export default async function PromoCodesPage() {
  const me = await requireAdmin({ roles: PROMO_VIEW_ROLES });
  const canEdit = PROMO_EDIT_ROLES.includes(me.role);
  const { items } = await api('/v1/admin/promo-codes', { schema: AdminPromoCodeList });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-ink">Codes promo</h1>
          <p className="mt-1 text-sm text-muted">
            Réduction en pourcentage sur les articles, saisie par le client au moment de commander.
          </p>
        </div>
        {canEdit ? (
          <Link
            href="/codes-promo/nouveau"
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand-800 px-4 text-sm font-semibold text-white hover:bg-brand-900"
          >
            <Plus className="size-4" aria-hidden /> Nouveau code
          </Link>
        ) : null}
      </div>

      <Card className="overflow-hidden">
        {items.length === 0 ? (
          <p className="px-5 py-14 text-center text-sm text-muted">
            Aucun code promo pour l’instant.{canEdit ? ' Créez le premier avec « Nouveau code ».' : ''}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm whitespace-nowrap">
              <thead className="bg-canvas">
                <tr className="text-left text-xs font-semibold tracking-wide text-muted uppercase">
                  <th scope="col" className="px-5 py-3">Code</th>
                  <th scope="col" className="px-5 py-3">Réduction</th>
                  <th scope="col" className="px-5 py-3">Conditions</th>
                  <th scope="col" className="px-5 py-3">Période</th>
                  <th scope="col" className="px-5 py-3 text-right">Utilisations</th>
                  <th scope="col" className="px-5 py-3 text-right">Réductions accordées</th>
                  <th scope="col" className="px-5 py-3">Statut</th>
                  {canEdit ? (
                    <th scope="col" className="px-2 py-3">
                      <span className="sr-only">Modifier</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((p) => (
                  <tr key={p.id} className={canEdit ? 'group relative hover:bg-brand-50/60' : undefined}>
                    <td className="px-5 py-3.5">
                      {canEdit ? (
                        <Link
                          href={`/codes-promo/${p.id}`}
                          className="font-mono font-bold tracking-wide text-ink after:absolute after:inset-0"
                        >
                          {p.code}
                        </Link>
                      ) : (
                        <span className="font-mono font-bold tracking-wide text-ink">{p.code}</span>
                      )}
                      {p.description ? <p className="text-xs text-muted">{p.description}</p> : null}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-ink">{promoReduction(p)}</td>
                    <td className="px-5 py-3.5 text-muted">{promoConditions(p).join(' · ') || 'Aucune'}</td>
                    <td className="px-5 py-3.5 text-muted">{promoPeriod(p)}</td>
                    <td className="px-5 py-3.5 text-right tabular-nums">
                      {p.uses}
                      {p.maxUses ? ` / ${p.maxUses}` : ''}
                    </td>
                    <td className="px-5 py-3.5 text-right tabular-nums">{formatFCFA(p.discountGiven)}</td>
                    <td className="px-5 py-3.5">
                      <Badge tone={PROMO_TONES[p.status]}>{PROMO_STATUS_LABELS[p.status]}</Badge>
                    </td>
                    {canEdit ? (
                      <td className="px-2 py-3.5 text-muted">
                        <ChevronRight className="size-4" aria-hidden />
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
