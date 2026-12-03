import { safeEqual } from '../auth/tokens';
import { env } from '../env';
import { ApiError } from './errors';

/**
 * Routes internes (tâches planifiées, maintenance) : en-tête Authorization: Bearer CRON_SECRET.
 * Sans secret configuré ou avec un mauvais secret, la route se comporte comme si elle n'existait pas.
 */
export function assertCronSecret(req: Request) {
  const secret = env().CRON_SECRET;
  const given = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!secret || !safeEqual(given, secret)) throw new ApiError('NOT_FOUND', 'Introuvable.');
}
