import { z } from 'zod';
import { ApiError } from '@/server/http/errors';
import { assertCronSecret } from '@/server/http/cron';
import { route } from '@/server/http/route';
import { legacySupabaseStorage, mediaStorage } from '@/server/media';
import { importMedia } from '@/server/media-import';

export const dynamic = 'force-dynamic';

const Result = z.object({
  total: z.number(),
  copied: z.number(),
  skipped: z.number(),
  failed: z.array(z.string()),
  done: z.boolean(),
});

/**
 * Migration : rapatrie les photos de Supabase Storage vers le stockage actif (MEDIA_STORAGE=disk).
 * Rejouable ; à appeler jusqu'à done=true. Protégée par CRON_SECRET.
 */
export const POST = route({ response: Result }, async ({ req }) => {
  assertCronSecret(req);
  const source = legacySupabaseStorage();
  if (!source)
    throw new ApiError(
      'VALIDATION_ERROR',
      'Rapatriement impossible : il faut MEDIA_STORAGE=disk, SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY.',
      undefined,
      422,
    );
  return importMedia(source, mediaStorage());
});
