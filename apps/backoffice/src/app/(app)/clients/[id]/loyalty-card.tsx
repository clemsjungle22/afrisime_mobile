import { type AdminCustomerLoyalty, formatFCFA } from '@afrisime/shared';
import Link from 'next/link';
import { Badge, Card, CardHeader } from '@/components/ui/card';
import { pointsLabel, REFERRAL_ADMIN_LABELS, REFERRAL_TONES } from '@/lib/loyalty';
import { formatDateTime } from '@/lib/utils';
import { AdjustPointsDialog } from '../../fidelite/loyalty-dialogs';

/** Fiche client : points (solde, derniers mouvements, ajustement) et parrainages. */
export function LoyaltyCard({
  customerId,
  loyalty,
  canEdit,
}: {
  customerId: string;
  loyalty: AdminCustomerLoyalty;
  canEdit: boolean;
}) {
  const sponsor = loyalty.referrals.find((r) => r.referee.id === customerId);
  const referees = loyalty.referrals.filter((r) => r.referrer.id === customerId);
  return (
    <Card>
      <CardHeader
        title="Fidélité"
        description={`${pointsLabel(loyalty.balance)} · ${formatFCFA(loyalty.balanceValue)} d’avoir potentiel`}
        action={canEdit ? <AdjustPointsDialog customerId={customerId} balance={loyalty.balance} /> : null}
      />
      <div className="flex flex-col gap-4 px-5 py-4 text-sm">
        {loyalty.entries.length === 0 ? (
          <p className="text-muted">Aucun point pour l’instant.</p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {loyalty.entries.slice(0, 8).map((e) => (
              <li key={e.id} className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{e.label}</p>
                  <p className="text-xs text-muted">
                    {formatDateTime(e.at)}
                    {e.actorName ? ` · ${e.actorName}` : ''}
                  </p>
                  {e.note ? <p className="text-xs text-muted">« {e.note} »</p> : null}
                </div>
                <span className={e.points > 0 ? 'font-bold text-brand-700 tabular-nums' : 'font-bold text-ink tabular-nums'}>
                  {e.points > 0 ? '+' : '−'}
                  {Math.abs(e.points)}
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="border-t border-line pt-4">
          <p className="font-semibold text-ink">Parrainage</p>
          <p className="text-muted">
            Code personnel : <span className="font-mono font-semibold text-ink">{loyalty.referralCode ?? 'pas encore créé'}</span>
          </p>
          {sponsor ? (
            <p className="mt-1 text-muted">
              Parrainé par{' '}
              <Link href={`/clients/${sponsor.referrer.id}`} className="font-semibold text-brand-800 hover:underline">
                {sponsor.referrer.name}
              </Link>{' '}
              <Badge tone={REFERRAL_TONES[sponsor.status]}>{REFERRAL_ADMIN_LABELS[sponsor.status]}</Badge>
            </p>
          ) : null}
          {referees.length > 0 ? (
            <ul className="mt-2 flex flex-col gap-1.5">
              {referees.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2">
                  <Link href={`/clients/${r.referee.id}`} className="font-semibold text-brand-800 hover:underline">
                    {r.referee.name}
                  </Link>
                  <Badge tone={REFERRAL_TONES[r.status]}>{REFERRAL_ADMIN_LABELS[r.status]}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-muted">Aucun filleul.</p>
          )}
          <Link href="/fidelite" className="mt-2 inline-block text-xs font-semibold text-brand-800 hover:underline">
            Gérer les parrainages
          </Link>
        </div>
      </div>
    </Card>
  );
}
