import { ClaimReferralBody, Referral } from '@afrisime/shared';
import { getDb } from '@/server/db/client';
import { route } from '@/server/http/route';
import { claimReferral } from '@/server/loyalty/referral';

/** Saisir le code de son parrain (avant la première commande). */
export const POST = route({ auth: 'required', body: ClaimReferralBody, response: Referral }, ({ auth, body }) =>
  claimReferral(getDb(), auth.customer.id, body.code),
);
