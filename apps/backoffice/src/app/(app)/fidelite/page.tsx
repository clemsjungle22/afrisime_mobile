import { AdminLoyaltyOverview, AdminReferralList, formatFCFA, ReferralStatus } from '@afrisime/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge, Card, CardHeader } from '@/components/ui/card';
import { requireAdmin } from '@/lib/admin';
import { api } from '@/lib/api';
import { LOYALTY_EDIT_ROLES, LOYALTY_VIEW_ROLES, pointsLabel, REFERRAL_ADMIN_LABELS, REFERRAL_TONES } from '@/lib/loyalty';
import { formatPhone } from '@/lib/orders';
import { cn, formatDateTime } from '@/lib/utils';
import { ReferralActions } from './loyalty-dialogs';
import { LoyaltyForm } from './loyalty-form';

export const metadata: Metadata = { title: 'Fidélité et parrainage' };

const FILTERS = [
  ['', 'Tous'],
  ['pending', 'En attente'],
  ['rewarded', 'Récompensés'],
  ['cancelled', 'Annulés'],
] as const;

export default async function LoyaltyPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireAdmin({ roles: LOYALTY_VIEW_ROLES });
  const canEdit = LOYALTY_EDIT_ROLES.includes(me.role);
  const raw = await searchParams;
  const status = ReferralStatus.safeParse(raw.parrainages).data;
  const [overview, referrals] = await Promise.all([
    api('/v1/admin/loyalty', { schema: AdminLoyaltyOverview }),
    api(`/v1/admin/referrals${status ? `?status=${status}` : ''}`, { schema: AdminReferralList }),
  ]);
  const { stats } = overview;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-ink">Fidélité et parrainage</h1>
        <p className="mt-1 text-sm text-muted">
          Points gagnés à chaque commande livrée, convertis en avoir par le client ; avoir offert au parrain et au filleul.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Points en circulation" value={pointsLabel(stats.pointsOutstanding)} hint={`${formatFCFA(stats.pointsOutstandingValue)} d’avoir potentiel · ${stats.customersWithPoints} client${stats.customersWithPoints > 1 ? 's' : ''}`} />
        <Stat label="Points convertis (30 jours)" value={formatFCFA(stats.converted30d)} hint="Avoir créé par les clients" />
        <Stat label="Parrainage (30 jours)" value={formatFCFA(stats.referralRewards30d)} hint="Avoir versé aux parrains et filleuls" />
        <Stat label="Parrainages en attente" value={String(stats.referralsPending)} hint="Filleuls sans commande livrée" />
      </div>

      <LoyaltyForm settings={overview.settings} canEdit={canEdit} />

      <Card className="overflow-hidden">
        <CardHeader
          title="Parrainages"
          description="Les 200 plus récents."
          action={
            <nav className="flex flex-wrap gap-1" aria-label="Filtrer les parrainages">
              {FILTERS.map(([value, label]) => (
                <Link
                  key={value}
                  href={value ? `/fidelite?parrainages=${value}` : '/fidelite'}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-sm font-semibold',
                    (status ?? '') === value ? 'bg-brand-900 text-white' : 'text-muted hover:bg-brand-50 hover:text-ink',
                  )}
                  aria-current={(status ?? '') === value ? 'page' : undefined}
                >
                  {label}
                </Link>
              ))}
            </nav>
          }
        />
        {referrals.items.length === 0 ? (
          <p className="px-5 py-14 text-center text-sm text-muted">Aucun parrainage pour l’instant.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm whitespace-nowrap">
              <thead className="bg-canvas">
                <tr className="text-left text-xs font-semibold tracking-wide text-muted uppercase">
                  <th scope="col" className="px-5 py-3">Parrain</th>
                  <th scope="col" className="px-5 py-3">Filleul</th>
                  <th scope="col" className="px-5 py-3">Code saisi le</th>
                  <th scope="col" className="px-5 py-3">Statut</th>
                  <th scope="col" className="px-5 py-3 text-right">Avoir versé</th>
                  {canEdit ? (
                    <th scope="col" className="px-5 py-3">
                      <span className="sr-only">Actions</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {referrals.items.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="px-5 py-3.5">
                      <Person {...r.referrer} />
                    </td>
                    <td className="px-5 py-3.5">
                      <Person {...r.referee} />
                    </td>
                    <td className="px-5 py-3.5 text-muted">{formatDateTime(r.createdAt)}</td>
                    <td className="px-5 py-3.5 whitespace-normal">
                      <Badge tone={REFERRAL_TONES[r.status]}>{REFERRAL_ADMIN_LABELS[r.status]}</Badge>
                      {r.status === 'rewarded' && r.rewardedAt ? (
                        <p className="mt-1 text-xs text-muted">
                          le {formatDateTime(r.rewardedAt)}
                          {r.orderNumber ? ` · commande ${r.orderNumber}` : ''}
                        </p>
                      ) : null}
                      {r.note ? <p className="mt-1 max-w-72 text-xs text-muted">« {r.note} »</p> : null}
                    </td>
                    <td className="px-5 py-3.5 text-right tabular-nums">
                      {r.status === 'rewarded' ? (
                        <>
                          <p>Parrain : {formatFCFA(r.referrerReward)}</p>
                          <p className="text-muted">Filleul : {formatFCFA(r.refereeReward)}</p>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    {canEdit ? (
                      <td className="px-5 py-3.5">
                        {r.status === 'pending' ? (
                          <ReferralActions
                            id={r.id}
                            referrerReward={overview.settings.referral.referrerReward}
                            refereeReward={overview.settings.referral.refereeReward}
                          />
                        ) : null}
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

function Person({ id, name, phone }: { id: string; name: string; phone: string }) {
  return (
    <div>
      <Link href={`/clients/${id}`} className="font-semibold text-ink hover:underline">
        {name}
      </Link>
      <p className="text-xs text-muted">{formatPhone(phone)}</p>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-extrabold text-ink tabular-nums">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </Card>
  );
}
