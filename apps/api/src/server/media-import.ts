import { log } from './log';
import type { MediaStorage } from './media';

export type ImportResult = { total: number; copied: number; skipped: number; failed: string[]; done: boolean };

/**
 * Copie les photos d'un stockage vers un autre (ex. Supabase → volume Railway). Rejouable : les
 * photos déjà présentes sont sautées. S'arrête au bout de `budgetMs` (done=false : relancer).
 */
export async function importMedia(
  source: MediaStorage & { list(): Promise<string[]> },
  target: MediaStorage,
  budgetMs = 45_000,
): Promise<ImportResult> {
  const started = Date.now();
  const keys = await source.list();
  const result: ImportResult = { total: keys.length, copied: 0, skipped: 0, failed: [], done: true };
  for (const key of keys) {
    if (Date.now() - started > budgetMs) {
      result.done = false;
      break;
    }
    if (await target.get(key)) {
      result.skipped++;
      continue;
    }
    try {
      const file = await source.get(key);
      if (!file) throw new Error('photo illisible');
      await target.put(key, file.data, file.contentType);
      result.copied++;
    } catch (error) {
      log.warn('photo non rapatriée', { key, error });
      result.failed.push(key);
    }
  }
  return result;
}
