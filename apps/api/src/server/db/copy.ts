/**
 * Copie complète des données d'une base PostgreSQL vers une autre au schéma identique
 * (ex. Supabase → Railway). Sans pg_dump : uniquement du SQL, donc utilisable depuis Node.
 *
 * - Les valeurs passent en texte (`col::text` → `$1::type`) : aucune perte (json, dates, tableaux…).
 * - Source lue dans un instantané cohérent (REPEATABLE READ) ; cible écrite en UNE transaction :
 *   en cas d'erreur, la cible reste telle qu'elle était.
 * - Les séquences (bigserial) sont recalées sur le plus grand identifiant copié.
 */
export type Queryable = { query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }> };
export type TableCount = { table: string; source: number; target: number };

const q = (name: string) => `"${name.replace(/"/g, '""')}"`;
const PARAMS_PER_INSERT = 30_000;

async function rows<T>(db: Queryable, sql: string, params?: unknown[]) {
  return (await db.query(sql, params)).rows as T[];
}

async function tablesOf(db: Queryable) {
  const r = await rows<{ name: string }>(
    db,
    `select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' order by 1`,
  );
  return r.map((t) => t.name);
}

async function columnsOf(db: Queryable, table: string) {
  return rows<{ name: string; type: string }>(
    db,
    `select a.attname as name, format_type(a.atttypid, a.atttypmod) as type
     from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relname = $1 and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
     order by a.attnum`,
    [table],
  );
}

async function countOf(db: Queryable, table: string) {
  const [r] = await rows<{ n: string | number }>(db, `select count(*) as n from public.${q(table)}`);
  return Number(r!.n);
}

/** Parents avant enfants (clés étrangères), pour le cas où les contraintes ne peuvent être suspendues. */
async function insertOrder(db: Queryable, tables: string[]) {
  const edges = await rows<{ child: string; parent: string }>(
    db,
    `select c1.relname as child, c2.relname as parent from pg_constraint k
     join pg_class c1 on c1.oid = k.conrelid join pg_class c2 on c2.oid = k.confrelid
     join pg_namespace n on n.oid = k.connamespace
     where k.contype = 'f' and n.nspname = 'public'`,
  );
  const parents = new Map(tables.map((t) => [t, new Set<string>()]));
  for (const e of edges) if (e.child !== e.parent) parents.get(e.child)?.add(e.parent);
  const ordered: string[] = [];
  const seen = new Set<string>();
  const visit = (t: string, path: Set<string>) => {
    if (seen.has(t) || path.has(t)) return;
    path.add(t);
    for (const p of parents.get(t) ?? []) visit(p, path);
    path.delete(t);
    seen.add(t);
    ordered.push(t);
  };
  for (const t of tables) visit(t, new Set());
  return ordered;
}

async function serialColumns(db: Queryable, table: string) {
  const r = await rows<{ name: string }>(
    db,
    `select a.attname as name from pg_attribute a
     join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
     join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relname = $1 and pg_get_expr(d.adbin, d.adrelid) like 'nextval%'`,
    [table],
  );
  return r.map((c) => c.name);
}

export async function copyDatabase(
  source: Queryable,
  target: Queryable,
  options: { replace?: boolean; onProgress?: (message: string) => void } = {},
): Promise<TableCount[]> {
  const say = options.onProgress ?? (() => {});
  const tables = await tablesOf(target);
  const sourceTables = new Set(await tablesOf(source));
  const missing = tables.filter((t) => !sourceTables.has(t));
  const extra = [...sourceTables].filter((t) => !tables.includes(t));
  if (missing.length || extra.length)
    throw new Error(
      `Schémas différents (migrations à appliquer ?) : absentes de la source [${missing.join(', ')}], absentes de la cible [${extra.join(', ')}].`,
    );

  const columns = new Map<string, { name: string; type: string }[]>();
  for (const t of tables) {
    const cols = await columnsOf(target, t);
    const sourceCols = new Set((await columnsOf(source, t)).map((c) => c.name));
    const diff = cols.filter((c) => !sourceCols.has(c.name)).map((c) => c.name);
    if (diff.length || sourceCols.size !== cols.length)
      throw new Error(`Colonnes différentes pour la table ${t} (migrations à appliquer ?).`);
    columns.set(t, cols);
  }

  if (!options.replace) {
    const filled: string[] = [];
    for (const t of tables) if ((await countOf(target, t)) > 0) filled.push(t);
    if (filled.length)
      throw new Error(
        `La base cible contient déjà des données (${filled.join(', ')}). Relancez avec --replace pour les écraser.`,
      );
  }

  const order = await insertOrder(target, tables);
  await source.query('begin isolation level repeatable read read only');
  await target.query('begin');
  try {
    // Contraintes suspendues pendant le chargement si le compte le permet (superutilisateur).
    await target.query('savepoint replica');
    try {
      await target.query('set local session_replication_role = replica');
    } catch {
      await target.query('rollback to savepoint replica');
    }
    if (options.replace && tables.length)
      await target.query(`truncate ${tables.map((t) => `public.${q(t)}`).join(', ')} restart identity cascade`);

    for (const t of order) {
      const cols = columns.get(t)!;
      const list = cols.map((c) => q(c.name)).join(', ');
      const select = `select ${cols.map((c) => `${q(c.name)}::text as ${q(c.name)}`).join(', ')}
        from public.${q(t)} order by ctid limit $1 offset $2`;
      const batch = Math.max(1, Math.min(1000, Math.floor(PARAMS_PER_INSERT / cols.length)));
      let copied = 0;
      for (let offset = 0; ; offset += batch) {
        const page = await rows<Record<string, string | null>>(source, select, [batch, offset]);
        if (!page.length) break;
        const params: (string | null)[] = [];
        const values = page.map(
          (row) =>
            `(${cols
              .map((c) => {
                params.push(row[c.name] ?? null);
                return `$${params.length}::${c.type}`;
              })
              .join(', ')})`,
        );
        await target.query(`insert into public.${q(t)} (${list}) values ${values.join(', ')}`, params);
        copied += page.length;
        if (page.length < batch) break;
      }
      for (const col of await serialColumns(target, t)) {
        await target.query(
          `select setval(pg_get_serial_sequence($1, $2), coalesce(max(${q(col)}), 0) + 1, false) from public.${q(t)}`,
          [`public.${q(t)}`, col],
        );
      }
      say(`${t} : ${copied} ligne(s)`);
    }
    await target.query('commit');
  } catch (error) {
    await target.query('rollback').catch(() => {});
    throw error;
  } finally {
    await source.query('commit').catch(() => {});
  }

  const counts: TableCount[] = [];
  for (const t of tables) counts.push({ table: t, source: await countOf(source, t), target: await countOf(target, t) });
  return counts;
}
