import { AdminDeletionDecisionBody, AdminDeletionRequest } from '@afrisime/shared';
import { clientOf } from '@/server/admin/client';
import { adminRoute } from '@/server/admin/route';
import { completeDeletionRequest, DELETION_REQUEST_ROLES } from '@/server/customers/deletion';
import { getDb } from '@/server/db/client';

/** Supprime le compte du numéro, après confirmation de l'identité (note obligatoire). */
export const POST = adminRoute(
  { roles: DELETION_REQUEST_ROLES, body: AdminDeletionDecisionBody, response: AdminDeletionRequest },
  (ctx) => completeDeletionRequest(getDb(), ctx, ctx.params.id ?? '', ctx.body.note, clientOf(ctx.req).ip),
);
