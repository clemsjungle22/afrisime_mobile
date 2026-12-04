import { ConvertPointsBody, Loyalty } from '@afrisime/shared';
import { getDb } from '@/server/db/client';
import { route } from '@/server/http/route';
import { idempotencyKey } from '@/server/idempotency';
import { convertPoints } from '@/server/loyalty/service';

/** Convertir des points en avoir (Idempotency-Key obligatoire : une seule conversion par appui). */
export const POST = route({ auth: 'required', body: ConvertPointsBody, response: Loyalty }, ({ auth, body, req }) =>
  convertPoints(getDb(), auth.customer.id, body, idempotencyKey(req)),
);
