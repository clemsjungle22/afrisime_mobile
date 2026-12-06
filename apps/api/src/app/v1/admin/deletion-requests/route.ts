import { AdminDeletionRequestList, AdminDeletionRequestQuery } from '@afrisime/shared';
import { adminRoute } from '@/server/admin/route';
import { DELETION_REQUEST_ROLES, listDeletionRequests } from '@/server/customers/deletion';
import { getDb } from '@/server/db/client';

/** Demandes de suppression de compte reçues par la page web, les plus récentes d'abord. */
export const GET = adminRoute(
  { roles: DELETION_REQUEST_ROLES, query: AdminDeletionRequestQuery, response: AdminDeletionRequestList },
  ({ query }) => listDeletionRequests(getDb(), query.status),
);
