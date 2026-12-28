import type { Interest, Profile, Support } from "./types.ts";
import { fullName, norm } from "./names.ts";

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

/* Saisie : des types et des entreprises, dans le sens que l'on veut, puis « Ajouter ». */

/** Ce qui est en cours de saisie. `null` : la valeur diffère d'un lien à l'autre et n'est pas touchée. `replaces` : liens que l'on modifie. */
export type Draft = { types: number[]; companies: string[]; text: string; recipient: Interest["recipient"] | null; comment: string | null; replaces: Interest[] };
export const NO_DRAFT: Draft = { types: [], companies: [], text: "", recipient: "", comment: "", replaces: [] };

/** « Abbott, Medtronic; Trajectory, Inc. » : plusieurs entreprises en une fois, sans couper « , Inc. ». */
export const splitCompanies = (s: string) =>
  s.split(/[;\n]|,(?!\s*(?:inc|llc|ltd|co|corp|gmbh|ag|sa|srl|spa|bv)\b)/i).map((x) => x.trim().replace(/\s+/g, " ")).filter(Boolean);

/** Valeur commune à tous ces liens, ou null si elle varie. */
export const common = <K extends "recipient" | "comment">(rows: Interest[], key: K): Interest[K] | null =>
  rows.every((r) => r[key] === rows[0][key]) ? rows[0]?.[key] ?? null : null;

/** Ajoute des noms sans doublon, avec l'orthographe déjà utilisée. */
export function addNames(list: string[], names: string[], rows: Interest[], known: string[]): string[] {
  const out = [...list];
  for (const n of names) {
    const same = (x: string) => norm(x) === norm(n);
    if (!out.some(same)) out.push(rows.find((r) => same(r.entity))?.entity ?? known.find(same) ?? n);
  }
  return out;
}

/** Range la saisie en cours dans la liste. `missing` dit ce qui manque ; la liste reste alors inchangée. */
export function settle(rows: Interest[], d: Draft, known: string[] = []): { rows: Interest[]; missing: "" | "type" | "company" } {
  const names = addNames(d.companies, splitCompanies(d.text), rows, known);
  if (!names.length && !d.types.length && !d.replaces.length) return { rows, missing: "" };
  if (!names.length || !d.types.length) return { rows, missing: names.length ? "type" : "company" };
  const find = (list: Interest[], category: number, entity: string) => list.find((r) => r.category === category && norm(r.entity) === norm(entity));
  const out = rows.filter((r) => !d.replaces.includes(r)), fresh: Interest[] = [];
  for (const entity of names) for (const category of d.types) {
    const old = find(d.replaces, category, entity), there = find(out, category, entity), comment = d.comment?.trim();
    if (there) out[out.indexOf(there)] = { ...there, recipient: d.recipient || there.recipient, comment: comment || there.comment };
    else fresh.push({ entity, category, recipient: d.recipient ?? old?.recipient ?? "", comment: comment ?? old?.comment ?? "" });
  }
  const at = d.replaces.length ? rows.indexOf(d.replaces[0]) : out.length;
  out.splice(at, 0, ...fresh);
  return { rows: out, missing: "" };
}
