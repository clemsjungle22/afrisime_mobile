import {
  AdminClaimDetail,
  CLAIM_REASON_LABELS,
  CLAIM_STATUS_LABELS,
} from '@afrisime/shared';
import { ArrowLeft, Phone } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, Card, CardHeader } from '@/components/ui/card';
import { requireAdmin } from '@/lib/admin';
import { ApiError, api, mediaSrc } from '@/lib/api';
import { CLAIM_HANDLE_ROLES, CLAIM_TONES, CLAIM_VIEW_ROLES } from '@/lib/claims';
import { formatPhone } from '@/lib/orders';
import { formatDateTime } from '@/lib/utils';
import { ClaimForm } from './claim-form';

export const metadata: Metadata = { title: 'Réclamation' };

export default async function ClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireAdmin({ roles: CLAIM_VIEW_ROLES });
  const { id } = await params;
  let c: AdminClaimDetail;
  try {
    c = await api(`/v1/admin/claims/${encodeURIComponent(id)}`, { schema: AdminClaimDetail });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
  const canHandle = CLAIM_HANDLE_ROLES.includes(me.role);

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/reclamations"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden /> Réclamations
      </Link>
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-3xl font-extrabold tracking-tight text-ink">
            {CLAIM_REASON_LABELS[c.reason]}
          </h1>
          <Badge tone={CLAIM_TONES[c.status]}>{CLAIM_STATUS_LABELS[c.status]}</Badge>
        </div>
        <p className="mt-1 text-sm text-muted">
          Signalée le {formatDateTime(c.createdAt)}
          {c.handledBy ? ` · traitée par ${c.handledBy} (${formatDateTime(c.updatedAt)})` : ''}
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title="Message du client" />
            <div className="flex flex-col gap-4 px-5 py-4 text-sm">
              <p className="whitespace-pre-line text-ink">{c.message}</p>
              {c.photos.length > 0 ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {c.photos.map((url, i) => (
                      <a
                        key={url}
                        href={mediaSrc(url) ?? '#'}
                        target="_blank"
                        rel="noreferrer"
                        className="group"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- photo privée servie par l'API (adresse signée) */}
                        <img
                          src={mediaSrc(url) ?? ''}
                          alt={`Photo ${i + 1} du client`}
                          className="aspect-[4/3] w-full rounded-xl border border-line bg-canvas object-contain group-hover:border-brand-600"
                        />
                      </a>
                    ))}
                  </div>
                  <p className="text-xs text-muted">
                    Photos visibles 10 minutes : rechargez la page si elles ne s’affichent plus.
                  </p>
                </>
              ) : (
                <p className="text-muted">Aucune photo jointe.</p>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader
              title={canHandle ? 'Traitement' : 'Réponse au client'}
              description={
                canHandle ? 'Le client reçoit une notification à chaque enregistrement.' : undefined
              }
            />
            {canHandle ? (
              <ClaimForm key={c.updatedAt} claim={c} />
            ) : (
              <p className="px-5 py-4 text-sm text-ink">{c.response ?? 'Pas encore de réponse.'}</p>
            )}
          </Card>
        </div>

        <Card>
          <CardHeader title="Client et commande" />
          <dl className="flex flex-col gap-3 px-5 py-4 text-sm">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Client</dt>
              <dd className="text-right">
                <Link
                  href={`/clients/${c.customerId}`}
                  className="font-semibold text-brand-800 hover:underline"
                >
                  {c.customerName ?? 'Client sans nom'}
                </Link>
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Téléphone</dt>
              <dd>
                <a
                  href={`tel:${c.customerPhone}`}
                  className="inline-flex items-center gap-1.5 font-semibold text-brand-700 hover:underline"
                >
                  <Phone className="size-3.5" aria-hidden /> {formatPhone(c.customerPhone)}
                </a>
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Commande</dt>
              <dd>
                <Link
                  href={`/commandes/${c.orderId}`}
                  className="font-semibold text-brand-800 hover:underline"
                >
                  {c.orderNumber}
                </Link>
              </dd>
            </div>
          </dl>
        </Card>
      </div>
    </div>
  );
}
