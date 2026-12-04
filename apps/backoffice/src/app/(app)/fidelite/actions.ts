'use server';

import {
  AdminCustomerLoyalty,
  type AdminLoyaltyAdjustBody,
  AdminLoyaltyOverview,
  AdminReferral,
  type LoyaltySettings,
} from '@afrisime/shared';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ApiError, api } from '@/lib/api';

export type Result = { ok: true } | { ok: false; error: string; field?: string };

async function run(call: () => Promise<unknown>, paths: string[]): Promise<Result> {
  try {
    await call();
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.isUnauthenticated) redirect('/login?etape=expiree');
      const details = error.details as { field?: string; issues?: { message: string; path?: (string | number)[] }[] } | undefined;
      const issue = details?.issues?.[0];
      return { ok: false, error: issue?.message ?? error.message, field: details?.field ?? issue?.path?.join('.') };
    }
    return { ok: false, error: 'Une erreur est survenue. Réessayez.' };
  }
  for (const p of paths) revalidatePath(p);
  return { ok: true };
}

/** Réglages du programme de fidélité et du parrainage. */
export async function saveLoyaltyAction(body: LoyaltySettings): Promise<Result> {
  return run(() => api('/v1/admin/loyalty', { method: 'PUT', body, schema: AdminLoyaltyOverview }), ['/fidelite']);
}

/** Verser tout de suite les récompenses d'un parrainage en attente. */
export async function rewardReferralAction(id: string): Promise<Result> {
  return run(
    () => api(`/v1/admin/referrals/${encodeURIComponent(id)}/reward`, { method: 'POST', schema: AdminReferral }),
    ['/fidelite', '/clients'],
  );
}

/** Annuler un parrainage en attente (motif obligatoire). */
export async function cancelReferralAction(id: string, reason: string): Promise<Result> {
  return run(
    () =>
      api(`/v1/admin/referrals/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
        body: { reason },
        schema: AdminReferral,
      }),
    ['/fidelite', '/clients'],
  );
}

/** Ajouter ou retirer des points à un client. */
export async function adjustPointsAction(customerId: string, body: AdminLoyaltyAdjustBody): Promise<Result> {
  return run(
    () =>
      api(`/v1/admin/customers/${encodeURIComponent(customerId)}/loyalty/adjust`, {
        method: 'POST',
        body,
        schema: AdminCustomerLoyalty,
      }),
    [`/clients/${customerId}`, '/fidelite'],
  );
}
