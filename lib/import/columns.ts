import { cleanOrcid } from "../orcid.ts";
import { fold, validEmails } from "../names.ts";
import { canonCountry, isDegrees, isTitle, PLACE, stripName } from "./people.ts";
import { coiKind } from "./coi.ts";

export const FIELDS = {
  name: "Nom complet", last: "Nom", first: "Prénom", degrees: "Diplômes", title: "Titre (Dr, Pr)", email: "Email", country: "Pays", center: "Centre",
  department: "Service", city: "Ville", affiliation: "Affiliation", group: "Type de population", coi: "Liens d’intérêt", orcid: "ORCID", "": "Ne pas importer",
} as const;
export type Field = keyof typeof FIELDS;

const F = "(first|given|prenoms?|vorname|voornaam|forename|nombre)", L = "(last|family|sur ?name|nom\\b|nachname|cognome|apellidos?|achternaam)";
/** Du plus précis au plus général : le premier qui convient gagne. */
const HEADS: [Field, RegExp][] = [
  ["coi", /conflict|conflit|interets?\b|interests?\b|disclos|\bcoi\b|competing|dichiaraz|conflitt|offenlegung/],
  ["email", /mail|courriel|correo|adresse electronique/],
  ["orcid", /orcid/],
  ["name", new RegExp(`${F}.*${L}|${L}.*${F}|name and|sort name|full ?name|complete name|nom complet|nom et titre|investigat|co-?auth?eur|auteurs?\\b|authors?\\b|collaborat|medecin|participant|praticien|chirurgien|physician|\\bpi\\b`)],
  ["first", new RegExp(`${F}|^nome$`)],
  ["last", new RegExp(`${L}`)],
  ["name", /^names?$|^noms?$/],
  ["degrees", /degree|diplom|credential|qualification|titres? universit|grade/],
  ["affiliation", /affil|rattachement|adresse|address|anschrift/],
  ["department", /service|depart|departement|unite|\bunit\b|abteilung|reparto/],
  ["country", /pays|country|^land$|paese|^pais/],
  ["city", /ville|city|stadt|citta|ciudad/],
  ["group", /^group|type de (population|centre|patient)|patient population|activite/],
  ["center", /cent(re|er|ro)|hopita|hospital|\bsites?\b|etablissement|institut|clini|klinik|ospedale|organi[sz]ation/],
  ["title", /^(title|titre|civilite|salutation|anrede|titolo)s?\b/],
];
export function headerOf(cell: string): Field | null {
  const t = fold(cell).replace(/[_\-/]+/g, " ").replace(/\s+/g, " ").trim();
  if (!t || t.includes("@") || (t.length > 70 && !t.startsWith("group"))) return null;
  // « Dr Jean Dupont, MD » n'est pas un titre de colonne, « First Name, Last name, Title » en est un.
  return HEADS.find(([, re]) => re.test(t))?.[0] ?? null;
}

const share = (xs: string[], test: (s: string) => boolean) => (xs.length ? xs.filter(test).length / xs.length : 0);
const words = (s: string) => s.split(/\s+/).filter(Boolean);
const plain = (s: string) => /^[\p{L}\p{M}.'’\- ]+$/u.test(s) && !PLACE.test(fold(s));
export const looksName = (s: string) => { const n = stripName(s).replace(/,/g, " "); return plain(n) && words(n).length >= 2 && words(n).length <= 5 && n.length < 45 && !canonCountry(n); };
/** Ce que contient une colonne, d'après ses cellules. */
function guess(xs: string[]): Field {
  if (!xs.length) return "";
  if (share(xs, (s) => validEmails(s.replace(/[<>]/g, " ")).length > 0) >= 0.6) return "email";
  if (share(xs, (s) => !!cleanOrcid(s)) >= 0.6) return "orcid";
  if (share(xs, isTitle) >= 0.7) return "title";
  if (share(xs, isDegrees) >= 0.7) return "degrees";
  if (share(xs, (s) => !!canonCountry(s)) >= 0.7) return "country";
  if (xs.length > 2 && share(xs, (s) => /^[1-7]$/.test(s)) >= 0.8) return "group";
  if (share(xs, (s) => coiKind(s) !== "unknown") >= 0.6) return "coi";
  if (share(xs, looksName) >= 0.6) return "name";
  if (share(xs, (s) => s.length > 30 && s.includes(",") && PLACE.test(fold(s))) >= 0.5) return "affiliation";
  if (share(xs, (s) => PLACE.test(fold(s))) >= 0.5) return "center";
  return "";
}

/** Une vraie ligne de titres ne contient ni email, ni pays, ni diplôme : sinon c'est déjà une personne. */
export const isData = (row: string[]) => row.some((c) => c.includes("@") || (c.length > 3 && canonCountry(c)) || (c !== "Title" && (isDegrees(c) || isTitle(c))));

export type Layout = { header: number; fields: Field[]; heads: string[] };
/** Trouve la ligne de titres et le sens de chaque colonne. Une colonne sans titre est reconnue à son contenu. */
export function layoutOf(rows: string[][], firstNames: Set<string>): Layout {
  const width = Math.max(0, ...rows.map((r) => r.length));
  let header = -1, top = 0;
  // Une colonne vide sous son titre reste un titre ; la dernière ligne remplie, elle, est une personne.
  const last = rows.findLastIndex((r) => r.some(Boolean));
  rows.slice(0, Math.min(15, last)).forEach((r, i) => {
    const full = r.filter(Boolean), below = (j: number) => rows.slice(i + 1, i + 40).map((x) => x[j] ?? "").filter(Boolean);
    // « Hôpital A » au-dessus de « Hôpital B » n'est pas un titre de colonne.
    const score = new Set(r.map((c, j) => { const f = headerOf(c), xs = below(j); return xs.length && share(xs, (x) => headerOf(x) === f) > 0.5 ? null : f; }).filter(Boolean)).size;
    if (score > top && !isData(r) && (score > 1 || (full.length < 3 && full.length === new Set(full).size && !looksName(full[0]) && !full.some((c) => /\d|,.*,/.test(c))))) { top = score; header = i; }
  });
  const heads = Array.from({ length: width }, (_, i) => rows[header]?.[i] ?? "");
  const column = (i: number) => rows.slice(header + 1).map((r) => r[i] ?? "").filter(Boolean).slice(0, 80);
  const fields = heads.map((h, i): Field => {
    const xs = column(i), seen = guess(xs), said = headerOf(h);
    if (!said) return !h || seen === "email" || seen === "orcid" ? seen : "";
    // Le contenu tranche quand le titre est ambigu.
    if (said === "title" && seen === "degrees") return "degrees";
    if (said === "group" && seen !== "group" && !xs.some((x) => /medic|chirurg|surg|cathet/i.test(x))) return "";
    if ((said === "center" || said === "department") && seen === "affiliation") return "affiliation";
    if (said === "last" && seen === "name" && !heads.some((x) => headerOf(x) === "first")) return "name";
    if (said === "name" && seen !== "name" && xs.length && !["", "name"].includes(seen)) return seen;
    return said;
  });
  const has = (f: Field) => fields.includes(f), at = (f: Field) => fields.indexOf(f);
  if (!has("name") && !(has("first") && has("last"))) {
    if (has("last") && !has("first")) fields[at("last")] = "name";
    else if (!has("last") && has("first")) { const i = heads.findIndex((h, j) => !fields[j] && column(j).length > 0 && share(column(j), plain) > 0.8); if (i >= 0) fields[i] = "last"; }
    else {
      // Deux colonnes d'un ou deux mots côte à côte : le nom en majuscules, ou les prénoms déjà connus, disent laquelle est laquelle.
      const free = heads.map((_, i) => i).filter((i) => !fields[i] && column(i).length > 0 && share(column(i), (s) => plain(s) && words(s).length < 4) > 0.8);
      const [a, b] = free.find((i) => free.includes(i + 1)) !== undefined ? [free.find((i) => free.includes(i + 1))!, free.find((i) => free.includes(i + 1))! + 1] : free;
      if (b !== undefined) {
        const caps = (i: number) => share(column(i), (s) => s === s.toUpperCase()), known = (i: number) => share(column(i), (s) => firstNames.has(fold(words(s)[0]).split("-")[0]));
        const aFirst = caps(a) !== caps(b) ? caps(a) < caps(b) : known(a) > known(b);
        fields[a] = aFirst ? "first" : "last"; fields[b] = aFirst ? "last" : "first";
      } else if (a !== undefined) fields[a] = "name";
    }
  } else if (has("first") && !has("last") && has("name")) {
    const i = at("name"); if (share(column(i), looksName) < 0.5) fields[i] = "last";
  }
  // Une seule colonne pour ce qui n'a qu'une valeur ; plusieurs colonnes d'affiliation ou de nom restent utiles.
  const once = new Set<Field>();
  return { header, heads, fields: fields.map((f) => { if (!f || ["name", "affiliation", "email", "coi"].includes(f)) return f; if (once.has(f)) return ""; once.add(f); return f; }) };
}
