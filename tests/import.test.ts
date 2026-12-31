import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import ExcelJS from "exceljs";

// Personnes inventées, base jetable.
mkdirSync("data", { recursive: true });
const dir = mkdtempSync("data/controle-");
process.env.DATA_DIR = dir;
delete process.env.DATABASE_URL;
const { getDb, q } = await import("../lib/db.ts");
const { withCardiology } = await import("../lib/companies.ts");
const { readRows } = await import("../lib/import/read.ts");
const { readLinks } = await import("../lib/import/coi.ts");
const { matchAll } = await import("../lib/import/match.ts");
const { parseText, decode } = await import("../lib/import/text.ts");
const { readWorkbook } = await import("../lib/import/excel.ts");
const { canonCountry, splitAffiliations } = await import("../lib/import/people.ts");
const { importPeople, preview } = await import("../lib/import/run.ts");
const { buildExcel } = await import("../lib/docs/excel.ts");
after(async () => { await (await getDb()).close(); rmSync(dir, { recursive: true, force: true }); });

const ctx = { centers: [], companies: withCardiology([]), firstNames: [] };
const names = (rows: string[][]) => readRows(rows, ctx).people.map(({ profile: p }) => [p.first_name, p.last_name, p.degrees]);
const links = (s: string) => readLinks(s, ctx.companies).interests.map((i) => `${i.category}${i.recipient === "institution" ? "i" : ""} ${i.entity}`);

test("colonnes françaises, dans n'importe quel ordre, sous un titre et une ligne vide", () => {
  const { people, layout } = readRows([
    ["Liste des investigateurs", "", "", "", "", "", ""], [],
    ["Adresse mail", "Conflits d'intérêts", "NOM", "Prénom", "Hôpital", "Pays", "Affiliation"],
    ["jeanne@example.org", "Aucun", "EXEMPLE-TEST", "Jeanne", "CHU DÉMO", "Allemagne", "Service de cardiologie, CHU Démo, Berlin, Germany"],
  ], ctx);
  assert.equal(layout.header, 2);
  const p = people[0].profile;
  assert.deepEqual([p.first_name, p.last_name, p.emails, p.coi, p.center, p.country, p.affiliations.length], ["Jeanne", "Exemple-Test", "jeanne@example.org", "none", "CHU Démo", "Germany", 1]);
  assert.equal(people[0].line, 4);
});
test("colonnes sans titre, reconnues à leur contenu", () => {
  const { layout } = readRows([
    ["COUNTRY", "CENTER", "", "", "", "", ""],
    ["FRANCE", "PARIS", "Dr", "EXEMPLE Jean", "Jean Exemple, MD, PhD", "jean@example.org", "Department of Cardiology, Demo Hospital, Paris, France"],
    ["ITALY", "ROME", "Pr", "DELLA PROVA Anna", "Anna Della Prova, MD", "anna@example.org", "Cardiology Unit, Demo Hospital, Rome, Italy"],
  ], ctx);
  assert.deepEqual(layout.fields, ["country", "center", "title", "name", "name", "email", "affiliation"]);
});
test("toutes les façons d'écrire un nom", () => {
  const all = ["Dr Jean Exemple, MD, PhD", "EXEMPLE Jean", "Exemple, Jean", "Jean, EXEMPLE", "Prof. Jean Exemple MD PhD"];
  for (const n of all) assert.deepEqual(names([["Name", "Email"], [n, "a@example.org"]])[0].slice(0, 2), ["Jean", "Exemple"], n);
  assert.deepEqual(names([["Name"], ["Anna van der Test, M.D., Ph.D."], ["John Q. Sample, MD-PhD, FESC"]]), [["Anna", "van der Test", "MD, PhD"], ["John Q.", "Sample", "MD, PhD, FESC"]]);
  // L'email tranche quand aucun prénom n'est connu.
  assert.deepEqual(names([["Name", "Email"], ["Zorblax Quimby", "qzorblax@example.org"]])[0].slice(0, 2), ["Quimby", "Zorblax"]);
});
test("cellules fusionnées ou vides : le pays et le centre suivent, et c'est signalé", () => {
  const { people } = readRows([["Country", "Site", "Investigator", "Email"], ["CA", "Demo Centre", "Ada Exemple", "ada@example.org"], ["", "", "Paul Essai", "paul@example.org"], ["SPAIN", "", "", ""], ["", "", "Marta Prueba", "marta@example.org"]], ctx);
  assert.deepEqual(people.map((p) => p.profile.country), ["Canada", "Canada", "Spain"]);
  assert.equal(people[1].profile.center, "Demo Centre");
  assert.match(people[1].doubts.join(), /ligne du dessus/);
  assert.equal(people[2].profile.center, "");
});
test("texte collé, CSV français et liste libre", () => {
  assert.deepEqual(parseText('Nom;Prénom;Affiliation\nExemple;Jean;"Service A; Hôpital B\nLyon"'), [["Nom", "Prénom", "Affiliation"], ["Exemple", "Jean", "Service A; Hôpital B\nLyon"]]);
  assert.equal(decode(new Uint8Array([0x50, 0x72, 0xe9, 0x6e, 0x6f, 0x6d])), "Prénom");
  const { people } = readRows(parseText("1. Jean Exemple, MD, PhD, Demo Hospital, Lyon, France, jean@example.org\n2. Anna Prova, MD, Demo Clinic, Rome, Italy, anna@example.org"), ctx);
  assert.deepEqual(people.map(({ profile: p }) => [p.last_name, p.degrees, p.country, p.emails]), [["Exemple", "MD, PhD", "France", "jean@example.org"], ["Prova", "MD", "Italy", "anna@example.org"]]);
  assert.deepEqual(names(parseText("Jean Exemple <jean@example.org>; Anna Prova <anna@example.org>")).map((n) => n[1]), ["Exemple", "Prova"]);
});
test("sans ligne de titres, la première personne n'est pas perdue", () => {
  const list = readRows(parseText("Hugo Sample, MD, Department of Cardiology, Demo Hospital, Madrid, Spain, hugo@example.org\nTom Essai, Demo University Hospital, Berlin, Germany\nAda Prova, MD, Demo Hospital, Rome, Italy, ada@example.org"), ctx).people;
  assert.deepEqual(list.map(({ profile: p }) => [p.last_name, p.country, p.emails, p.affiliations[0]]), [["Sample", "Spain", "hugo@example.org", "Department of Cardiology, Demo Hospital, Madrid, Spain"], ["Essai", "Germany", "", "Demo University Hospital, Berlin, Germany"], ["Prova", "Italy", "ada@example.org", "Demo Hospital, Rome, Italy"]]);
  const table = readRows([["Jean", "Exemple", "Hôpital A", "Service de cardiologie"], ["Paul", "Essai", "Hôpital B", "Service de chirurgie"], ["Anna", "Prova", "Hôpital C", "Service de cardiologie"]], ctx).people;
  assert.deepEqual(table.map(({ profile: p }) => `${p.first_name} ${p.last_name}`), ["Jean Exemple", "Paul Essai", "Anna Prova"]);
});
test("liste de noms seuls, colonnes vides et plusieurs personnes dans une case", () => {
  assert.deepEqual(names(parseText("Jeanne Exemple\nMarco Prova\nPaul Essai")).map((n) => n[1]), ["Exemple", "Prova", "Essai"]);
  assert.deepEqual(names([["Nom complet", "Email", "Affiliation"], ["Jeanne Exemple", "", ""]]).map((n) => n[1]), ["Exemple"]);
  const doubts = (n: string) => readRows([["Nom complet", "Email"], [n, "a@example.org"], ["Anna Prova", "b@example.org"]], ctx).people[0].doubts.join();
  for (const n of ["Jean Exemple, Paul Essai", "Jean Exemple et Paul Essai", "Jean Exemple / Paul Essai", "Jean Exemple\nPaul Essai"]) assert.match(doubts(n), /plusieurs personnes/, n);
  for (const n of ["Jean Exemple, MD, PhD", "Exemple, Jean", "García Prueba, María José"]) assert.doesNotMatch(doubts(n), /plusieurs personnes/, n);
});
test("pays et affiliations", () => {
  assert.deepEqual(["FRANCE", "Allemagne", "États-Unis", "CA", "Pays-Bas", "Italy and Switzerland", "Paris"].map(canonCountry), ["France", "Germany", "USA", "Canada", "The Netherlands", "Italy and Switzerland", ""]);
  assert.deepEqual(splitAffiliations("1) Demo Hospital, Paris, France. 2) Demo University, Lyon, France"), ["Demo Hospital, Paris, France", "Demo University, Lyon, France"]);
  assert.deepEqual(splitAffiliations("Clinical Professor,\nDemo University, Paris, France"), ["Clinical Professor, Demo University, Paris, France"]);
});
test("liens d'intérêt : phrases, listes, et rien d'inventé", () => {
  assert.deepEqual(links("Consulting fees from Edwards and Abbott; institutional grant from Medtronic"), ["4 Edwards Lifesciences", "4 Abbott", "2i Medtronic"]);
  assert.deepEqual(links("Abbott (consulting, speaker)"), ["4 Abbott", "5 Abbott"]);
  assert.deepEqual(links("Speaker honoraria and consultant fees from Novartis, Bayer."), ["5 Novartis", "4 Novartis", "5 Bayer", "4 Bayer"]);
  for (const s of ["None", "Aucun", "No conflict of interest to declare.", "Néant", "Rien à déclarer"]) assert.equal(readLinks(s, ctx.companies).coi, "none", s);
  assert.equal(readLinks("No relevant disclosures. Received a research grant from Bayer", ctx.companies).coi, "some");
  assert.equal(readLinks("", ctx.companies).coi, "unknown");
  assert.equal(readLinks("voir formulaire joint", ctx.companies).coi, "unknown");
});
const who = (first_name: string, last_name: string, emails = "", country = "France", center = "") => ({ first_name, last_name, emails, country, center });
test("reconnaissance : la même personne, un doute, une nouvelle", () => {
  const base = [{ id: "1", ...who("Jean-Marc", "Exempleté", "jm@example.org") }, { id: "2", ...who("Vincent", "Essai", "", "France", "Demo") }, { id: "3", ...who("Anna", "Prova", "", "Italy") }];
  const kinds = (...rows: ReturnType<typeof who>[]) => matchAll(rows, base).map((m) => m.kind);
  assert.deepEqual(kinds(who("jean marc", "EXEMPLETE"), who("J.", "Exemplete", "JM@example.org"), who("Vince", "Essai", "", "France", "Demo")), ["same", "twice", "same"]);
  assert.deepEqual(kinds(who("Jean-Marc", "Exemplteé")), ["maybe"]);
  assert.deepEqual(kinds(who("Anna", "Prova", "", "Japan"), who("Paul", "Essai")), ["maybe", "new"]);
});

const profile = (first_name: string, last_name: string, more = {}) => ({ title: "Dr", first_name, last_name, degrees: "MD", emails: `${first_name}@example.org`.toLowerCase(), country: "France", center: "", group_type: null, affiliations: [], coi: "unknown" as const, interests: [], coi_statement: "", orcid: "", ...more });
const line = (p: ReturnType<typeof profile>, more = {}) => ({ profile: p, use: null as string | null, force: false, note: "", ...more });
const byline = async (id: string) => (await q<{ last_name: string }>("select a.last_name from study_authors s join authors a on a.id=s.author_id where study_id=$1 order by position", [id])).map((r) => r.last_name);

test("import : ordre du tableau, pas de doublon, deux fois sans effet", async () => {
  const people = [line(profile("Zoe", "Zeta")), line(profile("Ada", "Alpha"), { note: "À vérifier : centre" }), line(profile("Max", "Mu"))];
  const one = await importPeople({ people, registry: "MITRACURE", complete: false, study: { kind: "new", title: "Essai", collective: "MITRACURE" } }, "Admin");
  assert.equal(one.created, 3);
  assert.deepEqual(await byline(one.study!), ["Zeta", "Alpha", "Mu"]);
  const two = await importPeople({ people: [line(profile("Bea", "Beta")), ...people], registry: null, complete: false, study: { kind: "old", id: one.study, first: true } }, "Admin");
  assert.deepEqual([two.created, two.known, two.joined, two.already], [1, 3, 1, 3]);
  assert.deepEqual(await byline(one.study!), ["Beta", "Zeta", "Alpha", "Mu"]);
  assert.equal((await q("select 1 from authors where registries ? 'MITRACURE'")).length, 4);
  assert.equal((await q("select 1 from authors where note like 'À vérifier%'")).length, 1);
});
test("une fiche existante garde ses valeurs ; seuls ses champs vides se complètent, et sur demande", async () => {
  const [{ id }] = await q<{ id: string }>("select id from authors where last_name='Zeta'");
  const p = profile("Zoe", "Zeta", { center: "Demo", emails: "autre@example.org", degrees: "PhD" }), send = (complete: boolean) => importPeople({ people: [line(p, { use: id })], registry: null, complete, study: { kind: "none" } }, "Admin");
  await send(false);
  assert.equal((await q<{ center: string }>("select center from authors where id=$1", [id]))[0].center, "");
  await send(true);
  assert.deepEqual((await q("select center, emails, degrees from authors where id=$1", [id]))[0], { center: "Demo", emails: "zoe@example.org", degrees: "MD" });
});
test("un auteur qui a refusé n'est pas remis d'office, et une erreur n'ajoute rien", async () => {
  const [{ id }] = await q<{ id: string }>("select id from studies"), [{ id: ada }] = await q<{ id: string }>("select id from authors where last_name='Alpha'");
  await q("update study_authors set status='declined', via='author' where author_id=$1", [ada]);
  const r = await importPeople({ people: [line(profile("Ada", "Alpha"))], registry: null, complete: false, study: { kind: "old", id, first: false } }, "Admin");
  assert.equal(r.refused, 1);
  const n = (await q("select 1 from authors")).length;
  await assert.rejects(importPeople({ people: [line(profile("Neo", "Nu")), line(profile("X", "Y"), { use: "00000000-0000-4000-8000-000000000000" })], registry: null, complete: false, study: { kind: "none" } }, "Admin"));
  assert.equal((await q("select 1 from authors")).length, n);
});
test("l'Excel exporté par le site se réimporte sans rien créer", async () => {
  const authors = await q<never>("select * from authors order by last_name"), [sheet] = await readWorkbook(await buildExcel(authors.map((author) => ({ author })), false));
  const r = await preview(sheet.rows, null);
  assert.deepEqual([r.people.length, ...new Set(r.matches.map((m) => m.kind))], [authors.length, "same"]);
});
test("Excel : liens, texte enrichi et cellules fusionnées", async () => {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet("A");
  ws.addRows([["Pays", "Nom complet", "Email"], ["France", { richText: [{ text: "Jean " }, { text: "Exemple" }] }, { text: "jean@example.org", hyperlink: "mailto:jean@example.org" }], ["", "Anna Prova", "anna@example.org"]]);
  ws.mergeCells("A2:A3");
  const [s] = await readWorkbook(new Uint8Array(await wb.xlsx.writeBuffer()));
  const { people } = readRows(s.rows, ctx);
  assert.deepEqual(people.map(({ profile: p }) => [p.first_name, p.emails, p.country]), [["Jean", "jean@example.org", "France"], ["Anna", "anna@example.org", "France"]]);
  assert.equal(people[1].doubts.length, 0);
});
test("le modèle à remplir est compris sans rien régler", async () => {
  const { buildTemplate } = await import("../lib/import/template.ts");
  const [s] = await readWorkbook(new Uint8Array(await buildTemplate()));
  const { people, layout } = readRows([...s.rows, ["Exemple", "Jeanne", "MD, PhD", "jeanne@example.org", "CHU Démo", "France", "Demo Hospital, Lyon, France\nDemo University, Lyon, France", "Aucun", ""]], ctx);
  assert.deepEqual(layout.fields, ["last", "first", "degrees", "email", "center", "country", "affiliation", "coi", "orcid"]);
  assert.deepEqual([people.length, people[0].profile.affiliations.length, people[0].profile.coi], [1, 2, "none"]);
});
test("les exemples du tuto disent vrai", () => {
  const read = (rows: string[][]) => readRows(rows, ctx).people.map(({ profile: p, doubts }) => ({ who: `${p.first_name} ${p.last_name}`.trim(), p, doubts: doubts.join() }));
  const full = read([["Nom complet", "Email"], ["Dr Jeanne Exemple, MD, PhD", "jeanne@example.org"], ["Dr Marco Prova, MD", "marco@example.org"]]);
  assert.deepEqual(full.map((x) => [x.who, x.p.title, x.p.degrees, x.doubts]), [["Jeanne Exemple", "Dr", "MD, PhD", ""], ["Marco Prova", "Dr", "MD", ""]]);
  assert.deepEqual(read([["Investigateur", "Pays"], ["EXEMPLE Jeanne", "France"], ["PROVA Marco", "Italie"]]).map((x) => [x.who, x.p.country, x.doubts]), [["Jeanne Exemple", "France", ""], ["Marco Prova", "Italy", ""]]);
  const merged = read([["Centre", "Nom", "Prénom"], ["CHU Démo", "Exemple", "Jeanne"], ["", "Essai", "Paul"]]);
  assert.equal(merged[1].p.center, "CHU Démo"); assert.match(merged[1].doubts, /ligne du dessus/);
  const coi = read([["Nom", "Prénom", "Conflits d’intérêts"], ["Exemple", "Jeanne", "Consultant pour Abbott et Edwards"], ["Prova", "Marco", "Aucun"], ["Essai", "Paul", "Oui"], ["Test", "Anna", "voir formulaire"]]);
  assert.deepEqual(coi.map((x) => [x.p.coi, x.p.interests.length]), [["some", 2], ["none", 0], ["unknown", 0], ["unknown", 0]]);
  assert.match(coi[2].doubts, /à saisir/); assert.match(coi[3].doubts, /à saisir/);
  assert.match(read([["Nom complet", "Pays"], ["Exemple", "France"], ["Marco Prova", "Italie"]])[0].doubts, /prénom manquant/);
  assert.match(read([["Nom complet", "Pays"], ["Jeanne Exemple et Paul Essai", "France"]])[0].doubts, /plusieurs personnes/);
  assert.deepEqual(readRows(parseText("Jeanne Exemple, MD, Demo Hospital, Lyon, France, jeanne@example.org\nMarco Prova, MD, Demo Hospital, Rome, Italy, marco@example.org"), ctx).people.map(({ profile: p, doubts }) => [p.last_name, p.country, p.emails, doubts.length]), [["Exemple", "France", "jeanne@example.org", 0], ["Prova", "Italy", "marco@example.org", 0]]);
  assert.equal(read([["Jeanne Exemple1, Marco Prova2, Paul Essai1,2"]]).length <= 1, true);
});
