import { AdminReferralList, AdminReferralListQuery } from '@afrisime/shared';
import { adminRoute } from '@/server/admin/route';
import { getDb } from '@/server/db/client';
import { LOYALTY_VIEW_ROLES, listAdminReferrals } from '@/server/loyalty/referral';

/** Parrainages, les plus récents d'abord (filtre par statut ou par client). */
export const GET = adminRoute(
  { roles: LOYALTY_VIEW_ROLES, query: AdminReferralListQuery, response: AdminReferralList },
  async ({ query }) => ({ items: await listAdminReferrals(getDb(), query) }),
);
