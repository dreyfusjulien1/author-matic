import type { Interest, Profile, Support } from "./types.ts";
import { fullName } from "./names.ts";

/** Rubriques 2 à 13 du formulaire ICMJE. La rubrique 1 (soutien au manuscrit) est propre à chaque étude. */
export const CATEGORIES: { id: number; short: string; fr: string; full: string }[] = [
  { id: 2, short: "Grants or contracts", fr: "Bourses, contrats", full: "Grants or contracts from any entity" },
  { id: 3, short: "Royalties, licenses", fr: "Royalties, licences", full: "Royalties or licenses" },
  { id: 4, short: "Consulting fees", fr: "Consultance", full: "Consulting fees" },
  { id: 5, short: "Lectures, honoraria", fr: "Conférences, honoraires", full: "Payment or honoraria for lectures, presentations, speakers bureaus, manuscript writing or educational events" },
  { id: 6, short: "Expert testimony", fr: "Témoignage d'expert", full: "Payment for expert testimony" },
  { id: 7, short: "Travel, meetings", fr: "Voyages, congrès", full: "Support for attending meetings and/or travel" },
  { id: 8, short: "Patents", fr: "Brevets", full: "Patents planned, issued or pending" },
  { id: 9, short: "DSMB, advisory board", fr: "DSMB, advisory board", full: "Participation on a Data Safety Monitoring Board or Advisory Board" },
  { id: 10, short: "Leadership role", fr: "Fonction dirigeante", full: "Leadership or fiduciary role in other board, society, committee or advocacy group, paid or unpaid" },
  { id: 11, short: "Stock, options", fr: "Actions, options", full: "Stock or stock options" },
  { id: 12, short: "Equipment, gifts", fr: "Matériel, dons", full: "Receipt of equipment, materials, drugs, medical writing, gifts or other services" },
  { id: 13, short: "Other", fr: "Autre", full: "Other financial or non-financial interests" },
];

/** Les 12 rubriques réunies en trois familles, pour une lecture rapide. */
export const FAMILIES: { en: string; fr: string; ids: number[] }[] = [
  { en: "Payments", fr: "Paiements", ids: [2, 4, 5, 6, 7, 3] },
  { en: "Roles", fr: "Fonctions", ids: [9, 10] },
  { en: "Ownership and other", fr: "Participations et autres", ids: [8, 11, 12, 13] },
];

/** Compare deux listes de liens sans tenir compte de leur ordre. */
export const linksKey = (rows: Interest[]) =>
  rows.map((i) => [i.entity, i.category, i.recipient, i.comment].join("|")).sort().join("\n");

export const CERTIFICATION =
  "I certify that I have answered every question and have not altered the wording of any of the questions on this form.";

export const listEn = (xs: string[]) =>
  xs.length < 2 ? xs.join("") : xs.length === 2 ? `${xs[0]} and ${xs[1]}` : `${xs.slice(0, -1).join(", ")}, and ${xs.at(-1)}`;

const RECEIVED: Record<number, string> = {
  2: "research grants", 3: "royalties", 4: "consulting fees", 5: "honoraria",
  6: "payment for expert testimony", 7: "travel support", 9: "advisory board fees", 12: "equipment or other services",
};
const HOLDS: Record<number, string> = {
  8: "holds patents with", 10: "has a leadership role with", 11: "holds stock or stock options in", 13: "reports other interests with",
};

/** Phrase « X received consulting fees and honoraria from A, B, and C. » au format des manuscrits. */
export function statementOf(p: Profile): string {
  if (p.coi !== "some") return "";
  if (p.coi_statement.trim()) return p.coi_statement.trim();
  const clauses: { nouns: string[]; list: string }[] = [];
  const verbs: string[] = [];
  for (const { id } of CATEGORIES) {
    for (const inst of [true, false]) {
      const rows = p.interests.filter((i) => i.category === id && (i.recipient === "institution") === inst);
      if (!rows.length) continue;
      const names = [...new Set(rows.map((r) => r.entity.trim()))];
      if (HOLDS[id]) { verbs.push(`${HOLDS[id]} ${listEn(names)}`); continue; }
      const noun = (inst ? "institutional " : "") + RECEIVED[id];
      const same = clauses.find((c) => c.list === listEn(names));
      if (same) same.nouns.push(noun);
      else clauses.push({ nouns: [noun], list: listEn(names) });
    }
  }
  const parts: string[] = [];
  if (clauses.length) {
    const c = clauses.map((x) => `${listEn(x.nouns)} from ${x.list}`);
    parts.push("received " + (c.length > 2 ? `${c.slice(0, -1).join("; ")}; and ${c.at(-1)}` : c.join(", and ")));
  }
  parts.push(...verbs);
  if (!parts.length) return "";
  const body = parts.length > 1 ? `${parts.slice(0, -1).join("; ")}; and ${parts.at(-1)}` : parts[0];
  return `${fullName(p)} ${body.replace(/\.$/, "")}.`;
}

export const NO_COI = "All other authors reported no relevant conflicts of interest.";

const RECIPIENT = { me: "Payments made to me", institution: "Payments made to my institution", "": "" } as const;
export const commentOf = (i: Interest) => [RECIPIENT[i.recipient], i.comment].filter(Boolean).join(". ");

/** Lignes à inscrire dans une rubrique ICMJE (1 à 13). Vide = « None ». */
export function icmjeRows(item: number, p: Profile, support: Support[]): [string, string][] {
  if (item === 1) return support.map((s) => [s.entity, s.comment]);
  return p.interests.filter((i) => i.category === item).map((i) => [i.entity, commentOf(i)]);
}
