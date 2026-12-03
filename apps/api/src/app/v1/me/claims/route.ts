import { Claim, ClaimList, ClaimListQuery } from '@afrisime/shared';
import { getDb } from '@/server/db/client';
import { route } from '@/server/http/route';
import { listClaims, submitClaim } from '@/server/support/service';

/** Réclamations du client (toutes, ou celles d'une commande). */
export const GET = route(
  { auth: 'required', query: ClaimListQuery, response: ClaimList },
  ({ auth, query }) => listClaims(getDb(), auth.customer.id, query.orderId),
);

/** Nouvelle réclamation (multipart : orderId, reason, message, photos ×3 au plus). */
export const POST = route({ auth: 'required', response: Claim, status: 201 }, ({ auth, req }) =>
  submitClaim(getDb(), auth.customer.id, req),
);
