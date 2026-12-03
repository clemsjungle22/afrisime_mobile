import './load-env';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client } from 'pg';
import { copyDatabase } from '../src/server/db/copy';

/**
 * Copie toutes les données d'une base vers une autre (ex. Supabase → Railway).
 *   Source : SOURCE_DATABASE_URL (par défaut DATABASE_URL de .env.local).
 *   Cible  : TARGET_DATABASE_URL (obligatoire). Les migrations y sont appliquées d'abord.
 *   --replace : écrase les données déjà présentes dans la cible (seconde copie, jour de la bascule).
 * La source n'est jamais modifiée.
 */
const host = (url: string) => {
  try {
    const u = new URL(url);
    return `${u.hostname}:${u.port || 5432}${u.pathname}`;
  } catch {
    return '(adresse illisible)';
  }
};

async function main() {
  const sourceUrl = process.env.SOURCE_DATABASE_URL || process.env.DATABASE_URL;
  const targetUrl = process.env.TARGET_DATABASE_URL;
  const replace = process.argv.includes('--replace');
  if (!sourceUrl || !targetUrl) throw new Error('Définissez TARGET_DATABASE_URL (et DATABASE_URL ou SOURCE_DATABASE_URL).');
  if (host(sourceUrl) === host(targetUrl)) throw new Error('La source et la cible sont la même base.');
  console.warn(`Source : ${host(sourceUrl)}\nCible  : ${host(targetUrl)}${replace ? '  (données écrasées)' : ''}\n`);

  const source = new Client({ connectionString: sourceUrl });
  const target = new Client({ connectionString: targetUrl });
  await source.connect();
  await target.connect();
  try {
    console.warn('Migrations de la cible…');
    await migrate(drizzle(target), { migrationsFolder: './drizzle' });
    const migrations = async (c: Client) =>
      Number((await c.query('select count(*) as n from drizzle.__drizzle_migrations')).rows[0].n);
    const [ms, mt] = [await migrations(source), await migrations(target)];
    if (ms !== mt) throw new Error(`Migrations : ${ms} sur la source, ${mt} sur la cible. Migrez la source d'abord.`);

    console.warn('Copie…');
    const counts = await copyDatabase(source, target, { replace, onProgress: (m) => console.warn(`  ${m}`) });
    const diff = counts.filter((c) => c.source !== c.target);
    const total = counts.reduce((n, c) => n + c.target, 0);
    console.warn(`\n✔ ${counts.length} tables, ${total} lignes copiées.`);
    if (diff.length) {
      console.warn('⚠ Écarts (la source a changé pendant la copie ?) :');
      for (const c of diff) console.warn(`  ${c.table} : source ${c.source}, cible ${c.target}`);
      process.exitCode = 2;
    } else console.warn('✔ Nombre de lignes identique dans chaque table.');
  } finally {
    await source.end();
    await target.end();
  }
}

main().catch((error: unknown) => {
  console.error('✘ Copie interrompue (la cible est inchangée) :', error instanceof Error ? error.message : error);
  process.exit(1);
});
