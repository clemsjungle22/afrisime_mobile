'use server';

import { AdminClaimDetail, type AdminClaimUpdateBody } from '@afrisime/shared';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ApiError, api } from '@/lib/api';

export type Result = { ok: true } | { ok: false; error: string };

/** Statut et réponse au client (prévenu dans l'app). */
export async function updateClaimAction(id: string, body: AdminClaimUpdateBody): Promise<Result> {
  try {
    await api(`/v1/admin/claims/${encodeURIComponent(id)}`, {
      method: 'POST',
      body,
      schema: AdminClaimDetail,
    });
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.isUnauthenticated) redirect('/login?etape=expiree');
      const issue = (error.details as { issues?: { message: string }[] } | undefined)?.issues?.[0];
      return { ok: false, error: issue?.message ?? error.message };
    }
    return { ok: false, error: 'Une erreur est survenue. Réessayez.' };
  }
  revalidatePath(`/reclamations/${id}`);
  revalidatePath('/reclamations');
  return { ok: true };
}
