import { CARDIOLOGY, suggest, withCardiology } from "../lib/companies.ts";
import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { inRegistries } from "../lib/registries.ts";
import { buildByline, buildConflicts } from "../lib/byline.ts";
import { statementOf, NO_DRAFT, common, settle, splitCompanies } from "../lib/coi.ts";
import { linkMail, maskEmail } from "../lib/mail.ts";
import { groupOf, kindsOf, validEmails } from "../lib/names.ts";
import { buildIcmje } from "../lib/docs/icmje.ts";
import type { Profile } from "../lib/types.ts";

const person = (first_name: string, last_name: string, extra: Partial<Profile> = {}): Profile => ({
  title: "", first_name, last_name, degrees: "MD", emails: "", country: "France", center: "", group_type: null,
  affiliations: ["Hospital A, Paris, France"], coi: "none", interests: [], coi_statement: "", ...extra,
});
const link = (entity: string, category: number, recipient: "me" | "institution" | "" = "me") => ({ entity, category, recipient, comment: "" });

test("les affiliations sont numérotées par ordre d'apparition et partagées", () => {
  const b = buildByline([
    person("Ada", "Un"),
    person("Bob", "Deux", { affiliations: ["Hospital B, Rome, Italy", "Hospital A, Paris, France."] }),
  ], "TEST");
  assert.deepEqual(b.authors.map((a) => a.nums), [[1], [2, 1]]);
  assert.equal(b.affiliations.length, 2);
  assert.match(b.suffix, /TEST investigators/);
});

test("la phrase de liens d'intérêt regroupe les entreprises identiques", () => {
  const p = person("Ada", "Un", { coi: "some", interests: [link("Acme", 4), link("Beta", 4), link("Acme", 5), link("Beta", 5), link("Acme", 7)] });
  assert.equal(statementOf(p), "Ada Un received consulting fees and honoraria from Acme and Beta, and travel support from Acme.");
});

test("un auteur sans réponse n'est jamais présenté comme sans lien d'intérêt", () => {
  const c = buildConflicts([person("Ada", "Un", { coi: "unknown" })]);
  assert.deepEqual(c.unknown, ["Ada Un"]);
  assert.equal(c.closing, "");
});

test("emails et types de centre", () => {
  assert.deepEqual(validEmails("a@b.org; c@free.f; d@e.com."), ["a@b.org"]);
  for (let g = 1; g <= 7; g++) assert.equal(groupOf(kindsOf(g)), g);
});

test("l'ICMJE n'est signé et daté que si l'auteur a confirmé", async () => {
  const profile = person("Ada", "Un", { coi: "some", interests: [link("Acme", 4)] });
  const read = async (certified: boolean) => {
    const file = await buildIcmje({ profile, support: [], manuscript: "Test title", number: "", certifiedAt: certified ? "2026-12-28T12:00:00Z" : null });
    return (await JSZip.loadAsync(file)).file("word/document.xml")!.async("string");
  };
  const yes = await read(true), no = await read(false);
  assert.ok(yes.includes("Acme") && yes.includes("Test title"));
  assert.ok(yes.includes("12/28/2026") && !no.includes("12/28/2026"));
  const checked = (x: string) => (x.match(/☒/g) ?? []).length;
  // Sans confirmation, ni la certification ni la rubrique 1 (soutien au manuscrit) ne sont cochées.
  assert.equal(checked(yes) - checked(no), 2);
});

test("saisie des liens : plusieurs types et entreprises, sans doublon ni perte", () => {
  assert.deepEqual(splitCompanies(" Acme,  Beta; Gamma, Inc. "), ["Acme", "Beta", "Gamma, Inc."]);
  const acme = link("Acme", 4, "institution"), rows = [acme, link("Beta", 5)];
  const added = settle(rows, { ...NO_DRAFT, types: [4, 5], companies: ["Acme"], text: "beta" });
  assert.deepEqual(added.rows.map((r) => `${r.entity} ${r.category} ${r.recipient}`), ["Acme 4 institution", "Beta 5 me", "Acme 5 ", "Beta 4 "]);
  // Modifier une rubrique dont les précisions diffèrent garde celles de chaque lien.
  const two = [acme, link("Beta", 4), link("Beta", 5)];
  const changed = settle(two, { ...NO_DRAFT, types: [4], companies: ["Acme", "Beta", "Delta"], recipient: common(two.slice(0, 2), "recipient"), comment: "", replaces: two.slice(0, 2) });
  assert.deepEqual(changed.rows.map((r) => `${r.entity} ${r.category} ${r.recipient}`), ["Acme 4 institution", "Beta 4 me", "Delta 4 ", "Beta 5 me"]);
  assert.equal(settle(rows, { ...NO_DRAFT, types: [4] }).missing, "company");
  assert.equal(settle(rows, { ...NO_DRAFT, text: "Acme" }).missing, "type");
  assert.equal(settle(rows, NO_DRAFT).rows, rows);
});

test("suggestions d'entreprises dès la première lettre", () => {
  const all = withCardiology(["ABBOTT", "Zeta Labs", "Edwards (Demo)", "Boston", "Medix"]);
  assert.equal(new Set(CARDIOLOGY).size, CARDIOLOGY.length);
  assert.ok(all.includes("Abbott") && !all.includes("ABBOTT") && all.includes("Zeta Labs"));
  // Les noms qui commencent par la lettre passent avant ceux dont un autre mot commence ainsi.
  const starts = suggest(all, "a").map((c) => c.toLowerCase().startsWith("a"));
  assert.equal(suggest(all, "a")[0], "Abbott");
  assert.ok(starts.lastIndexOf(true) < starts.indexOf(false) && suggest(all, "a").includes("AstraZeneca"));
  assert.equal(suggest(all, "edw")[0], "Edwards Lifesciences");
  assert.equal(suggest(all, "bos")[0], "Boston Scientific");
  assert.equal(suggest(all, "med")[0], "Medtronic");
  assert.equal(suggest(all, "Abbott")[0], "Abbott");
  assert.equal(suggest(all, "gore")[0], "W. L. Gore & Associates");
  assert.deepEqual(suggest(all, " "), []);
});

test("lien personnel : adresse masquée et email en anglais", () => {
  assert.equal(maskEmail("bruno.essai@example.org"), "b•••@example.org");
  const m = linkMail({ first: "", last: "Essai", rank: "Dr", title: "A <b>title</b>", collective: "DEMO", link: "https://example.org/a/abc", days: 30 });
  assert.ok(m.text.includes("https://example.org/a/abc") && m.html.includes('href="https://example.org/a/abc"'));
  assert.ok(m.html.includes("&lt;b&gt;") && !m.html.includes("<b>"));
  assert.ok(!/[éèàù]/.test(m.text + m.subject));
});

test("l'annexe d'une étude ne reprend que les investigateurs de son registre", () => {
  const all = [{ n: 1, registries: ["TRIGISTRY"] }, { n: 2, registries: ["MITRACURE"] }, { n: 3, registries: ["TRIGISTRY", "MITRACURE"] }, { n: 4, registries: [] }];
  const of = (c: string) => inRegistries(all, c).map((x) => x.n);
  assert.deepEqual(of("TRIGISTRY"), [1, 3]);
  assert.deepEqual(of("Mitracure"), [2, 3]);
  assert.deepEqual(of("TRIGISTRY and MITRACURE"), [1, 2, 3]);
  assert.deepEqual(of(""), [1, 2, 3, 4]);
});
