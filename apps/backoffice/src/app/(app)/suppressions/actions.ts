'use server';

import { AdminDeletionRequest } from '@afrisime/shared';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ApiError, api } from '@/lib/api';

export type Result = { ok: true } | { ok: false; error: string; field?: string };

async function decide(id: string, decision: 'complete' | 'reject', note: string): Promise<Result> {
  try {
    await api(`/v1/admin/deletion-requests/${encodeURIComponent(id)}/${decision}`, {
      method: 'POST',
      body: { note },
      schema: AdminDeletionRequest,
    });
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.isUnauthenticated) redirect('/login?etape=expiree');
      const issue = (error.details as { issues?: { message: string }[] } | undefined)?.issues?.[0];
      return {
        ok: false,
        error: issue?.message ?? error.message,
        field: issue ? 'note' : undefined,
      };
    }
    return { ok: false, error: 'Une erreur est survenue. Réessayez.' };
  }
  revalidatePath('/suppressions');
  revalidatePath('/clients');
  return { ok: true };
}

/** Supprime le compte du numéro, après l'appel de confirmation (note obligatoire). */
export async function completeDeletionAction(id: string, note: string): Promise<Result> {
  return decide(id, 'complete', note);
}

/** Rejette la demande (motif obligatoire). */
export async function rejectDeletionAction(id: string, note: string): Promise<Result> {
  return decide(id, 'reject', note);
}
