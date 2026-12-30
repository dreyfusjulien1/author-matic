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

/** Une personne qui porte ce nom, avec tout ce que les répertoires publics disent d'elle. */
export type Candidate = { orcid: string; name: string; places: string[]; mails: string[]; titles: string[] };
/** Même nom et même prénom (« Jean Etienne » = « Jean-Etienne »). */
export function sameName(a: Pick<Who, "first_name" | "last_name">, first: string | null | undefined, last: string | null | undefined) {
  const one = (s: string) => norm(given(s)), all = (s: string) => norm(givens(s).join(""));
  return norm(last ?? "") === norm(a.last_name) && !!one(first ?? "") && [one, all].some((f) => f(first ?? "") === f(a.first_name));
}
/** Titres d'articles et de revues du domaine : ils séparent un cardiologue d'un géologue du même nom. */
const FIELD = /cardi|heart|valv|mitral|tricuspid|aort|coronary|myocard|echo|ventric|atrial|stent|transcatheter|endocard|vascular|infarct|surgery|chirurg|c(œ|oe)ur|thorac/i;

/**
 * `sure` : une seule personne de ce nom a le même établissement ou publie dans le domaine, et aucune autre ne peut être elle.
 * Sinon on propose sans choisir : un homonyme ne doit jamais entrer tout seul dans une fiche. `common` : nom très porté, il faut alors les deux preuves.
 */
export function decide(a: Who, list: Candidate[], common = false): { sure: string; hints: OrcidHint[] } {
  const here = words([a.center, ...a.affiliations].join(" ")), mails = new Set(emailList(a.emails.toLowerCase()));
  const seen = list.map((c) => {
    const place = [...words(c.places.join(" "))].filter((w) => here.has(w)).length, share = c.titles.filter((t) => FIELD.test(t)).length / (c.titles.length || 1);
    return { ...c, place, field: share >= 0.5, other: c.titles.length > 3 && share < 0.2, mail: c.mails.some((m) => mails.has(m.toLowerCase())) };
  }).filter((c) => c.mail || !c.other);
  const only = (test: (c: (typeof seen)[number]) => boolean) => { const x = seen.filter(test); return x.length === 1 ? x[0] : undefined; };
  const some = only((c) => c.place > 0 || c.field);
  const sure = only((c) => c.mail) ?? only((c) => c.place > 0 && c.field) ?? (!common && some && (some.field || some.place > 1 || list.length <= 3) ? some : undefined);
  const weight = (c: (typeof seen)[number]) => (c.mail ? 100 : 0) + (c.place ? 10 + c.place : 0) + (c.field ? 10 : 0);
  return { sure: sure?.orcid ?? "", hints: seen.filter((c) => !common || weight(c)).sort((x, y) => weight(y) - weight(x)).slice(0, 5).map((c) => ({ orcid: c.orcid, name: c.name, places: c.places.slice(0, 3).map((p) => p.slice(0, 120)) })) };
}
