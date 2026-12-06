import { AccountDeletionRequestBody, AccountDeletionRequestReceipt } from '@afrisime/shared';
import { clientIp } from '@/server/auth/context';
import { requestAccountDeletion } from '@/server/customers/deletion';
import { getDb } from '@/server/db/client';
import { route } from '@/server/http/route';

/** Demande de suppression envoyée depuis la page web publique (sans l'app) ; traitée par l'équipe. */
export const POST = route({ body: AccountDeletionRequestBody, response: AccountDeletionRequestReceipt }, ({ req, body }) =>
  requestAccountDeletion(getDb(), body, clientIp(req)),
);
