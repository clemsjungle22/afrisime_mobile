'use server';

import { AdminPromoCode, type AdminPromoCodeBodyInput } from '@afrisime/shared';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ApiError, api } from '@/lib/api';

export type Result = { ok: true; id: string } | { ok: false; error: string; field?: string };

/** Crée (id null) ou modifie un code promo. */
export async function savePromoAction(id: string | null, body: AdminPromoCodeBodyInput): Promise<Result> {
  let saved: AdminPromoCode;
  try {
    saved = await api(id ? `/v1/admin/promo-codes/${encodeURIComponent(id)}` : '/v1/admin/promo-codes', {
      method: id ? 'PUT' : 'POST',
      body,
      schema: AdminPromoCode,
    });
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.isUnauthenticated) redirect('/login?etape=expiree');
      const details = error.details as { field?: string; issues?: { message: string; path?: string[] }[] } | undefined;
      const issue = details?.issues?.[0];
      return { ok: false, error: issue?.message ?? error.message, field: details?.field ?? issue?.path?.[0] };
    }
    return { ok: false, error: 'Une erreur est survenue. Réessayez.' };
  }
  revalidatePath('/codes-promo');
  return { ok: true, id: saved.id };
}
