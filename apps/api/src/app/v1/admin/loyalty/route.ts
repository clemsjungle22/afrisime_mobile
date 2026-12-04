import { AdminLoyaltyOverview, LoyaltySettings } from '@afrisime/shared';
import { adminRoute } from '@/server/admin/route';
import { getDb } from '@/server/db/client';
import { getLoyaltyOverview, saveLoyaltySettings } from '@/server/loyalty/admin';
import { LOYALTY_EDIT_ROLES, LOYALTY_VIEW_ROLES } from '@/server/loyalty/referral';

/** Programme de fidélité et parrainage : réglages et chiffres. */
export const GET = adminRoute({ roles: LOYALTY_VIEW_ROLES, response: AdminLoyaltyOverview }, () =>
  getLoyaltyOverview(getDb()),
);

/** Modifier les réglages (administrateur). */
export const PUT = adminRoute(
  { roles: LOYALTY_EDIT_ROLES, body: LoyaltySettings, response: AdminLoyaltyOverview },
  (ctx) => saveLoyaltySettings(getDb(), ctx, ctx.body),
);
