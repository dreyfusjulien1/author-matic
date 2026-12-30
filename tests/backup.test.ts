import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";

// Base jetable : jamais celle de l'ordinateur ni celle du site.
mkdirSync("data", { recursive: true });
const dir = mkdtempSync("data/controle-");
process.env.DATA_DIR = dir;
delete process.env.DATABASE_URL;
const { getDb, q } = await import("../lib/db.ts");
const { addFile, autoBackup, BadBackup, listBackups, makeBackup, readBackup, restoreBackup, unpack } = await import("../lib/backup.ts");
after(async () => { await (await getDb()).close(); rmSync(dir, { recursive: true, force: true }); });

const state = async () => JSON.stringify(await Promise.all(["authors", "study_authors", "changes"].map((t) => q(`select to_jsonb(x)::text as r from ${t} x order by 1`))));

test("une base vide ne crée pas de sauvegarde", async () => {
  await autoBackup();
  assert.equal((await listBackups()).length, 0);
});

let ada = "", study = "", first = "", before = "";
test("sauvegarder, tout perdre, puis tout retrouver", async () => {
  [{ id: ada }] = await q<{ id: string }>(`insert into authors (last_name, first_name, emails, affiliations, interests, coi) values ('Exemple','Ada','ada@example.org','["Hôpital « A », Paris"]','[{"entity":"Acme","category":4}]','some') returning id`);
  const [{ id: bob }] = await q<{ id: string }>("insert into authors (last_name, verified_at) values ('Essai', now()) returning id");
  [{ id: study }] = await q<{ id: string }>("insert into studies (token, title) values ('jeton-de-depart','Étude') returning id");
  for (const [i, a] of [ada, bob].entries()) await q(`insert into study_authors (study_id, author_id, position, status, snapshot) values ($1,$2,$3,'confirmed','{"a":1}')`, [study, a, i]);
  await q("insert into changes (author_id, source, summary, after) values ($1,'admin','Création','{}')", [ada]);
  await q("insert into author_links (token, author_id, study_id, until) values ('lien-ada',$1,$2, now() + interval '9 days'), ('lien-bob',$3,null, now() + interval '9 days')", [ada, study, bob]);
  await q("insert into admins (name, email, password) values ('Admin','admin@example.org','x:y')");
  before = await state();
  first = await makeBackup("manual", "Admin");

  await q("update studies set token='jeton-change'");
  await q("delete from authors where id=$1", [bob]);
  await q("update authors set last_name='Faux'");
  await q("insert into authors (last_name) values ('Intrus')");
  await restoreBackup(first, "Admin");

  assert.equal(await state(), before);
  assert.deepEqual(await q("select token from studies"), [{ token: "jeton-change" }]);
  assert.deepEqual(await q("select token from author_links"), [{ token: "lien-ada" }]); // celui de Bob avait disparu avec sa fiche
  assert.deepEqual(await q("select password from admins"), [{ password: "x:y" }]);
  assert.deepEqual((await listBackups()).map((b) => [b.reason, b.authors]), [["before", 2], ["manual", 2]]);
});

test("une étude supprimée par erreur revient, et on peut annuler la restauration", async () => {
  const id = await makeBackup("manual");
  await q("delete from studies");
  await restoreBackup(id, "Admin");
  assert.equal(await state(), before);
  const undo = (await listBackups()).find((b) => b.reason === "before" && !b.studies)!;
  await restoreBackup(undo.id, "Admin");
  assert.equal((await q("select 1 from studies")).length, 0);
  await restoreBackup(id, "Admin");
  assert.equal(await state(), before);
});

test("sans changement, la sauvegarde n'est pas répétée", async () => {
  const a = await makeBackup("manual"), n = (await listBackups()).length;
  assert.equal(await makeBackup("auto"), a);
  await Promise.all([autoBackup(), autoBackup()]);
  assert.equal((await listBackups()).length, n);
});

test("un fichier abîmé, modifié ou étranger est refusé ; un fichier sain se restaure", async () => {
  const { data } = (await readBackup(first))!;
  const edited = JSON.parse(gunzipSync(data).toString()); edited.tables.authors[0].last_name = "Autre";
  for (const bad of [Buffer.from("bonjour"), data.subarray(0, 200), gzipSync("{}"), gzipSync("null"), gzipSync(JSON.stringify(edited))]) await assert.rejects(addFile(bad, "Admin"), BadBackup);
  assert.doesNotMatch(gunzipSync(data).toString(), /admin@example|x:y|lien-ada/); // ni compte, ni mot de passe, ni lien personnel
  await addFile(data, "Admin");
  await q("update authors set last_name='Faux'");
  await restoreBackup((await listBackups()).find((b) => b.reason === "file")!.id, "Admin");
  assert.equal(await state(), before);
});

test("une restauration qui échoue ne change rien", async () => {
  const f = unpack((await readBackup(first))!.data);
  const { createHash } = await import("node:crypto");
  f.tables.study_authors[1].author_id = "00000000-0000-4000-8000-000000000000"; // auteur inconnu
  const names = ["authors", "studies", "study_authors", "changes"] as const;
  f.hash = createHash("sha256").update(JSON.stringify([names.map((t) => f.tables[t]), f.settings])).digest("hex");
  await q("update backups set data=$2 where id=$1", [first, gzipSync(JSON.stringify(f))]);
  const n = (await listBackups()).length;
  await assert.rejects(restoreBackup(first, "Admin"));
  assert.equal(await state(), before);
  assert.equal((await listBackups()).length, n);
});

test("une ancienne sauvegarde reste utilisable quand une colonne est ajoutée", async () => {
  const id = await makeBackup("manual");
  await q("alter table authors add column essai text not null default 'vide'");
  await restoreBackup(id, "Admin");
  assert.deepEqual(await q("select distinct essai from authors"), [{ essai: "vide" }]);
  await q("alter table authors drop column essai");
});

test("les fiches d'avant les registres sont TRIGISTRY, les nouvelles à choisir, et une sauvegarde garde les deux", async () => {
  const id = await makeBackup("manual"), f = unpack((await readBackup(id))!.data);
  assert.deepEqual(f.tables.authors[0].registries, []);
  for (const a of f.tables.authors) delete a.registries; // sauvegarde faite avant l'ajout des registres
  const { createHash } = await import("node:crypto"), names = ["authors", "studies", "study_authors", "changes"] as const;
  f.hash = createHash("sha256").update(JSON.stringify([names.map((t) => f.tables[t]), f.settings])).digest("hex");
  await q("update backups set data=$2 where id=$1", [id, gzipSync(JSON.stringify(f))]);
  await restoreBackup(id, "Admin");
  assert.deepEqual(await q("select distinct registries from authors"), [{ registries: ["TRIGISTRY"] }]);
  await q("update authors set registries='[\"TRIGISTRY\",\"MITRACURE\"]' where id=$1", [ada]);
  const both = await makeBackup("manual");
  await q("update authors set registries='[]'");
  await restoreBackup(both, "Admin");
  assert.deepEqual(await q("select registries from authors where id=$1", [ada]), [{ registries: ["TRIGISTRY", "MITRACURE"] }]);
});

test("les vieilles sauvegardes sont triées, jamais la dernière bonne", async () => {
  await q("delete from backups");
  const old = await makeBackup("manual");
  await q("update backups set at=now() - interval '400 days', checked_at=now() - interval '1 day'");
  for (const days of [40, 41, 42, 250]) await q("insert into backups (at, checked_at, reason, authors, studies, size, hash, data) select d, d, 'auto', 1, 1, 1, $1, '' from (select date_trunc('month', now() - interval '70 days') + interval '20 days' - $1::int * interval '1 day' + interval '40 days' as d) x", [days]);
  await q("update authors set note='nouveau' where id=$1", [ada]);
  const now = await makeBackup("auto"), left = (await listBackups()).map((b) => b.id);
  assert.ok(left.includes(old) && left.includes(now));
  assert.equal(left.length, 3); // 40, 41 et 42 jours : une seule gardée pour ce mois ; 250 jours : retirée
});
