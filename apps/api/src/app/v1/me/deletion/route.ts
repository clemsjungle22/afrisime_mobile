import { AccountDeleted, AccountDeletionCheck, DeleteAccountBody } from '@afrisime/shared';
import { checkAccountDeletion, deleteOwnAccount } from '@/server/customers/deletion';
import { getDb } from '@/server/db/client';
import { route } from '@/server/http/route';

/** Suppression possible ? Ce qui la bloque, et ce qui sera perdu (avoir, points). */
export const GET = route({ auth: 'required', response: AccountDeletionCheck }, ({ auth }) =>
  checkAccountDeletion(getDb(), auth.customer.id),
);

/** Supprime le compte (mot de confirmation recopié) : profil effacé, déconnecté de tous les appareils. */
export const POST = route({ auth: 'required', body: DeleteAccountBody, response: AccountDeleted }, async ({ auth }) => {
  await deleteOwnAccount(getDb(), auth.customer.id);
  return { deleted: true as const };
});
