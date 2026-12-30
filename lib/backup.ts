import { createHash } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { q, tx, type Tx } from "./db.ts";
import { getSetting } from "./repo.ts";
import { mailFrom, sendMail } from "./send.ts";

/**
 * Sauvegardes : une par jour, gardées dans la base (30 jours, puis une par mois pendant 6 mois).
 * Une copie par semaine peut aussi partir vers l'adresse Gmail du site, pour le cas où la base elle-même serait perdue.
 * Les comptes administrateur, les mots de passe et les liens personnels n'y sont pas : une restauration ne les change pas.
 */
const TABLES = ["authors", "studies", "study_authors", "changes"] as const;
type Table = (typeof TABLES)[number];
type Row = Record<string, unknown>;
type Content = { tables: Record<Table, Row[]>; settings: Row[] };
type File = { format: string; version: 1; made: string; hash: string } & Content;
export type Reason = "auto" | "manual" | "before" | "file";
export type Backup = { id: string; at: string; checked_at: string; reason: Reason; actor: string; authors: number; studies: number; size: number };

const FORMAT = "author-matic";
/** Vercel refuse les fichiers plus gros. Une base de mille auteurs reste loin de cette limite. */
export const MAX_FILE = 4_000_000;
export class BadBackup extends Error {}

const sha = (c: Content) => createHash("sha256").update(JSON.stringify([TABLES.map((t) => c.tables[t]), c.settings])).digest("hex");
const rows = async (t: Tx, sql: string) => (await q<{ r: string }>(sql, [], t)).map((x) => JSON.parse(x.r) as Row);

async function dump(t: Tx): Promise<Content> {
  await t.query("set local timezone='UTC'");
  const tables = {} as Content["tables"];
  for (const name of TABLES)
    tables[name] = await rows(t, `select to_jsonb(x)::text as r from ${name} x order by ${name === "study_authors" ? "study_id, author_id" : "id"}`);
  return { tables, settings: await rows(t, "select to_jsonb(x)::text as r from settings x where key in ('portal_token','public_url') order by key") };
}

const pack = (c: Content, made: string) => gzipSync(JSON.stringify({ format: FORMAT, version: 1, made, hash: sha(c), ...c } satisfies File), { level: 9 });
/** Ouvre une sauvegarde et vérifie qu'elle est entière et n'a pas été modifiée. */
export function unpack(data: Uint8Array): File {
  let f: File;
  try { f = JSON.parse(gunzipSync(data, { maxOutputLength: 200_000_000 }).toString("utf8")); } catch { throw new BadBackup("Ce fichier n’est pas une sauvegarde du site."); }
  if (f?.format !== FORMAT || f.version !== 1 || !TABLES.every((t) => Array.isArray(f.tables?.[t])) || !Array.isArray(f.settings) || Number.isNaN(Date.parse(f.made)))
    throw new BadBackup("Ce fichier n’est pas une sauvegarde du site.");
  if (sha(f) !== f.hash) throw new BadBackup("Cette sauvegarde est abîmée ou a été modifiée.");
  if (!f.tables.authors.length) throw new BadBackup("Cette sauvegarde est vide.");
  return f;
}

async function store(t: Tx, c: Content, reason: Reason, actor: string, made = new Date().toISOString()): Promise<string> {
  const hash = sha(c), data = pack(c, made);
  // Rien n'a changé depuis la dernière : on note seulement qu'elle est toujours à jour.
  const [last] = await q<{ id: string; hash: string }>("select id, hash from backups where reason<>'file' order by at desc limit 1", [], t);
  if (reason !== "file" && last?.hash === hash) { await t.query("update backups set checked_at=now() where id=$1", [last.id]); return last.id; }
  const [{ id }] = await q<{ id: string }>("insert into backups (at, reason, actor, authors, studies, size, hash, data) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id",
    [made, reason, actor, c.tables.authors.length, c.tables.studies.length, data.length, hash, data], t);
  // Tri : tout sur 30 jours, puis la dernière de chaque mois sur 6 mois. L'âge part du dernier jour où elle était encore à jour.
  await t.query(`delete from backups where checked_at < now() - interval '30 days' and id<>$1 and (checked_at < now() - interval '6 months'
    or id not in (select distinct on (date_trunc('month', checked_at)) id from backups order by date_trunc('month', checked_at), checked_at desc))`, [id]);
  return id;
}

export const makeBackup = (reason: "auto" | "manual", actor = "") => tx(async (t) => {
  await t.query("set transaction isolation level repeatable read"); // une photo cohérente, même si quelqu'un écrit au même moment
  const c = await dump(t);
  if (!c.tables.authors.length) throw new BadBackup("La base est vide : rien à sauvegarder.");
  return store(t, c, reason, actor);
});

/** Remet auteurs, études, réponses et historique dans l'état de la sauvegarde. L'état actuel est d'abord sauvegardé ; au moindre problème, tout est annulé. */
export async function restoreBackup(id: string, actor: string) {
  await tx(async (t) => {
    const [b] = await q<{ data: Uint8Array }>("select data from backups where id=$1", [id], t);
    if (!b) throw new BadBackup("Cette sauvegarde n’existe plus.");
    const f = unpack(b.data);
    // Avant l'ajout des registres, toute la base était TRIGISTRY.
    for (const a of f.tables.authors) a.registries ??= ["TRIGISTRY"];
    await t.query("lock table authors, studies, study_authors, changes, author_links in share row exclusive mode");
    const now = await dump(t);
    if (now.tables.authors.length) await store(t, now, "before", actor);
    const links = await rows(t, "select to_jsonb(x)::text as r from author_links x");
    const tokens = new Map(now.tables.studies.map((s) => [s.id, s.token]));

    await t.query("delete from studies");
    await t.query("delete from authors");
    for (const name of TABLES) {
      await fill(t, name, f.tables[name]);
      const back = new Map((await rows(t, `select to_jsonb(x)::text as r from ${name} x`)).map((r) => [keyOf(name, r), r]));
      const known = new Set(Object.keys(back.values().next().value ?? {}));
      // Relecture avant de valider.
      if (back.size !== f.tables[name].length || f.tables[name].some((r) => { const n = back.get(keyOf(name, r)); return !n || Object.keys(r).some((k) => known.has(k) && JSON.stringify(r[k]) !== JSON.stringify(n[k])); }))
        throw new Error(`Écart après restauration dans « ${name} »`);
    }
    // Un lien d'étude changé depuis reste changé, et les liens personnels déjà envoyés marchent toujours.
    for (const [study, token] of tokens) await t.query("update studies set token=$2 where id=$1", [study, token]);
    const has = { a: new Set(f.tables.authors.map((r) => r.id)), s: new Set(f.tables.studies.map((r) => r.id)) };
    await fill(t, "author_links", links.filter((l) => has.a.has(l.author_id) && (!l.study_id || has.s.has(l.study_id))));
    for (const s of f.settings) await t.query("insert into settings (key, value) values ($1,$2) on conflict (key) do nothing", [s.key, s.value]);
  });
}
const keyOf = (name: Table, r: Row) => String(name === "study_authors" ? `${r.study_id} ${r.author_id}` : r.id);
/** Seules les colonnes présentes des deux côtés sont remplies : une ancienne sauvegarde reste utilisable quand le site évolue. */
async function fill(t: Tx, name: Table | "author_links", list: Row[]) {
  if (!list.length) return;
  const cols = (await q<{ c: string }>("select column_name::text as c from information_schema.columns where table_schema='public' and table_name=$1", [name], t)).map((x) => x.c).filter((c) => c in list[0]).join(", ");
  for (let i = 0; i < list.length; i += 100)
    await t.query(`insert into ${name} (${cols}) select ${cols} from jsonb_populate_recordset(null::${name}, $1::text::jsonb)`, [JSON.stringify(list.slice(i, i + 100))]);
}

export const listBackups = () => q<Backup>("select id, at, checked_at, reason, actor, authors, studies, size from backups order by at desc");
export async function readBackup(id: string) {
  const [b] = await q<{ at: string; data: Uint8Array }>("select at, data from backups where id=$1", [id]);
  return b && { name: fileName(b.at), data: Buffer.from(b.data) };
}
const fileName = (at: string) => `Author-matic sauvegarde ${new Date(at).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" })}.json.gz`;
/** Ajoute à la liste une sauvegarde gardée ailleurs. Elle ne remplace rien tant qu'on ne la restaure pas. */
export async function addFile(data: Uint8Array, actor: string) {
  const f = unpack(data);
  await tx((t) => store(t, { tables: f.tables, settings: f.settings }, "file", actor, new Date(f.made).toISOString()));
}

// --- Automatique
/** Réserve la tâche si la dernière fois date d'au moins `hours` heures : deux visites simultanées ne la font qu'une fois. */
const claim = async (key: string, hours: number) => (await q(
  `insert into settings as s (key, value) values ($1, now()::text) on conflict (key) do update set value=excluded.value
   where s.value::timestamptz < now() - $2::int * interval '1 hour' returning key`, [key, hours])).length > 0;
const release = (key: string) => q("delete from settings where key=$1", [key]);

export async function mailCopy(id: string): Promise<boolean> {
  const b = await readBackup(id);
  if (!b) return false;
  const text = "Copie de sauvegarde du site. Gardez cet email : en cas de problème, ce fichier s’ajoute dans Réglages, partie Sauvegardes, puis se restaure.";
  return sendMail({ to: [mailFrom() || "site@example.org"], subject: b.name.replace(".json.gz", ""), text, html: `<p>${text}</p>`, attachments: [{ filename: b.name, content: b.data }] });
}
/** Appelé chaque nuit par Vercel, et à l'ouverture de l'accueil si une nuit a été manquée. Ne fait rien si c'est déjà fait. */
export async function autoBackup() {
  if (!(await claim("backup_auto", 20))) return;
  try {
    const id = await makeBackup("auto");
    if ((await getSetting("backup_mail")) === "on" && (await claim("backup_mailed", 24 * 7 - 4)) && !(await mailCopy(id))) await release("backup_mailed");
  } catch (e) {
    await release("backup_auto");
    if (!(e instanceof BadBackup)) throw e;
  }
}
/** Dernière fois où une sauvegarde était à jour. */
export const lastBackup = async () => (await q<{ at: string | null }>("select max(checked_at) as at from backups where reason<>'file'"))[0].at;
