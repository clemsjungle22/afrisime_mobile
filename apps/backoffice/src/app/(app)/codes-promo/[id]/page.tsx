import { AdminPromoCode, formatFCFA, PROMO_STATUS_LABELS } from '@afrisime/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Alert, Badge } from '@/components/ui/card';
import { requireAdmin } from '@/lib/admin';
import { ApiError, api } from '@/lib/api';
import { PROMO_EDIT_ROLES, PROMO_TONES } from '@/lib/promo';
import { PromoForm } from '../promo-form';

export const metadata: Metadata = { title: 'Code promo' };

export default async function PromoCodePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdmin({ roles: PROMO_EDIT_ROLES });
  const { id } = await params;
  const { cree } = await searchParams;
  let promo: AdminPromoCode;
  try {
    promo = await api(`/v1/admin/promo-codes/${encodeURIComponent(id)}`, { schema: AdminPromoCode });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <Link href="/codes-promo" className="text-sm font-semibold text-brand-700 hover:underline">
          ← Codes promo
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="font-mono text-3xl font-extrabold tracking-wide text-ink">{promo.code}</h1>
          <Badge tone={PROMO_TONES[promo.status]}>{PROMO_STATUS_LABELS[promo.status]}</Badge>
        </div>
        <p className="mt-1 text-sm text-muted">
          {promo.uses} commande{promo.uses > 1 ? 's' : ''} avec ce code ·{' '}
          {formatFCFA(promo.discountGiven)} de réductions accordées
        </p>
      </div>
      {cree ? <Alert tone="success">Code créé : il est utilisable dans l’app dès maintenant.</Alert> : null}
      <PromoForm promo={promo} />
    </div>
  );
}
