import { AdminPromoCode, AdminPromoCodeBody, AdminPromoCodeList } from '@afrisime/shared';
import { adminRoute } from '@/server/admin/route';
import { getDb } from '@/server/db/client';
import { createPromoCode, listPromoCodes, PROMO_EDIT_ROLES, PROMO_VIEW_ROLES } from '@/server/promo/service';

/** Codes promo, avec utilisations et réductions accordées. */
export const GET = adminRoute({ roles: PROMO_VIEW_ROLES, response: AdminPromoCodeList }, () =>
  listPromoCodes(getDb()),
);

/** Nouveau code (administrateur). */
export const POST = adminRoute(
  { roles: PROMO_EDIT_ROLES, body: AdminPromoCodeBody, response: AdminPromoCode, status: 201 },
  (ctx) => createPromoCode(getDb(), ctx, ctx.body),
);
