import { z } from 'zod';

/**
 * Configuration validée au démarrage : une variable manquante ou invalide arrête le serveur
 * avec un message clair plutôt qu'une erreur obscure à la première requête.
 */
const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL manquante : collez la chaîne de connexion PostgreSQL dans apps/api/.env.local')
    .refine((v) => v.startsWith('postgres://') || v.startsWith('postgresql://'), 'DATABASE_URL doit commencer par postgresql://'),
  AUTH_SECRET: z.string().min(32, 'AUTH_SECRET doit faire au moins 32 caractères'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  /**
   * Envoi des SMS : « console » = code affiché dans le terminal du serveur (développement uniquement),
   * « kingsms » = KING SMS PRO, « disabled » = aucun envoi.
   */
  SMS_PROVIDER: z.enum(['console', 'kingsms', 'disabled']).default('console'),
  /** KING SMS PRO : clé API et identifiant client (section « Développeur » du compte). Secrets. */
  KINGSMS_API_KEY: z.string().min(8).optional().or(z.literal('').transform(() => undefined)),
  KINGSMS_CLIENT_ID: z.string().min(1).optional().or(z.literal('').transform(() => undefined)),
  /** Nom d'expéditeur validé chez KING SMS PRO (11 caractères au plus). */
  KINGSMS_SENDER: z
    .string()
    .regex(/^[A-Za-z0-9 .-]{1,11}$/, 'KINGSMS_SENDER : 11 caractères au plus (lettres, chiffres)')
    .default('AFRISIME'),
  KINGSMS_API_URL: z.string().url().default('https://edok-api.kingsmspro.com/api/v1'),
  /** Code OTP fixe pour les tests manuels (ex. 123456). Refusé en production. */
  OTP_DEV_CODE: z
    .string()
    .regex(/^\d{6}$/, 'OTP_DEV_CODE doit faire 6 chiffres')
    .optional()
    .or(z.literal('').transform(() => undefined)),
  /**
   * MODE TEST TEMPORAIRE, autorisé en production : tant que les SMS ne partent pas, ce code fixe
   * (6 chiffres) connecte N'IMPORTE QUEL numéro, sans SMS, et l'app l'affiche. À retirer dès que
   * l'expéditeur SMS est validé : aucun compte n'est protégé pendant ce mode.
   */
  OTP_TEST_CODE: z
    .string()
    .regex(/^\d{6}$/, 'OTP_TEST_CODE doit faire 6 chiffres')
    .optional()
    .or(z.literal('').transform(() => undefined)),
  /** Prestataire de paiement. « simulated » : paiements simulés (développement uniquement). */
  PAYMENT_PROVIDER: z.enum(['simulated', 'disabled']).default('simulated'),
  /** Secret de signature des webhooks de paiement. Par défaut, dérivé d'AUTH_SECRET (développement). */
  PAYMENT_WEBHOOK_SECRET: z.string().min(32).optional().or(z.literal('').transform(() => undefined)),
  /** Développement : les commandes avancent seules (préparation, livraison…). Interdit en production. */
  ORDER_SIMULATION: z
    .enum(['true', 'false', ''])
    .default('false')
    .transform((v) => v === 'true'),
  /** Secret attendu par la route des tâches planifiées (absente = route désactivée). */
  CRON_SECRET: z.string().min(32).optional().or(z.literal('').transform(() => undefined)),
  /** Clé de chiffrement des secrets 2FA de l'équipe (≥ 32 caractères). Obligatoire en production. */
  ADMIN_ENCRYPTION_KEY: z.string().min(32).optional().or(z.literal('').transform(() => undefined)),
  /**
   * Où sont gardées les photos. « disk » : dossier MEDIA_DIR (volume persistant sur Railway).
   * « supabase » : Supabase Storage. « auto » : Supabase si ses clés sont présentes, sinon le disque.
   */
  MEDIA_STORAGE: z.enum(['auto', 'disk', 'supabase']).default('auto'),
  /** Dossier des photos sur le disque (ex. /data/media sur le volume Railway). */
  MEDIA_DIR: z.string().min(1).default('.media'),
  /**
   * Supabase Storage : adresse du projet et clé « service_role ». Avec MEDIA_STORAGE=disk, elles ne
   * servent plus qu'à rapatrier les anciennes photos (POST /v1/internal/media/import).
   */
  SUPABASE_URL: z.string().url().optional().or(z.literal('').transform(() => undefined)),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20).optional().or(z.literal('').transform(() => undefined)),
  /** Bucket privé des photos (créé automatiquement s'il n'existe pas). */
  MEDIA_BUCKET: z.string().regex(/^[a-z0-9-]{3,63}$/).default('media'),
  /**
   * Tâches planifiées lancées par le serveur lui-même, toutes les N secondes (serveur permanent,
   * ex. Railway). 0 = désactivé (un planificateur externe appelle /v1/internal/jobs/tick).
   */
  JOBS_INTERVAL_SECONDS: z.coerce.number().int().min(0).max(3600).default(0),
  /** Fichier JSON du compte de service Firebase (notifications push). Absent : pas de push. */
  FCM_SERVICE_ACCOUNT_FILE: z.string().optional().or(z.literal('').transform(() => undefined)),
});
export type Env = z.infer<typeof Env>;

let cached: Env | null = null;

/** Tests : relit process.env au prochain appel. */
export function resetEnvCache() {
  cached = null;
}

export function env(): Env {
  if (cached) return cached;
  const parsed = Env.safeParse(process.env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `- ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Configuration invalide :\n${lines.join('\n')}`);
  }
  const d = parsed.data;
  if (d.NODE_ENV === 'production' && !d.ADMIN_ENCRYPTION_KEY) {
    throw new Error('Configuration invalide : ADMIN_ENCRYPTION_KEY est obligatoire en production.');
  }
  if (
    d.NODE_ENV === 'production' &&
    (d.OTP_DEV_CODE || d.SMS_PROVIDER === 'console' || d.PAYMENT_PROVIDER === 'simulated' || d.ORDER_SIMULATION)
  ) {
    throw new Error(
      'Configuration invalide : OTP_DEV_CODE, SMS_PROVIDER=console, PAYMENT_PROVIDER=simulated et ORDER_SIMULATION sont interdits en production.',
    );
  }
  if (d.OTP_TEST_CODE) {
    console.warn('[sécurité] OTP_TEST_CODE actif : connexion sans SMS avec un code fixe, pour tous les numéros.');
  }
  if (d.SMS_PROVIDER === 'kingsms' && !(d.KINGSMS_API_KEY && d.KINGSMS_CLIENT_ID)) {
    throw new Error('Configuration invalide : SMS_PROVIDER=kingsms demande KINGSMS_API_KEY et KINGSMS_CLIENT_ID.');
  }
  if (d.MEDIA_STORAGE === 'supabase' && !(d.SUPABASE_URL && d.SUPABASE_SERVICE_ROLE_KEY)) {
    throw new Error('Configuration invalide : MEDIA_STORAGE=supabase demande SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY.');
  }
  cached = parsed.data;
  return cached;
}
