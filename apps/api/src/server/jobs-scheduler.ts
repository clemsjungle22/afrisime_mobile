import type { Db } from './db/client';
import { tick } from './jobs';
import { log } from './log';

/**
 * Serveur permanent (Railway) : lance la tâche périodique toutes les `seconds` secondes, sans
 * planificateur externe. Un tour ne démarre jamais tant que le précédent n'est pas fini.
 * Une seule instance de l'API doit l'activer (JOBS_INTERVAL_SECONDS), sinon les tours se doublent.
 */
export function startJobs(getDb: () => Db, seconds: number, run: typeof tick = tick) {
  let running = false;
  const once = async () => {
    if (running) return;
    running = true;
    try {
      const result = await run(getDb());
      log.debug('tâche périodique', result);
    } catch (error) {
      log.error('tâche périodique en échec', { error });
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => void once(), seconds * 1000);
  // Le minuteur ne doit pas empêcher le processus de s'arrêter (redéploiement).
  timer.unref();
  log.info('tâches périodiques activées', { everySeconds: seconds });
  return { stop: () => clearInterval(timer), once };
}
