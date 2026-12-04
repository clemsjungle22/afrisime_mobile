import { AdminCustomerLoyalty } from '@afrisime/shared';
import { adminRoute } from '@/server/admin/route';
import { getDb } from '@/server/db/client';
import { getCustomerLoyalty } from '@/server/loyalty/admin';
import { LOYALTY_VIEW_ROLES } from '@/server/loyalty/referral';

/** Points et parrainages d'un client. */
export const GET = adminRoute({ roles: LOYALTY_VIEW_ROLES, response: AdminCustomerLoyalty }, (ctx) =>
  getCustomerLoyalty(getDb(), ctx.params.id ?? ''),
);
