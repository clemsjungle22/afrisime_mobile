import { Referral } from '@afrisime/shared';
import { getDb } from '@/server/db/client';
import { route } from '@/server/http/route';
import { getReferral } from '@/server/loyalty/referral';

/** Parrainage : code personnel, récompenses, filleuls. */
export const GET = route({ auth: 'required', response: Referral }, ({ auth }) => getReferral(getDb(), auth.customer.id));
