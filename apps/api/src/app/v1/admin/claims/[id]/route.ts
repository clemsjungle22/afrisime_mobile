import { AdminClaimDetail, AdminClaimUpdateBody } from '@afrisime/shared';
import { clientOf } from '@/server/admin/client';
import { adminRoute } from '@/server/admin/route';
import { getDb } from '@/server/db/client';
import {
  CLAIM_HANDLE_ROLES,
  CLAIM_VIEW_ROLES,
  getAdminClaim,
  updateClaim,
} from '@/server/support/service';

/** Une réclamation : message, photos (adresses signées), réponse. */
export const GET = adminRoute({ roles: CLAIM_VIEW_ROLES, response: AdminClaimDetail }, (ctx) =>
  getAdminClaim(getDb(), ctx.params.id ?? ''),
);

/** Changer le statut et répondre au client (il est prévenu). */
export const POST = adminRoute(
  { roles: CLAIM_HANDLE_ROLES, body: AdminClaimUpdateBody, response: AdminClaimDetail },
  (ctx) => updateClaim(getDb(), ctx, ctx.params.id ?? '', ctx.body, clientOf(ctx.req).ip),
);
