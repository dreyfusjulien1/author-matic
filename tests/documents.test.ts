import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { buildByline, buildConflicts } from "../lib/byline.ts";
import { statementOf } from "../lib/coi.ts";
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
