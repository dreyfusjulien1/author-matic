import test, { after, mock } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";

// Base jetable : jamais celle de l'ordinateur ni celle du site.
mkdirSync("data", { recursive: true });
const dir = mkdtempSync("data/controle-");
process.env.DATA_DIR = dir;
delete process.env.DATABASE_URL;
const { getDb, q, tx } = await import("../lib/db.ts");
const { cleanOrcid, orcidQuery, pickOrcid } = await import("../lib/orcid.ts");
const { findOrcids } = await import("../lib/orcid-fill.ts");
const { saveProfile } = await import("../lib/save.ts");
const { cleanProfile } = await import("../lib/validate.ts");
const { toProfile } = await import("../lib/types.ts");
type Author = import("../lib/types.ts").Author;
after(async () => { await (await getDb()).close(); rmSync(dir, { recursive: true, force: true }); });

const ID = "0000-0002-1825-0097"; // personne fictive d'ORCID
const found = (id: string, first: string, last: string, ...places: string[]) => ({ "orcid-id": id, "given-names": first, "family-names": last, "credit-name": null, "other-name": [], email: [] as string[], "institution-name": places });
const who = { first_name: "Ada B.", last_name: "Exemple", emails: "ada@example.org", country: "France", center: "Lille CHU", affiliations: ["Department of Cardiology, Lille University Hospital, France"] };

test("un ORCID est remis en forme, et refusé si sa clé est fausse", () => {
  for (const x of [ID, `https://orcid.org/${ID}`, "0000000218250097", ` ${ID.replaceAll("-", " ")} `]) assert.equal(cleanOrcid(x), ID);
  assert.equal(cleanOrcid(" "), "");
  for (const x of ["0000-0002-1825-0098", "123", "bonjour"]) assert.equal(cleanOrcid(x), null);
});

test("un homonyme n'est jamais choisi tout seul", () => {
  const sure = (...l: ReturnType<typeof found>[]) => pickOrcid(who, l);
  assert.equal(sure(found("A", "Ada", "Exemple", "CHU de Lille")).sure, "A");
  assert.equal(sure(found("A", "Ada", "Exemple", "University Hospital, France")).sure, ""); // mots trop courants
  assert.deepEqual(sure(found("A", "Ada", "Exemple")), { sure: "", hints: [{ orcid: "A", name: "Ada Exemple", places: [] }] });
  assert.equal(sure(found("A", "Ada", "Exemple", "Lille"), found("B", "Ada", "Exemple", "Lille")).sure, "");
  assert.deepEqual(sure(found("A", "Adam", "Exemple", "Lille")).hints, []);
  assert.equal(sure({ ...found("A", "Ada", "Exemple"), email: ["Ada@example.org"] }).sure, "A");
  assert.equal(pickOrcid(who, [found("A", "Ada", "Exemple", "Lille")], 80).sure, ""); // liste incomplète
  assert.equal(orcidQuery({ first_name: "Zoé \"", last_name: "Été" }), "family-name:(\"Été\" OR \"ete\") AND given-names:(\"Zoé\" OR \"zoe\")");
  assert.equal(orcidQuery({ first_name: "A.", last_name: "Exemple" }), null);
});

const read = async (id: string) => (await q<Author>("select * from authors where id=$1", [id]))[0];
test("trouvé une fois, retirable, et jamais remis tout seul", async () => {
  const calls: string[] = [];
  mock.method(globalThis, "fetch", async (u: string) => { calls.push(u); return Response.json({ "expanded-result": [found(ID, "Ada", "Exemple", "CHU de Lille")], "num-found": 1 }); });
  const blank = cleanProfile({ ...who, title: "", degrees: "MD", group_type: null, coi: "none", interests: [], coi_statement: "" });
  const save = (id: string | null, p: Parameters<typeof saveProfile>[2], verified = false) => tx((t) => saveProfile(t, id, p, { source: verified ? "author" : "admin", verified }));
  const id = await save(null, blank);
  await findOrcids(id);
  let a = await read(id);
  assert.deepEqual([a.orcid, a.orcid_auto, a.verified_at], [ID, true, null]);
  assert.ok(calls.length === 1 && !decodeURIComponent(calls[0]).includes("example.org")); // l'email ne sort pas

  await save(id, blank); // page ouverte avant l'ajout du champ : l'ORCID reste
  assert.equal((await read(id)).orcid, ID);
  await save(id, toProfile(a), true); // l'auteur confirme
  a = await read(id);
  assert.deepEqual([a.orcid, a.orcid_auto], [ID, false]);

  await save(id, { ...toProfile(a), orcid: "" });
  await findOrcids(id);
  assert.deepEqual([(await read(id)).orcid, calls.length], ["", 1]);
  await save(id, { ...toProfile(a), orcid: "", last_name: "Autre" }); // nom corrigé : on cherche à nouveau
  await findOrcids(id);
  assert.deepEqual([(await read(id)).orcid, calls.length], ["", 2]);
});

test("un ORCID saisi puis effacé à la main n'est pas cherché, et une panne laisse la fiche à chercher", async () => {
  const p = cleanProfile({ ...who, title: "", degrees: "", group_type: null, coi: "none", interests: [], coi_statement: "", orcid: `https://orcid.org/${ID}` });
  const id = await tx((t) => saveProfile(t, null, p, { source: "admin", verified: false }));
  assert.equal((await read(id)).orcid, ID);
  await tx((t) => saveProfile(t, id, { ...p, orcid: "" }, { source: "admin", verified: false }));
  assert.ok((await read(id)).orcid_checked);

  mock.method(globalThis, "fetch", async () => new Response("", { status: 503 }));
  const other = await tx((t) => saveProfile(t, null, { ...p, orcid: "" }, { source: "admin", verified: false }));
  await assert.rejects(findOrcids(other));
  assert.equal((await read(other)).orcid_checked, null);
});
