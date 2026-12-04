import { AdminPromoCode, AdminPromoCodeBody } from '@afrisime/shared';
import { adminRoute } from '@/server/admin/route';
import { getDb } from '@/server/db/client';
import { getPromoCode, PROMO_EDIT_ROLES, PROMO_VIEW_ROLES, updatePromoCode } from '@/server/promo/service';

export const GET = adminRoute({ roles: PROMO_VIEW_ROLES, response: AdminPromoCode }, (ctx) =>
  getPromoCode(getDb(), ctx.params.id ?? ''),
);

/** Modifier tous les réglages d'un code, ou l'activer / le désactiver (administrateur). */
export const PUT = adminRoute(
  { roles: PROMO_EDIT_ROLES, body: AdminPromoCodeBody, response: AdminPromoCode },
  (ctx) => updatePromoCode(getDb(), ctx, ctx.params.id ?? '', ctx.body),
);
