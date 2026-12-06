import { AdminDeletionDecisionBody, AdminDeletionRequest } from '@afrisime/shared';
import { clientOf } from '@/server/admin/client';
import { adminRoute } from '@/server/admin/route';
import { DELETION_REQUEST_ROLES, rejectDeletionRequest } from '@/server/customers/deletion';
import { getDb } from '@/server/db/client';

/** Rejette la demande (identité non confirmée, demande abusive…), avec le motif. */
export const POST = adminRoute(
  { roles: DELETION_REQUEST_ROLES, body: AdminDeletionDecisionBody, response: AdminDeletionRequest },
  (ctx) => rejectDeletionRequest(getDb(), ctx, ctx.params.id ?? '', ctx.body.note, clientOf(ctx.req).ip),
);
