import { emailList, fold, norm } from "./names.ts";
import type { OrcidHint, Profile } from "./types.ts";

/** Remet un ORCID en forme (adresse complète, espaces, tirets oubliés) et vérifie sa clé. "" si vide, null s'il est faux. */
export function cleanOrcid(input: string): string | null {
  const s = input.trim().replace(/^(https?:\/\/)?(www\.)?orcid\.org\//i, "").replace(/[\s-‐-―/]/g, "").toUpperCase();
  if (!s) return "";
  if (!/^\d{15}[\dX]$/.test(s)) return null;
  let t = 0;
  for (const c of s.slice(0, 15)) t = (t + Number(c)) * 2;
  const key = (12 - (t % 11)) % 11;
  return (key === 10 ? "X" : String(key)) === s[15] ? s.replace(/(.{4})(?=.)/g, "$1-") : null;
}
export const orcidUrl = (id: string) => `https://orcid.org/${id}`;

// --- Recherche par nom dans le répertoire public
export type Found = { "orcid-id": string; "given-names": string | null; "family-names": string | null; "credit-name": string | null; "other-name": string[] | null; email: string[] | null; "institution-name": string[] | null };
type Who = Pick<Profile, "first_name" | "last_name" | "emails" | "country" | "center" | "affiliations">;

/** Prénoms sans les initiales : « Rebecca T. » → « Rebecca ». */
const givens = (s: string) => s.split(/\s+/).filter((w) => norm(w).length > 1);
const given = (s: string) => givens(s)[0] ?? "";
export function orcidQuery(a: Pick<Who, "first_name" | "last_name">): string | null {
  const first = given(a.first_name), last = a.last_name.trim();
  if (!first || norm(last).length < 2) return null;
  const both = (s: string) => { const c = s.replace(/["\\]/g, " "), plain = fold(c); return plain === c.toLowerCase() ? `"${c}"` : `("${c}" OR "${plain}")`; };
  return `family-name:${both(last)} AND given-names:${both(first)}`;
}

/** Mots présents partout, qui ne prouvent pas qu'il s'agit du même hôpital. */
const COMMON = new Set(`hospital hospitals hopital hopitaux hospitalier hospitaliere hospitalo ospedale ospedali ospedaliera ospedaliero hospitalet klinik klinikum clinic clinics clinica clinico clinique cliniques krankenhaus
  university universite universitaire universitaires universita universitaria universitario universidad universitat universitatsklinikum universitair universitatsmedizin college school faculty faculte facolta medizinische
  medical medicine medecine medicina medizin medicale medicales health healthcare sante care center centre centro centrum zentrum institute institut instituto istituto department departement division service unit unite section
  cardiology cardiologie cardiologia kardiologie cardiovascular cardiovasculaire cardiac cardiaque cardiothoracic heart coeur herz herzzentrum surgery surgical chirurgie thoracic vascular valve interventional imaging echocardiography
  research recherche laboratory laboratoire inserm cnrs umrs national nationale general regional regionale assistance publique group groupe foundation fondation fondazione fundacion irccs saint saints sainte sankt north south east west nord ouest
  cardiologique italiano deutsche deutsches azienda structural link
  european europe american society societe gesellschaft association academy college medizin klinische campus science sciences innovation
  france italy italia germany deutschland austria osterreich spain espana canada israel switzerland suisse schweiz netherlands japan china denmark united states kingdom america`.split(/\s+/));
const words = (s: string) => new Set(fold(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3 && !COMMON.has(w)));

/**
 * `sure` : une seule personne porte ce nom et travaille au même endroit (ou publie la même adresse email). Sinon, on propose sans choisir :
 * un homonyme ne doit jamais entrer tout seul dans une fiche.
 */
export function pickOrcid(a: Who, list: Found[], total = list.length): { sure: string; hints: OrcidHint[] } {
  const first = (s: string) => norm(given(s)), all = (s: string) => norm(givens(s).join("")), last = norm(a.last_name), here = words([a.center, ...a.affiliations].join(" ")), mails = new Set(emailList(a.emails.toLowerCase()));
  const same = list.filter((r) => norm(r["family-names"] ?? "") === last && [first, all].some((f) => f(r["given-names"] ?? "") === f(a.first_name))).map((r) => {
    const places = [...new Set(r["institution-name"] ?? [])], common = [...words(places.join(" "))].filter((w) => here.has(w)).length;
    return { orcid: r["orcid-id"], name: `${r["given-names"]} ${r["family-names"]}`, places: places.slice(0, 3), score: (r.email ?? []).some((m) => mails.has(m.toLowerCase())) ? 99 : common };
  }).sort((x, y) => y.score - x.score);
  const near = same.filter((x) => x.score > 0), best = near[0];
  // Nom très courant : un seul mot en commun (souvent la ville) ne suffit pas.
  const sure = best && (best.score === 99 ? near.filter((x) => x.score === 99).length === 1 : near.length === 1 && total <= list.length && (best.score > 1 || same.length <= 3));
  return { sure: sure ? best.orcid : "", hints: (same.length <= 5 ? same : near).slice(0, 5).map(({ score: _, ...h }) => h) };
}
