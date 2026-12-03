import {
  AdminClaimFilter,
  AdminClaimList,
  AdminClaimListQuery,
  CLAIM_REASON_LABELS,
  CLAIM_STATUS_LABELS,
} from '@afrisime/shared';
import { Camera, ChevronRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge, Card } from '@/components/ui/card';
import { requireAdmin } from '@/lib/admin';
import { api } from '@/lib/api';
import { CLAIM_FILTER_LABELS, CLAIM_TONES, CLAIM_VIEW_ROLES } from '@/lib/claims';
import { formatPhone } from '@/lib/orders';
import { cn, formatDateTime } from '@/lib/utils';

export const metadata: Metadata = { title: 'Réclamations' };

export default async function ClaimsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdmin({ roles: CLAIM_VIEW_ROLES });
  const raw = await searchParams;
  const parsed = AdminClaimListQuery.safeParse(
    Object.fromEntries(Object.entries(raw).filter(([, v]) => v)),
  );
  const query = parsed.success ? parsed.data : AdminClaimListQuery.parse({});
  const params = new URLSearchParams({ filter: query.filter });
  if (query.cursor) params.set('cursor', query.cursor);
  const data = await api(`/v1/admin/claims?${params}`, { schema: AdminClaimList });

  const hrefFor = (changes: { filter?: string; cursor?: string }) => {
    const next = new URLSearchParams();
    const filter = changes.filter ?? query.filter;
    if (filter !== 'open') next.set('filter', filter);
    if (changes.cursor) next.set('cursor', changes.cursor);
    const qs = next.toString();
    return qs ? `/reclamations?${qs}` : '/reclamations';
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-ink">Réclamations</h1>
        <p className="mt-1 text-sm text-muted">
          Problèmes signalés par les clients sur leurs commandes. Répondez ici : le client est
          prévenu dans l’app.
        </p>
      </div>

      <nav aria-label="Filtres" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
        {AdminClaimFilter.options.map((filter) => {
          const active = query.filter === filter;
          const n = data.counts[filter] ?? 0;
          return (
            <Link
              key={filter}
              href={hrefFor({ filter })}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors',
                active
                  ? 'bg-brand-900 text-white'
                  : 'bg-white text-muted ring-1 ring-line hover:text-ink',
              )}
            >
              {CLAIM_FILTER_LABELS[filter]}
              <span
                className={cn(
                  'min-w-6 rounded-full px-1.5 py-px text-center text-xs tabular-nums',
                  active
                    ? 'bg-white/15'
                    : n > 0 && filter === 'open'
                      ? 'bg-accent-100 text-accent-600'
                      : 'bg-brand-50',
                )}
              >
                {n}
              </span>
            </Link>
          );
        })}
      </nav>

      <Card className="overflow-hidden">
        {data.items.length === 0 ? (
          <p className="px-5 py-14 text-center text-sm text-muted">
            {query.filter === 'open'
              ? 'Aucune nouvelle réclamation. Tout est à jour.'
              : 'Aucune réclamation ici.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm whitespace-nowrap">
              <thead className="bg-canvas">
                <tr className="text-left text-xs font-semibold tracking-wide text-muted uppercase">
                  <th scope="col" className="px-5 py-3">
                    Motif
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Client
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Commande
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Statut
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Signalée le
                  </th>
                  <th scope="col" className="px-2 py-3">
                    <span className="sr-only">Ouvrir</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.items.map((c) => (
                  <tr key={c.id} className="group relative hover:bg-brand-50/60">
                    <td className="px-5 py-3.5">
                      <Link
                        href={`/reclamations/${c.id}`}
                        className="font-bold text-ink after:absolute after:inset-0"
                      >
                        {CLAIM_REASON_LABELS[c.reason]}
                      </Link>
                      {c.photoCount > 0 ? (
                        <p className="flex items-center gap-1 text-xs text-muted">
                          <Camera className="size-3" aria-hidden /> {c.photoCount} photo
                          {c.photoCount > 1 ? 's' : ''}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-ink">{c.customerName ?? 'Client sans nom'}</p>
                      <p className="text-xs text-muted tabular-nums">{formatPhone(c.customerPhone)}</p>
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-ink">{c.orderNumber}</td>
                    <td className="px-5 py-3.5">
                      <Badge tone={CLAIM_TONES[c.status]}>{CLAIM_STATUS_LABELS[c.status]}</Badge>
                    </td>
                    <td className="px-5 py-3.5 text-muted">{formatDateTime(c.createdAt)}</td>
                    <td className="px-2 py-3.5 text-muted">
                      <ChevronRight className="size-4" aria-hidden />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {data.nextCursor ? (
        <div className="flex justify-center">
          <Link
            href={hrefFor({ cursor: data.nextCursor })}
            className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-brand-800 ring-1 ring-line hover:bg-brand-50"
          >
            Réclamations suivantes
          </Link>
        </div>
      ) : null}
    </div>
  );
}
