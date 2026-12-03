import { AdminSupportSettings } from '@afrisime/shared';
import { adminRoute } from '@/server/admin/route';
import { SETTINGS_ROLES } from '@/server/admin/settings';
import { getDb } from '@/server/db/client';
import { getSupportSettings, saveSupportSettings } from '@/server/support/service';

/** Numéro central du support (si l'agence n'en a pas) et questions fréquentes de l'app. */
export const GET = adminRoute({ roles: SETTINGS_ROLES, response: AdminSupportSettings }, () =>
  getSupportSettings(getDb()),
);

export const PUT = adminRoute(
  { roles: SETTINGS_ROLES, body: AdminSupportSettings, response: AdminSupportSettings },
  (ctx) => saveSupportSettings(getDb(), ctx, ctx.body),
);
