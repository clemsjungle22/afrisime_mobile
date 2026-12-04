import { z } from 'zod';
import { getDb } from '@/server/db/client';
import { assertCronSecret } from '@/server/http/cron';
import { route } from '@/server/http/route';
import { tick } from '@/server/jobs';

const Result = z.object({
  paymentsChecked: z.number(),
  contributionsChecked: z.number(),
  carnetsClosed: z.number(),
  ordersExpired: z.number(),
  ordersAdvanced: z.number(),
  pointsExpired: z.number(),
  pointsWarned: z.number(),
});

/** Appelée chaque minute par le planificateur de l'hébergeur (en-tête Authorization: Bearer CRON_SECRET). */
export const POST = route({ response: Result }, ({ req }) => {
  assertCronSecret(req);
  return tick(getDb());
});
