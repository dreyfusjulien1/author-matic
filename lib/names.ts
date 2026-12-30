import type { Author, Profile } from "./types.ts";

export const norm = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Recherche : insensible aux accents, à la casse et à la ponctuation. */
export const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export const fullName = (a: Pick<Profile, "first_name" | "last_name">) =>
  `${a.first_name} ${a.last_name}`.trim();

export const withDegrees = (a: Pick<Profile, "first_name" | "last_name" | "degrees">) =>
  [fullName(a), a.degrees].filter(Boolean).join(", ");

export const byLastName = (
  a: Pick<Profile, "first_name" | "last_name">,
  b: Pick<Profile, "first_name" | "last_name">,
) =>
  fold(a.last_name).localeCompare(fold(b.last_name), "en") ||
  fold(a.first_name).localeCompare(fold(b.first_name), "en");

export const EMAIL = /^[\w.+'-]+@[\w-]+(\.[\w-]+)*\.[A-Za-z]{2,}$/;
export const emailList = (s: string) => s.split(/[;,\s]+/).filter(Boolean);
export const validEmails = (s: string) => emailList(s).filter((e) => EMAIL.test(e));

export const countries = (c: string) => c.split(/ and | et |;/i).map((x) => x.trim()).filter(Boolean);

/* Groupes 1 à 7 de l'Excel <-> trois cases à cocher. */
export const KINDS = ["medical", "surgical", "transcatheter"] as const;
export type Kind = (typeof KINDS)[number];
const GROUPS: Record<number, Kind[]> = {
  1: ["medical"], 2: ["surgical"], 3: ["transcatheter"], 4: ["medical", "surgical"],
  5: ["medical", "transcatheter"], 6: ["surgical", "transcatheter"], 7: ["medical", "surgical", "transcatheter"],
};
export const kindsOf = (g: number | null): Kind[] => (g ? GROUPS[g] ?? [] : []);
export const groupOf = (k: Kind[]): number | null => {
  const hit = Object.entries(GROUPS).find(([, v]) => v.length === k.length && v.every((x) => k.includes(x)));
  return hit ? Number(hit[0]) : null;
};

export type Issue = { code: string; label: string };
export function issuesOf(a: Author): Issue[] {
  const out: Issue[] = [];
  const mails = emailList(a.emails);
  if (a.needs_review) out.push({ code: "review", label: "Nouvelle fiche à valider" });
  if (!mails.length) out.push({ code: "noemail", label: "Email manquant" });
  else if (validEmails(a.emails).length < mails.length) out.push({ code: "bademail", label: "Email invalide" });
  if (!a.registries.length) out.push({ code: "registry", label: "Projet de recherche à choisir" });
  if (!a.country) out.push({ code: "country", label: "Pays manquant" });
  if (!a.affiliations.length) out.push({ code: "aff", label: "Affiliation manquante" });
  if (!a.degrees) out.push({ code: "degrees", label: "Titres manquants" });
  if (a.note) out.push({ code: "note", label: a.note });
  return out;
}

export type Freshness = "fresh" | "aging" | "stale" | "never";
export function freshness(verified_at: string | null, now = Date.now()): Freshness {
  if (!verified_at) return "never";
  const months = (now - new Date(verified_at).getTime()) / (30.44 * 864e5);
  return months < 6 ? "fresh" : months < 12 ? "aging" : "stale";
}
export const FRESH_LABEL: Record<Freshness, string> = {
  fresh: "Moins de 6 mois", aging: "6 à 12 mois", stale: "Plus de 12 mois", never: "Jamais confirmée",
};
