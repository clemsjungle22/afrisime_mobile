import { AdminCustomerLoyalty, AdminLoyaltyAdjustBody } from '@afrisime/shared';
import { adminRoute } from '@/server/admin/route';
import { getDb } from '@/server/db/client';
import { adjustPoints } from '@/server/loyalty/admin';
import { LOYALTY_EDIT_ROLES } from '@/server/loyalty/referral';

/** Ajouter ou retirer des points (administrateur, motif obligatoire). */
export const POST = adminRoute(
  { roles: LOYALTY_EDIT_ROLES, body: AdminLoyaltyAdjustBody, response: AdminCustomerLoyalty },
  (ctx) => adjustPoints(getDb(), ctx, ctx.params.id ?? '', ctx.body),
);
