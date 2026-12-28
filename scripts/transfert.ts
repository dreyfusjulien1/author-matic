/**
 * Copie toute la base de cet ordinateur (data/pg) vers la base en ligne, une seule fois.
 * L'adresse de Neon se met dans .env.transfert (jamais envoyé sur GitHub) : TRANSFER_URL=postgresql://…
 * Le site local doit être fermé. Rien n'est écrit si la base en ligne contient déjà des données.
 */
import { existsSync } from "node:fs";
import { migrate, openLocal, openPostgres, type Tx } from "../lib/db.ts";

const TABLES = { admins: "id", authors: "id", studies: "id", study_authors: "study_id, author_id", changes: "id", settings: "key" } as const;
const stop = (why: string): never => { console.error(why); process.exit(1); };

const url = process.env.TRANSFER_URL ?? stop("Adresse de la base en ligne absente : ajoutez TRANSFER_URL=… dans le fichier .env.transfert.");
if (await fetch("http://localhost:3210/connexion").then(() => true, () => false)) stop("Le site est encore ouvert sur cet ordinateur. Fermez-le, puis relancez.");
if (!existsSync(process.env.DATA_DIR ? `${process.env.DATA_DIR}/pg` : "data/pg")) stop("Aucune base sur cet ordinateur.");

const read = async (t: Tx, table: string, key: string) =>
  ((await t.query(`select to_jsonb(x)::text as r from ${table} x order by ${key}::text`.replace("study_id, author_id::text", "study_id::text, author_id::text"))).rows as { r: string }[]).map((x) => x.r);

const from = await migrate(await openLocal()), to = await migrate(await openPostgres(url));
try {
  await from.query("set timezone='UTC'");
  const src = new Map<string, string[]>();
  for (const [table, key] of Object.entries(TABLES)) src.set(table, await read(from, table, key));
  if (!src.get("authors")!.length) throw new Error("La base de cet ordinateur est vide.");
  if (!(await from.query("select 1 from admins where password<>''")).rows.length) throw new Error("Créez d'abord votre compte sur le site de cet ordinateur : en ligne, ce n'est pas possible.");
  await to.transaction(async (t) => {
    await t.query("set local timezone='UTC'");
    await t.query("lock table authors, admins, studies in exclusive mode");
    for (const table of ["admins", "authors", "studies"])
      if ((await t.query(`select 1 from ${table} limit 1`)).rows.length) throw new Error("La base en ligne contient déjà des données : rien n'a été copié.");
    await t.query("delete from settings");
    for (const [table, key] of Object.entries(TABLES)) {
      const rows = src.get(table)!;
      for (let i = 0; i < rows.length; i += 100)
        await t.query(`insert into ${table} select * from jsonb_populate_recordset(null::${table}, $1::text::jsonb)`, [`[${rows.slice(i, i + 100).join(",")}]`]);
      const back = await read(t, table, key);
      // La copie est relue avant d'être validée : au moindre écart, tout est annulé.
      if (back.length !== rows.length || back.some((r, n) => r !== rows[n])) throw new Error(`Écart après copie dans « ${table} » : tout a été annulé.`);
      console.log(`${table} : ${rows.length} lignes copiées et vérifiées`);
    }
    // Les liens envoyés aux auteurs utilisent toujours l'adresse principale du site.
    if (process.env.PUBLIC_URL) await t.query("insert into settings (key, value) values ('public_url',$1) on conflict (key) do update set value=excluded.value", [process.env.PUBLIC_URL]);
  });
  console.log("Transfert terminé. La base de cet ordinateur n'a pas été modifiée.");
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
} finally { await from.close(); await to.close(); }
