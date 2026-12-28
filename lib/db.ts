import path from "node:path";
import { mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { SCHEMA } from "./schema.ts";

/**
 * En ligne : Postgres de Neon, dont l'adresse est dans DATABASE_URL.
 * Sur un ordinateur, sans DATABASE_URL : Postgres embarqué, stocké dans data/pg.
 */
export type Tx = { query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }> };
export type Db = Tx & { exec(sql: string): Promise<unknown>; transaction<T>(fn: (t: Tx) => Promise<T>): Promise<T>; close(): Promise<void> };

export const online = () => !!process.env.DATABASE_URL;

const LOST = /terminat|ECONNRESET|EPIPE|connection.*(closed|ended)|not queryable/i;
/** Connexion coupée pendant le sommeil de la base : on reprend avec une autre. Réservé à ce qui n'écrit rien. */
async function again<T>(run: () => Promise<T>): Promise<T> {
  for (let left = 6; ; left--) {
    try { return await run(); } catch (e) { if (!left || !LOST.test(`${(e as { code?: string }).code} ${(e as Error).message}`)) throw e; }
  }
}

export async function openPostgres(url: string): Promise<Db> {
  const { default: pg } = await import("pg");
  const { attachDatabasePool } = await import("@vercel/functions");
  const pool = new pg.Pool({ connectionString: url, max: 5, idleTimeoutMillis: 5000, connectionTimeoutMillis: 15000 });
  // Neon coupe les connexions inactives quand la base s'endort : sans cet écouteur, le site s'arrêterait.
  pool.on("error", (e) => console.error("Connexion à la base perdue :", e.message));
  attachDatabasePool(pool);
  return {
    query: (sql, params) => (/^\s*select/i.test(sql) ? again(() => pool.query(sql, params)) : pool.query(sql, params)),
    exec: (sql) => pool.query(sql),
    async transaction(fn) {
      const c = await again(async () => {
        const x = await pool.connect();
        try { await x.query("begin"); return x; } catch (e) { x.release(e as Error); throw e; }
      });
      let broken: Error | undefined;
      try {
        const out = await fn({ query: (sql, params) => c.query(sql, params) });
        await c.query("commit");
        return out;
      } catch (e) {
        await c.query("rollback").catch((x) => { broken = x; });
        throw e;
      } finally { c.release(broken); }
    },
    close: () => pool.end(),
  };
}
export async function openLocal(dir = path.join(/* turbopackIgnore: true */ process.cwd(), process.env.DATA_DIR ?? "data", "pg")): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  mkdirSync(dir, { recursive: true });
  return (await PGlite.create(dir)) as unknown as Db;
}

const VERSION = createHash("sha256").update(SCHEMA).digest("hex").slice(0, 16);
/** Crée ou complète les tables, une seule fois par version du schéma, même si plusieurs copies du site démarrent ensemble. */
export async function migrate(db: Db) {
  const [{ t }] = (await db.query("select to_regclass('settings')::text as t")).rows as { t: string | null }[];
  if (t && (await db.query("select 1 from settings where key='schema' and value=$1", [VERSION])).rows.length) return db;
  await db.transaction(async (x) => {
    await x.query("select pg_advisory_xact_lock(4206)");
    for (const sql of SCHEMA.split(/;\s*\n/)) if (sql.trim()) await x.query(sql);
    await x.query("insert into settings (key, value) values ('schema',$1) on conflict (key) do update set value=excluded.value", [VERSION]);
  });
  return db;
}

async function open() {
  if (process.env.DATABASE_URL) return migrate(await openPostgres(process.env.DATABASE_URL));
  if (process.env.VERCEL) throw new Error("DATABASE_URL manque dans les réglages Vercel : le site n'a pas de base de données.");
  return migrate(await openLocal());
}
const g = globalThis as unknown as { __db?: Promise<Db> };
// Une ouverture ratée n'est pas gardée : la visite suivante réessaie.
export const getDb = () => (g.__db ??= open().catch((e) => { g.__db = undefined; throw e; }));

const iso = (rows: unknown[]) =>
  rows.map((r) => Object.fromEntries(Object.entries(r as object).map(([k, v]) => [k, v instanceof Date ? v.toISOString() : v])));

export async function q<T = Record<string, unknown>>(sql: string, params: unknown[] = [], on?: Tx): Promise<T[]> {
  const res = await (on ?? (await getDb())).query(sql, params);
  return iso(res.rows) as T[];
}
export const tx = async <T>(fn: (t: Tx) => Promise<T>) => (await getDb()).transaction(fn);
