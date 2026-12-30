import test from "node:test";
import assert from "node:assert/strict";
import { LANGS, langOf, type Lang } from "../lib/langs.ts";
import { fillMail, linkMail } from "../lib/mail.ts";

test("la langue suit le pays ; pays inconnu, bilingue ou double : anglais", () => {
  const cases: [string, Lang][] = [["France", "fr"], ["Austria", "de"], ["The Netherlands", "nl"], ["España", "es"], ["ITALY", "it"], ["Canada", "en"], ["Switzerland", "en"], ["Italy and Switzerland", "en"], ["Germany and Austria", "de"], ["Japan", "en"], ["", "en"]];
  for (const [c, l] of cases) assert.equal(langOf(c), l, c);
});

test("chaque langue a tous ses textes, avec le lien, le titre et le nom", () => {
  for (const l of Object.keys(LANGS) as Lang[]) {
    const m = linkMail({ first: "Ada", last: "Exemple", rank: "Pr", title: "Titre <A>", collective: "GROUPE", link: "https://example.org/a/1", days: 30 }, l);
    for (const x of ["Exemple", "Titre <A>", "https://example.org/a/1", "30"]) assert.ok(m.text.includes(x), `${l} : ${x}`);
    assert.ok(m.html.includes("Titre &lt;A&gt;") && !m.html.includes("<A>") && m.subject.includes("GROUPE"), l);
    if (l === "en") continue;
    const v = { titre: "Titre", collectif: "GROUPE", lien: "LIEN" }, { subject, body } = LANGS[l].study;
    assert.equal(subject.split("{collectif}").length, 2);
    assert.ok(["Titre", "GROUPE", "LIEN"].every((x) => fillMail(body, v, l).includes(x)), l);
    assert.doesNotMatch(fillMail(subject + body, v, l) + fillMail(subject + body, { ...v, collectif: "" }, l), /[{}]| ,| \.|\(\)|\bour\b/, l);
  }
});
