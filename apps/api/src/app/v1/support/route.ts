import { SupportInfo } from '@afrisime/shared';
import { getDb } from '@/server/db/client';
import { route } from '@/server/http/route';
import { getSupportInfo } from '@/server/support/service';

/** Aide : contact (agence du client si connecté, sinon numéro central) et questions fréquentes. */
export const GET = route(
  { auth: 'optional', response: SupportInfo, privateWhenAuthenticated: true },
  ({ auth }) => getSupportInfo(getDb(), auth?.customer.id ?? null),
);
