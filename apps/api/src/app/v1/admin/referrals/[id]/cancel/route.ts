import { AdminReferral, AdminReferralCancelBody } from '@afrisime/shared';
import { adminRoute } from '@/server/admin/route';
import { getDb } from '@/server/db/client';
import { cancelReferral, LOYALTY_EDIT_ROLES } from '@/server/loyalty/referral';

/** Annuler un parrainage en attente (motif obligatoire) : aucune récompense ne sera versée. */
export const POST = adminRoute(
  { roles: LOYALTY_EDIT_ROLES, body: AdminReferralCancelBody, response: AdminReferral },
  (ctx) => cancelReferral(getDb(), ctx, ctx.params.id ?? '', ctx.body.reason),
);
