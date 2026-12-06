import {
  AdminDeletionRequestList,
  DELETION_REQUEST_STATUS_LABELS,
  DeletionRequestStatus,
} from '@afrisime/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge, Card, CardHeader } from '@/components/ui/card';
import { requireAdmin } from '@/lib/admin';
import { api } from '@/lib/api';
import { DELETION_REQUEST_ROLES } from '@/lib/deletion';
import { formatPhone } from '@/lib/orders';
import { cn, formatDateTime } from '@/lib/utils';
import { DeletionDecision } from './decision-dialogs';

export const metadata: Metadata = { title: 'Suppressions de compte' };

const FILTERS = [
  ['pending', 'À traiter'],
  ['completed', 'Supprimés'],
  ['rejected', 'Rejetées'],
  ['', 'Toutes'],
] as const;

const TONES: Record<DeletionRequestStatus, 'warning' | 'success' | 'neutral'> = {
  pending: 'warning',
  completed: 'success',
  rejected: 'neutral',
};

const isPhone = (v: string) => v.startsWith('+');

export default async function DeletionRequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdmin({ roles: DELETION_REQUEST_ROLES });
  const raw = await searchParams;
  // Par défaut : les demandes à traiter.
  const status =
    raw.statut === ''
      ? undefined
      : (DeletionRequestStatus.safeParse(raw.statut ?? 'pending').data ?? 'pending');
  const list = await api(`/v1/admin/deletion-requests${status ? `?status=${status}` : ''}`, {
    schema: AdminDeletionRequestList,
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-ink">Suppressions de compte</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted">
          Demandes envoyées depuis la page publique « Supprimer mon compte », par des clients qui
          n’ont plus l’app. Appelez le numéro pour confirmer l’identité avant de supprimer. Les
          suppressions faites depuis l’app sont immédiates et n’apparaissent pas ici.
        </p>
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          title={`${list.pending} demande${list.pending > 1 ? 's' : ''} à traiter`}
          description="Réponse attendue sous un mois (loi n° 2019-014)."
          action={
            <nav className="flex flex-wrap gap-1" aria-label="Filtrer les demandes">
              {FILTERS.map(([value, label]) => {
                const active = (status ?? '') === value;
                return (
                  <Link
                    key={value}
                    href={`/suppressions?statut=${value}`}
                    className={cn(
                      'rounded-lg px-3 py-1.5 text-sm font-semibold',
                      active
                        ? 'bg-brand-900 text-white'
                        : 'text-muted hover:bg-brand-50 hover:text-ink',
                    )}
                    aria-current={active ? 'page' : undefined}
                  >
                    {label}
                  </Link>
                );
              })}
            </nav>
          }
        />
        {list.items.length === 0 ? (
          <p className="px-5 py-14 text-center text-sm text-muted">Aucune demande.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-canvas">
                <tr className="text-left text-xs font-semibold tracking-wide whitespace-nowrap text-muted uppercase">
                  <th scope="col" className="px-5 py-3">
                    Numéro
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Compte
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Reçue le
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Statut
                  </th>
                  <th scope="col" className="px-5 py-3">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.items.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <p className="font-semibold text-ink">
                        {isPhone(r.phone) ? formatPhone(r.phone) : r.phone}
                      </p>
                      {r.message ? (
                        <p className="mt-1 max-w-72 text-xs whitespace-normal text-muted">
                          « {r.message} »
                        </p>
                      ) : null}
                    </td>
                    <td className="px-5 py-3.5">
                      {r.customer ? (
                        <Link
                          href={`/clients/${r.customer.id}`}
                          className="font-semibold text-ink hover:underline"
                        >
                          {r.customer.name}
                        </Link>
                      ) : (
                        <span className="text-muted">Aucun compte avec ce numéro</span>
                      )}
                      {r.blockers.length > 0 ? (
                        <ul className="mt-1 flex max-w-80 flex-col gap-0.5 text-xs text-warning">
                          {r.blockers.map((b) => (
                            <li key={b.kind}>{b.message}</li>
                          ))}
                        </ul>
                      ) : null}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-muted">
                      {formatDateTime(r.createdAt)}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone={TONES[r.status]}>
                        {DELETION_REQUEST_STATUS_LABELS[r.status]}
                      </Badge>
                      {r.handledAt ? (
                        <p className="mt-1 text-xs text-muted">
                          le {formatDateTime(r.handledAt)}
                          {r.handledBy ? ` · ${r.handledBy}` : ''}
                        </p>
                      ) : null}
                      {r.note ? (
                        <p className="mt-1 max-w-72 text-xs text-muted">« {r.note} »</p>
                      ) : null}
                    </td>
                    <td className="px-5 py-3.5">
                      {r.status === 'pending' ? (
                        <DeletionDecision
                          id={r.id}
                          phone={isPhone(r.phone) ? formatPhone(r.phone) : r.phone}
                          canDelete={r.blockers.length === 0}
                        />
                      ) : null}
                    </td>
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
