import { AdminReferral } from '@afrisime/shared';
import { adminRoute } from '@/server/admin/route';
import { getDb } from '@/server/db/client';
import { LOYALTY_EDIT_ROLES, rewardReferralNow } from '@/server/loyalty/referral';

/** Verser les récompenses d'un parrainage en attente sans attendre la commande (administrateur). */
export const POST = adminRoute({ roles: LOYALTY_EDIT_ROLES, response: AdminReferral }, (ctx) =>
  rewardReferralNow(getDb(), ctx, ctx.params.id ?? ''),
);
