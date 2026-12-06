'use server';

import { AccountDeletionRequestReceipt, toE164 } from '@afrisime/shared';
import { ApiError, api } from '@/lib/api';

export type DeletionFormState = {
  sent?: boolean;
  error?: string;
  fields?: { phone?: string; message?: string };
  values?: { phone: string; message: string };
};

/** Demande de suppression sans l'app : enregistrée, puis traitée par l'équipe après un appel de confirmation. */
export async function requestDeletionAction(
  _: DeletionFormState,
  fd: FormData,
): Promise<DeletionFormState> {
  const values = {
    phone: String(fd.get('phone') ?? '').trim(),
    message: String(fd.get('message') ?? '').trim(),
  };
  const phone = toE164(values.phone);
  if (!phone)
    return { values, fields: { phone: 'Numéro togolais à 8 chiffres (ex. 90 12 34 56).' } };
  if (values.message.length > 500)
    return { values, fields: { message: '500 caractères au maximum.' } };
  try {
    await api('/v1/account-deletion-requests', {
      method: 'POST',
      auth: false,
      body: { phone, message: values.message || null },
      schema: AccountDeletionRequestReceipt,
    });
    return { sent: true };
  } catch (error) {
    return {
      values,
      error:
        error instanceof ApiError
          ? error.message
          : 'Envoi impossible pour le moment. Réessayez plus tard.',
    };
  }
}
