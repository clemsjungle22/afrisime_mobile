import { Loyalty } from '@afrisime/shared';
import { getDb } from '@/server/db/client';
import { route } from '@/server/http/route';
import { getLoyalty } from '@/server/loyalty/service';

/** Points de fidélité : solde, règles du programme, historique. */
export const GET = route({ auth: 'required', response: Loyalty }, ({ auth }) => getLoyalty(getDb(), auth.customer.id));
