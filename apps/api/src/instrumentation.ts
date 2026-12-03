/** Démarrage du serveur Next.js (une fois par processus). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { env } = await import('./server/env');
  const seconds = env().JOBS_INTERVAL_SECONDS;
  if (!seconds) return;
  const [{ startJobs }, { getDb }] = await Promise.all([
    import('./server/jobs-scheduler'),
    import('./server/db/client'),
  ]);
  startJobs(getDb, seconds);
}
