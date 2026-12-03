import { AdminClaimList, AdminClaimListQuery } from '@afrisime/shared';
import { adminRoute } from '@/server/admin/route';
import { getDb } from '@/server/db/client';
import { CLAIM_VIEW_ROLES, listAdminClaims } from '@/server/support/service';

/** Réclamations par statut, avec compteurs. */
export const GET = adminRoute(
  { roles: CLAIM_VIEW_ROLES, query: AdminClaimListQuery, response: AdminClaimList },
  ({ query }) => listAdminClaims(getDb(), query),
);
