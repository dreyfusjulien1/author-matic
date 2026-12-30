import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";

// Base jetable : jamais celle de l'ordinateur ni celle du site.
mkdirSync("data", { recursive: true });
const dir = mkdtempSync("data/controle-");
process.env.DATA_DIR = dir;
delete process.env.DATABASE_URL;
const { getDb, q } = await import("../lib/db.ts");
const { enrollFromStudy } = await import("../lib/enroll.ts");
after(async () => { await (await getDb()).close(); rmSync(dir, { recursive: true, force: true }); });

const author = async (...registries: string[]) => (await q<{ id: string }>("insert into authors (last_name, registries) values ('Exemple',$1::text::jsonb) returning id", [JSON.stringify(registries)]))[0].id;
const of = async (id: string) => (await q<{ registries: string[] }>("select registries from authors where id=$1", [id]))[0].registries;
const study = async (collective: string, people: [string, string][]) => {
  const [{ id }] = await q<{ id: string }>("insert into studies (token, title, collective) values ($1,'Étude',$2) returning id", [Math.random().toString(36), collective]);
  for (const [i, [a, status]] of people.entries()) await q("insert into study_authors (study_id, author_id, position, status) values ($1,$2,$3,$4)", [id, a, i, status]);
  return id;
};

test("un auteur rejoint le registre de l'étude, dans les deux sens, sans quitter le sien", async () => {
  const tri = await author("TRIGISTRY"), mitra = await author("MITRACURE"), both = await author("TRIGISTRY", "MITRACURE"), none = await author();
  await enrollFromStudy(await study("MITRACURE", [[tri, "pending"], [both, "confirmed"], [none, "pending"]]), null);
  await enrollFromStudy(await study("TRIGISTRY", [[mitra, "confirmed"]]), null);
  assert.deepEqual(await Promise.all([tri, mitra, both, none].map(of)), [["TRIGISTRY", "MITRACURE"], ["MITRACURE", "TRIGISTRY"], ["TRIGISTRY", "MITRACURE"], ["MITRACURE"]]);
});

test("ni les refus, ni les demandes en attente, ni les personnes non concernées", async () => {
  const no = await author("TRIGISTRY"), asked = await author("TRIGISTRY"), other = await author("TRIGISTRY"), added = await author("TRIGISTRY");
  await enrollFromStudy(await study("MITRACURE", [[no, "declined"], [asked, "requested"], [other, "pending"], [added, "pending"]]), [no, asked, added]);
  assert.deepEqual(await Promise.all([no, asked, other, added].map(of)), [["TRIGISTRY"], ["TRIGISTRY"], ["TRIGISTRY"], ["TRIGISTRY", "MITRACURE"]]);
});

test("une étude sans registre, ou qui cite les deux, ne change rien", async () => {
  const a = await author("TRIGISTRY");
  for (const c of ["", "Autre groupe", "TRIGISTRY et MITRACURE"]) await enrollFromStudy(await study(c, [[a, "pending"]]), null);
  assert.deepEqual(await of(a), ["TRIGISTRY"]);
});
