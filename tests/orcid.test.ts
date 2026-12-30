import test, { after, mock } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";

// Base jetable : jamais celle de l'ordinateur ni celle du site.
mkdirSync("data", { recursive: true });
const dir = mkdtempSync("data/controle-");
process.env.DATA_DIR = dir;
delete process.env.DATABASE_URL;
const { getDb, q, tx } = await import("../lib/db.ts");
const { cleanOrcid, decide, orcidQuery } = await import("../lib/orcid.ts");
const { findOrcid, findOrcids } = await import("../lib/orcid-fill.ts");
const { lookup } = await import("../lib/orcid-search.ts");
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

type Candidate = import("../lib/orcid.ts").Candidate;
const one = (orcid: string, places: string[] = [], titles: string[] = [], mails: string[] = []): Candidate => ({ orcid, name: "Ada Exemple", places, mails, titles });
const HEART = "Mitral valve repair @ Heart", ROCKS = Array(5).fill("Volcanic rocks @ Geology");

test("un homonyme n'est jamais choisi tout seul", () => {
  const sure = (list: Candidate[], common = false) => decide(who, list, common).sure;
  assert.equal(sure([one("A", ["CHU de Lille"])]), "A"); // même établissement
  assert.equal(sure([one("A", [], [HEART])]), "A"); // publie dans le domaine
  assert.equal(sure([one("A", [], [HEART]), one("B", [], ROCKS)]), "A");
  assert.equal(sure([one("A", [], [], ["Ada@example.org"]), one("B", ["Lille"], [HEART])]), "A");
  assert.equal(sure([one("A", ["University Hospital, France"])]), ""); // mots trop courants
  assert.deepEqual(decide(who, [one("A")]), { sure: "", hints: [{ orcid: "A", name: "Ada Exemple", places: [] }] });
  assert.equal(sure([one("A", ["Lille"], [HEART]), one("B", ["Lille"], [HEART])]), "");
  assert.equal(sure([one("A", [], [HEART]), one("B", ["Lille"])]), ""); // deux pistes différentes
  assert.deepEqual(decide(who, [one("A", ["Lille"], ROCKS)]), { sure: "", hints: [] }); // géologue de la même ville
  assert.equal(sure([one("A", [], [HEART])], true), ""); // nom très porté : une seule preuve ne suffit pas
  assert.equal(sure([one("A", ["Lille"], [HEART])], true), "A");
  assert.equal(orcidQuery({ first_name: "Zoé \"", last_name: "Été" }), "family-name:(\"Été\" OR \"ete\") AND given-names:(\"Zoé\" OR \"zoe\")");
  assert.equal(orcidQuery({ first_name: "A.", last_name: "Exemple" }), null);
});

/** Faux répertoires publics : `people` dans ORCID, `papers` dans Crossref, `names` pour la vérification d'un ORCID vu dans un article. */
const web = (o: { people?: ReturnType<typeof found>[]; works?: string[]; papers?: object[]; names?: Record<string, [string, string]> }, calls: string[] = []) => async (u: string) => {
  calls.push(u);
  if (u.includes("/expanded-search/")) return { "expanded-result": o.people ?? null, "num-found": o.people?.length ?? 0 };
  if (u.endsWith("/works")) return { group: (o.works ?? []).map((value) => ({ "work-summary": [{ title: { title: { value } }, "journal-title": null }] })) };
  if (u.endsWith("/person")) { const n = o.names?.[u.split("/").at(-2)!]; return { name: n && { "given-names": { value: n[0] }, "family-name": { value: n[1] } } }; }
  return { message: { items: o.papers ?? [] } };
};
const paper = (family: string) => ({ title: ["Mitral valve repair"], "container-title": ["Heart"], author: [{ given: "Ada", family, ORCID: `https://orcid.org/${ID}`, affiliation: [{ name: "Lille University Hospital" }] }] });

test("les articles prennent le relais quand la page ORCID est vide", async () => {
  assert.equal((await lookup(who, web({ people: [found(ID, "Ada", "Exemple")], papers: [paper("Exemple")] }))).sure, ID);
  assert.equal((await lookup(who, web({ papers: [paper("Exemple")], names: { [ID]: ["Ada", "Exemple"] } }))).sure, ID);
  assert.equal((await lookup(who, web({ papers: [paper("Exemple")], names: { [ID]: ["Bob", "Autre"] } }))).sure, ""); // la revue s'est trompée de co-auteur
  assert.equal((await lookup(who, web({ papers: [paper("Voisin")] }))).sure, "");
  const calls: string[] = [];
  await lookup(who, web({ people: [found(ID, "Ada", "Exemple", "Lille")] }, calls));
  assert.ok(calls.length === 2 && calls.every((u) => !decodeURIComponent(u).includes("example.org") && !u.includes("crossref"))); // ni email, ni demande inutile
});

const read = async (id: string) => (await q<Author>("select * from authors where id=$1", [id]))[0];
const level = async (id: string) => (await q<{ orcid_level: number }>("select orcid_level from authors where id=$1", [id]))[0].orcid_level;
const online = (calls: string[], o: Parameters<typeof web>[0]) => mock.method(globalThis, "fetch", async (u: string) => Response.json(await web(o, calls)(u)));
const blank = cleanProfile({ ...who, title: "", degrees: "MD", group_type: null, coi: "none", interests: [], coi_statement: "" });
const save = (id: string | null, p: Parameters<typeof saveProfile>[2], verified = false) => tx((t) => saveProfile(t, id, p, { source: verified ? "author" : "admin", verified }));

test("trouvé à la création, retirable, et jamais remis tout seul", async () => {
  const calls: string[] = [];
  online(calls, { people: [found(ID, "Ada", "Exemple", "CHU de Lille")] });
  const id = await save(null, blank);
  await findOrcid(id);
  let a = await read(id);
  assert.deepEqual([a.orcid, a.orcid_auto, a.verified_at], [ID, true, null]);
  const n = calls.length;

  await save(id, blank); // page ouverte avant l'ajout du champ : l'ORCID reste
  assert.equal((await read(id)).orcid, ID);
  await save(id, toProfile(a), true); // l'auteur confirme
  a = await read(id);
  assert.deepEqual([a.orcid, a.orcid_auto], [ID, false]);

  await save(id, { ...toProfile(a), orcid: "" });
  await findOrcid(id); await findOrcids(5);
  await save(id, { ...toProfile(a), orcid: "", center: "Paris" });
  await findOrcid(id); await findOrcids(5);
  assert.deepEqual([(await read(id)).orcid, calls.length], ["", n]);
});

test("la recherche générale traite toutes les fiches, garde ce qui est saisi, et reprend après une panne", async () => {
  const typed = await save(null, cleanProfile({ ...blank, orcid: `https://orcid.org/${ID}` })), other = await save(null, blank);
  mock.method(globalThis, "fetch", async () => new Response("", { status: 503 }));
  await assert.rejects(findOrcids(5));
  await assert.rejects(findOrcid(other));
  assert.equal(await level(other), 0);

  const calls: string[] = [];
  online(calls, { people: [found(ID, "Ada", "Exemple")], papers: [paper("Exemple")] });
  await findOrcids(20);
  assert.deepEqual([(await read(other)).orcid, await level(other)], [ID, 2]);
  assert.deepEqual([(await read(typed)).orcid, (await read(typed)).orcid_auto], [ID, false]);
  const n = calls.length;
  await findOrcids(5);
  assert.equal(calls.length, n); // plus rien à chercher
});
