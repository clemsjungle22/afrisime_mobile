import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { copyDatabase } from '@/server/db/copy';
import * as s from '@/server/db/schema';
import { seedDatabase } from '@/server/db/seed';
import { POST as importRoute } from '@/app/v1/internal/media/import/route';
import { resetEnvCache } from '@/server/env';
import { diskStorage, type MediaStorage, setMediaStorage } from '@/server/media';
import { importMedia } from '@/server/media-import';
import { startJobs } from '@/server/jobs-scheduler';
import { createTestDb } from './pglite';

describe('copie de base (Supabase → Railway)', () => {
  let source: Awaited<ReturnType<typeof createTestDb>>;
  let target: Awaited<ReturnType<typeof createTestDb>>;

  beforeAll(async () => {
    [source, target] = await Promise.all([createTestDb(), createTestDb()]);
    await seedDatabase(source.db);
    // Une table à bigserial et des colonnes json / dates / tableaux.
    await source.db.insert(s.customers).values({
      id: 'usr_copie',
      phone: '+22890000999',
      firstName: 'Ama « guillemets »',
      lastName: "O'Neil",
    });
  });
  afterAll(async () => {
    await Promise.all([source.close(), target.close()]);
  });

  it('copie toutes les lignes à l’identique et recale les séquences', async () => {
    const counts = await copyDatabase(source.client, target.client);
    expect(counts.length).toBeGreaterThan(40);
    expect(counts.every((c) => c.source === c.target)).toBe(true);
    expect(counts.reduce((n, c) => n + c.target, 0)).toBeGreaterThan(50);

    const dump = (db: typeof source.client, table: string) =>
      db.query(`select * from public."${table}" order by 1`).then((r) => r.rows);
    for (const table of ['products', 'categories', 'customers', 'agencies', 'app_settings']) {
      expect(await dump(target.client, table)).toEqual(await dump(source.client, table));
    }

    // Séquences recalées : le prochain identifiant dépasse le plus grand identifiant copié.
    const serials = await target.client.query<{ table: string; col: string }>(
      `select c.relname as table, a.attname as col from pg_attribute a
       join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
       join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and pg_get_expr(d.adbin, d.adrelid) like 'nextval%'`,
    );
    expect(serials.rows.length).toBeGreaterThan(0);
    let checked = 0;
    for (const { table, col } of serials.rows) {
      const max = (await target.client.query<{ m: number | null }>(`select max("${col}")::int as m from public."${table}"`))
        .rows[0]!.m;
      if (max === null) continue;
      const next = (
        await target.client.query<{ n: number }>(`select nextval(pg_get_serial_sequence('public."${table}"', '${col}'))::int as n`)
      ).rows[0]!.n;
      expect(next).toBeGreaterThan(max);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('refuse d’écraser une cible déjà remplie sans --replace, sauf demandé', async () => {
    await expect(copyDatabase(source.client, target.client)).rejects.toThrow(/--replace/);
    const before = (await copyDatabase(source.client, target.client, { replace: true })).find((c) => c.table === 'customers')!;
    await source.db.insert(s.customers).values({ id: 'usr_copie_2', phone: '+22890000998', firstName: 'Kofi', lastName: 'B' });
    const counts = await copyDatabase(source.client, target.client, { replace: true });
    expect(counts.find((c) => c.table === 'customers')).toMatchObject({ source: before.source + 1, target: before.source + 1 });
    expect(counts.every((c) => c.source === c.target)).toBe(true);
  });
});

function memoryStorage(initial: Record<string, string> = {}) {
  const files = new Map<string, Buffer>(Object.entries(initial).map(([k, v]) => [k, Buffer.from(v)]));
  const storage: MediaStorage & { list(): Promise<string[]> } = {
    async list() {
      return [...files.keys()];
    },
    async put(key, data) {
      files.set(key, data);
    },
    async get(key) {
      const data = files.get(key);
      return data ? { data, contentType: 'image/webp' } : null;
    },
    async remove(key) {
      files.delete(key);
    },
  };
  return { storage, files };
}

describe('rapatriement des photos', () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'afrisime-media-'));
  });
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('copie vers le disque, saute ce qui est déjà là, reprend après le temps imparti', async () => {
    const { storage: source } = memoryStorage({
      'products/riz.webp': 'riz',
      'kyc/piece.webp': 'piece',
      'claims/sac.webp': 'sac',
    });
    const disk = diskStorage(dir);
    await disk.put('products/riz.webp', Buffer.from('riz'), 'image/webp');

    const partial = await importMedia(source, disk, -1);
    expect(partial).toMatchObject({ total: 3, copied: 0, done: false });

    const full = await importMedia(source, disk);
    expect(full).toMatchObject({ total: 3, copied: 2, skipped: 1, failed: [], done: true });
    expect((await disk.get('kyc/piece.webp'))?.data.toString()).toBe('piece');
    expect((await importMedia(source, disk)).copied).toBe(0);
  });

  it('route protégée par CRON_SECRET, refusée sans configuration', async () => {
    const res = await importRoute(new Request('http://localhost/v1/internal/media/import', { method: 'POST' }));
    expect(res.status).toBe(404);

    vi.stubEnv('CRON_SECRET', 'secret-du-planificateur-0123456789abcdef');
    vi.stubEnv('MEDIA_STORAGE', 'auto');
    resetEnvCache();
    setMediaStorage(memoryStorage().storage);
    try {
      const res2 = await importRoute(
        new Request('http://localhost/v1/internal/media/import', {
          method: 'POST',
          headers: { authorization: 'Bearer secret-du-planificateur-0123456789abcdef' },
        }),
      );
      expect(res2.status).toBe(422);
    } finally {
      setMediaStorage(null);
      vi.unstubAllEnvs();
      resetEnvCache();
    }
  });
});

describe('tâches périodiques du serveur', () => {
  it('un tour à la fois, les erreurs n’arrêtent pas le planificateur', async () => {
    let calls = 0;
    let release!: () => void;
    const run = vi.fn(async () => {
      calls++;
      if (calls === 2) throw new Error('panne');
      await new Promise<void>((r) => (release = r));
      return { paymentsChecked: 0, contributionsChecked: 0, carnetsClosed: 0, ordersExpired: 0, ordersAdvanced: 0 };
    });
    const jobs = startJobs(() => ({}) as never, 3600, run as never);
    try {
      const first = jobs.once();
      await jobs.once(); // ignoré : le premier tour n'est pas fini
      expect(run).toHaveBeenCalledTimes(1);
      release();
      await first;
      await jobs.once(); // panne journalisée
      const third = jobs.once();
      release();
      await third;
      expect(run).toHaveBeenCalledTimes(3);
    } finally {
      jobs.stop();
    }
  });
});
