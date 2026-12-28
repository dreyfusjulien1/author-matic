import type { Profile } from "./types.ts";
import { norm, withDegrees, fullName, byLastName } from "./names.ts";
import { NO_COI, statementOf } from "./coi.ts";

export type Byline = {
  authors: { name: string; nums: number[] }[];
  affiliations: string[];
  suffix: string;
};

/** Numérote les affiliations par ordre d'apparition ; deux libellés qui ne diffèrent que par la ponctuation partagent un numéro. */
export function buildByline(list: Profile[], collective: string): Byline {
  const index = new Map<string, number>();
  const affiliations: string[] = [];
  const authors = list.map((a) => ({
    name: withDegrees(a),
    nums: [...new Set(a.affiliations.map((aff) => {
      const key = norm(aff);
      if (!index.has(key)) index.set(key, affiliations.push(aff.trim().replace(/\.$/, "")));
      return index.get(key)!;
    }))],
  }));
  return { authors, affiliations, suffix: collective ? ` for the ${collective} investigators.` : "" };
}

export function buildInvestigators(list: Profile[]) {
  return [...list].sort(byLastName).map((a, i, all) => ({
    name: fullName(a),
    detail: ` (${a.affiliations.map((x) => x.trim().replace(/\.$/, "")).join("; ")})${i < all.length - 1 ? "," : ""}`,
  }));
}

export function buildConflicts(list: Profile[]) {
  const sorted = [...list].sort(byLastName);
  const statements = sorted.map(statementOf).filter(Boolean);
  const unknown = sorted.filter((a) => a.coi === "unknown").map(fullName);
  const hasNone = sorted.some((a) => a.coi === "none");
  return { statements, unknown, closing: hasNone ? (statements.length ? NO_COI : "The authors reported no relevant conflicts of interest.") : "" };
}
