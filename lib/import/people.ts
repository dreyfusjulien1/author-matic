import { fold, norm } from "../names.ts";

// --- Pays, écrits comme dans la base : en anglais, « USA », « The Netherlands »
const SPECIAL: Record<string, string> = { US: "USA", NL: "The Netherlands", CZ: "Czech Republic", TR: "Turkey", HK: "Hong Kong", KR: "South Korea", BA: "Bosnia and Herzegovina" };
const ALIAS: Record<string, string> = {
  "u.s.a.": "US", "u.s.": "US", us: "US", usa: "US", "etats unis": "US", "united states of america": "US", uk: "GB", "u.k.": "GB", "great britain": "GB", england: "GB", scotland: "GB", wales: "GB", angleterre: "GB",
  ecosse: "GB", holland: "NL", hollande: "NL", netherlands: "NL", "the netherlands": "NL", nederland: "NL", osterreich: "AT", schweiz: "CH", suisse: "CH", svizzera: "CH", "coree du sud": "KR", korea: "KR", "republic of korea": "KR", turkey: "TR", turkiye: "TR", czechia: "CZ", "czech republic": "CZ", "hong kong": "HK", taiwan: "TW", russia: "RU",
};
const CODES = "AD AE AL AM AR AT AU AZ BA BD BE BG BH BO BR BY CA CH CI CL CM CN CO CR CU CY CZ DE DK DO DZ EC EE EG ES ET FI FR GB GE GH GR GT HK HR HU ID IE IL IN IQ IR IS IT JO JP KE KR KW KZ LB LK LT LU LV LY MA MC MD ME MG MK MT MU MX MY NG NL NO NP NZ OM PA PE PH PK PL PT PY QA RO RS RU SA SE SG SI SK SN SY TH TN TR TW TZ UA UG US UY UZ VE VN ZA".split(" ");
const flat = (s: string) => fold(s).replace(/[-’']/g, " ").replace(/\s+/g, " ").trim();
const COUNTRY = new Map<string, string>();
for (const lang of ["es", "it", "de", "fr", "en"]) {
  const names = new Intl.DisplayNames([lang], { type: "region" });
  for (const c of CODES) COUNTRY.set(flat(names.of(c)!), c);
}
for (const [k, c] of Object.entries(ALIAS)) COUNTRY.set(k, c);
const EN = new Intl.DisplayNames(["en"], { type: "region" });
const nameOf = (code: string) => SPECIAL[code] ?? EN.of(code)!;
/** « FRANCE », « Allemagne », « CA » ou « Italy and Switzerland » ; vide si ce n'est pas un pays. */
export function canonCountry(raw: string): string {
  const s = raw.replace(/\s+/g, " ").replace(/^[\s,.;(]+|[\s,;)]+$/g, "");
  if (!s || s.length > 60) return "";
  if (/^[A-Z]{2}$/.test(s) && CODES.includes(s)) return nameOf(s);
  const hit = COUNTRY.get(flat(s)) ?? COUNTRY.get(flat(s.replace(/\.$/, "")));
  if (hit) return nameOf(hit);
  const parts = s.split(/\s+(?:and|et|und|e)\s+|\s*[/&;]\s*/i);
  const all = parts.length > 1 ? parts.map(canonCountry) : [];
  return all.length && all.every(Boolean) ? all.join(" and ") : "";
}
/** Le pays est presque toujours écrit à la fin d'une affiliation. */
export const countryOf = (affiliation: string): string => {
  const end = affiliation.split(",").at(-1)!.replace(/[.\s]+$/, "").trim();
  return end.length > 2 || /^(US|UK)$/.test(end) ? canonCountry(end) : "";
};

export const PLACE = /hospital|hopita|universi|\bchr?u\b|clini[ckq]|klini|\bcent(re|er|ro)\b|zentrum|institut|depart|service|division|\bunit\b|school|faculty|faculte|college|foundation|fondation|ospedal|policlinico|krankenhaus|health|inserm|laborator|heart|cardio|medical/;

// --- Titres et diplômes
const TITLE = /^(dr|dre|doc|doctor|docteur|docteure|pr|prof|professor|professeure?|m|mr|mrs|ms|mme|mlle|miss|madame|monsieur|herr|frau|sir|pd|privdoz|univprof|assocprof|dott|dottssa|dra)$/;
const bare = (w: string) => fold(w).replace(/[^a-z]/g, "");
export const isTitle = (s: string) => { const w = s.split(/[\s/]+/).filter(Boolean); return w.length > 0 && w.length < 4 && w.every((x) => TITLE.test(bare(x)) || /^(med|associate|assistant|assoc|univ)$/.test(bare(x))); };
export const titleOf = (s: string) => {
  const w = s.split(/[\s/.]+/).map(bare);
  return w.some((x) => /^(pr|prof|professor|professeure?)$/.test(x)) ? "Pr" : w.some((x) => /^(dr|dre|doc|doctor|docteure?|pd|dott|dottssa|dra)$/.test(x)) ? "Dr" : "";
};

const DEGREES = "MD PhD DPhil DSc ScD MSc MS MSCE MSCI MSCR MPH MBA MBBS MBBCh MBChB MBBChir BMBS BMBCh MB BS BSc BCh ChB ChM MCh MMed MMSc MHS MHSc MHA MEd MA BA DO DM DNB DrPH PharmD RN BSN MSN NP HDR DVM FACC FAHA FESC FEHRA FHFA FSCAI FACS FACP FASE FRCP FRCPC FRCS FRCSC FRCPE FRACP FCSANZ FCCP FCCS FCAHS FSCMR FEACVI FEAPCI FETCS FEBCTS FEBTCS FHRS EMBA LLM JD MRCP MRCS MRes MPhil MClinRes CCDS CCRP CCRC".split(" ");
const DEG = new Map(DEGREES.map((d) => [d.toLowerCase(), d]));
/** Trop proches d'un nom de famille ou d'un prénom pour être reconnus sans virgule devant. */
const RISKY = new Set(["ma", "ba", "do", "ms", "bs", "mb", "dm", "np", "jd"]);
const degree = (w: string): string => {
  const k = w.replace(/[.\s]/g, "");
  return DEG.get(k.toLowerCase()) ?? (/^(F|M)[A-Z]{3,6}$/.test(k) ? k : /^PA-?C$/.test(k) ? "PA-C" : "");
};
const pieces = (s: string) => s.replace(/Ph\.?\s?D\b\.?/gi, "PhD").replace(/M\.\s?D\b\.?/g, "MD").replace(/M\.\s?Sc\b\.?/gi, "MSc").split(/[\s,;/&]+|(?<=MD)-(?=PhD)/).filter((x) => x && !/^and$/i.test(x));
export const isDegrees = (s: string) => { const w = pieces(s); return w.length > 0 && w.every((x) => degree(x)); };
export const cleanDegrees = (s: string) => [...new Set(pieces(s).map((x) => degree(x) || x))].join(", ");

/** Sépare « Dr Jean Dupont, MD, PhD » en titre, nom et diplômes. */
export function peel(raw: string): { title: string; name: string; degrees: string } {
  const s = raw.replace(/[\u00a0\s]+/g, " ").replace(/\s+[-–]\s+.*$/, "").replace(/\s*\((?:UK|USA|Ed|Edin|Glasg|Lond|C|Canada|hons?)\)/gi, "").replace(/\((?:PI|co-?PI|co-?investigator|sub-?I|she|he|they)[^)]*\)/gi, " ").replace(/[*†‡§]+|(?<=\p{L})\d+(?:,\s?\d+)*$/gu, "").trim();
  const said: string[] = [], deg: string[] = [];
  const names = s.split(",").map((x) => x.trim()).filter(Boolean).filter((p, i) => {
    if (i && isDegrees(p)) { deg.push(p); return false; }
    if (i && isTitle(p)) { said.push(p); return false; }
    return true;
  });
  const name = names.map((n) => {
    const w = n.split(" ");
    while (w.length > 1 && (TITLE.test(bare(w[0])) || (said.length && /^(med|dent|univ|habil)$/.test(bare(w[0])))) && !/^m\b/.test(w[0])) said.push(w.shift()!);
    // Diplômes collés au nom, sans virgule. Un nom tout en majuscules ne permet pas de les reconnaître à coup sûr.
    const sure = (x: string) => !!degree(x) && !RISKY.has(bare(x)) && (/[a-z]/.test(x + n) || x === "MD");
    const glued: string[] = [];
    while (w.length > 2 && sure(w.at(-1)!)) glued.unshift(w.pop()!);
    if (glued.length) deg.unshift(glued.join(", "));
    return w.join(" ");
  }).filter(Boolean).join(", ");
  return { title: titleOf(said.join(" ")), name, degrees: deg.length ? cleanDegrees(deg.join(", ")) : "" };
}
export const stripName = (s: string) => peel(s).name;

const PARTICLE = /^(de|du|des|da|das|dos|do|del|della|dello|di|van|von|vom|zu|der|den|la|le|el|al|ben|bin|ter|ten|af|st|saint)$/i;
const SMALL = /^(de|van|von|der|den|zu|zur)$/i;
const caps = (w: string) => { const l = w.replace(/[^\p{L}]/gu, ""); return l.length > 1 && l === l.toUpperCase(); };
const initial = (w: string) => /^(\p{L}\.?-?){1,3}$/u.test(w) && (w.includes(".") || w.length === 1);
/** « DUPONT-MARTIN » devient « Dupont-Martin ». Une casse déjà correcte n'est pas touchée. */
export function tidy(name: string): string {
  const s = name.replace(/\s+/g, " ").trim(), lower = s === s.toLowerCase();
  return s.split(" ").map((w) => (initial(w) || (!caps(w) && !lower) ? w : SMALL.test(w) ? w.toLowerCase()
    : w.toLowerCase().replace(/(^|[-'’])\p{L}/gu, (c) => c.toUpperCase()).replace(/^Mc(\p{L})/u, (_, c) => "Mc" + c.toUpperCase()))).join(" ");
}

export type Order = "first" | "last";
const known = (firsts: Set<string>, w: string) => firsts.has(fold(w).split("-")[0]);
/** Le sens de la colonne décide des cas ambigus. `mixed` : les deux sens s'y mélangent, chaque nom est alors à relire. */
export function orderOf(names: string[], firsts: Set<string>): { order: Order; mixed: boolean } {
  let last = 0, first = 0;
  for (const n of names) {
    const s = stripName(n), w = s.split(" ");
    if (s.includes(",") || w.length < 2) continue;
    if (w.some(caps) && !w.every(caps)) { if (caps(w[0])) last += 2; else first += 2; continue; }
    const a = known(firsts, w[0]), b = known(firsts, w.at(-1)!);
    if (a && !b) first++; else if (b && !a) last++;
  }
  return { order: last > first ? "last" : "first", mixed: Math.min(last, first) > 0.15 * (last + first) };
}
/** « jdupont@ » ou « dupontj@ » disent lequel des deux mots est le nom de famille. « dupont.jean@ » ne prouve rien : les deux sens existent. */
function orderIn(a: string, b: string, mails: string): Order | null {
  const [x, y] = [norm(a), norm(b)];
  for (const m of mails.split(/[;,\s]+/)) {
    const s = norm(m.split("@")[0].replace(/\d+$/, ""));
    if (x.length < 3 || y.length < 3) continue;
    if (s === x[0] + y || s === y + x[0]) return "first";
    if (s === y[0] + x || s === x + y[0]) return "last";
  }
  return null;
}

export type Named = { title: string; first_name: string; last_name: string; degrees: string; doubt: boolean; proof: boolean };
/** `proof` : le sens est prouvé par ce nom lui-même (majuscules, virgule, email, prénom connu), pas seulement par le reste de la colonne. */
export function splitName(raw: string, column: Order, firsts: Set<string>, mails = ""): Named {
  const { title, name, degrees } = peel(raw);
  let proof = true;
  const out = (first: string, last: string, doubt = false): Named => ({ title, first_name: tidy(first), last_name: tidy(last), degrees, doubt, proof });
  const bits = name.split(",").map((x) => x.trim()).filter(Boolean);
  if (bits.length > 1) { // « Dupont, Jean », mais aussi « Jean, DUPONT »
    const rest = bits.slice(1).join(" "), shout = caps(rest) !== caps(bits[0]), flip = shout ? caps(rest) : known(firsts, bits[0]) && !known(firsts, rest.split(" ")[0]);
    return flip ? out(bits[0], rest, !shout) : out(rest, bits[0], bits.length > 2);
  }
  const w = name.split(" ").filter(Boolean);
  if (w.length < 2) return out("", w[0] ?? "", true);
  // Nom de famille en majuscules, au début ou à la fin.
  if (w.some(caps) && !w.every((x) => caps(x) || initial(x) || PARTICLE.test(x))) {
    const from = w.findIndex(caps), to = w.findLastIndex(caps);
    let a = from; while (a > 0 && PARTICLE.test(w[a - 1])) a--;
    const first = [...w.slice(0, a), ...w.slice(to + 1)];
    if (first.length) return out(first.join(" "), w.slice(a, to + 1).join(" "), a > 0 && to < w.length - 1);
  }
  const a = known(firsts, w[0]), b = known(firsts, w.at(-1)!), seen = orderIn(w[0], w.at(-1)!, mails) ?? (a !== b ? (a ? "first" : "last") : null);
  proof = !!seen;
  const order = seen ?? column;
  if (order === "last") {
    let n = 1; while (n < w.length - 1 && PARTICLE.test(w[n - 1])) n++;
    const doubt = w.length - n > 1 && !w.slice(n).every((x) => initial(x) || known(firsts, x));
    // « Della Prova Anna » : seul le dernier mot est un prénom connu.
    if (doubt && known(firsts, w.at(-1)!) && !known(firsts, w[n])) n = w.length - 1;
    return out(w.slice(n).join(" "), w.slice(0, n).join(" "), doubt);
  }
  const part = w.findIndex((x, i) => i > 0 && PARTICLE.test(x));
  if (part > 0) return out(w.slice(0, part).join(" "), w.slice(part).join(" "));
  let n = 1; while (n < w.length - 1 && (initial(w[n]) || known(firsts, w[n]))) n++;
  return out(w.slice(0, n).join(" "), w.slice(n).join(" "), w.length - n > 1);
}

/** « Jean Dupont et Anna Rossi » dans une seule case. Un « et » ou une barre suffit ; une virgule ou un retour à la ligne demande deux prénoms connus. */
export function several(cell: string, firsts: Set<string>): boolean {
  const count = (cut: RegExp, ok: (w: string[]) => boolean) => cell.split(cut).map((x) => peel(x).name.split(" ").filter(Boolean)).filter((w) => w.length > 1 && ok(w)).length > 1;
  return count(/\s(?:et|and|und|&)\s|[/;]/i, () => true) || count(/[\n,]/, (w) => known(firsts, w[0]));
}

/** Même personne écrite dans deux colonnes (« DUPONT Jean » et « Jean Dupont, MD ») : l'une donne le découpage, l'autre l'orthographe. */
export function mergeNames(a: Named, b: Named): Named {
  const rank = (x: Named) => (x.proof ? 2 : 0) + (x.doubt ? 0 : 1), [sure, other] = rank(b) > rank(a) ? [b, a] : [a, b];
  const words = `${other.first_name} ${other.last_name}`.split(" ");
  let { first_name, last_name } = sure;
  if (norm(first_name + last_name) === norm(words.join(""))) {
    const n = words.findIndex((_, i) => norm(words.slice(0, i + 1).join("")) === norm(first_name)) + 1;
    // La colonne écrite normalement garde les majuscules internes et les particules (« McDonald », « de la Tour »).
    if (n && n < words.length) { first_name = words.slice(0, n).join(" "); last_name = words.slice(n).join(" "); }
  }
  return { first_name, last_name, title: a.title || b.title, degrees: a.degrees || b.degrees, doubt: a.doubt && b.doubt, proof: a.proof || b.proof };
}

// --- Affiliations
const line = (s: string) => s.replace(/\s+/g, " ").replace(/\s+,/g, ",").replace(/^[\s,;:.)-]+|[\s,;]+$/g, "").replace(/(?<=\p{L}{3})\.$/u, "").trim();
/** Une ou plusieurs affiliations dans une cellule : « 1) … 2) … », « a; b », ou une par ligne. */
export function splitAffiliations(raw: string): string[] {
  const s = raw.replace(/\r/g, "").trim();
  if (!s) return [];
  const found = [...s.matchAll(/(?:^|\n|(?<=[\s.;,]))\(?([1-9])\s?[.)/-]\s*(?=\p{Lu})|(?:^|\n)([1-9])\s?(?=\p{Lu})/gu)], nums = found.map((m) => Number(m[1] ?? m[2]));
  const glue = (x: string) => line(x.split("\n").map((l) => l.trim()).filter(Boolean).join(", ").replace(/,(\s*,)+/g, ","));
  if (nums[0] === 1 && nums.every((n, i) => n === i + 1)) return found.map((m, i) => glue(s.slice(m.index + m[0].length, found[i + 1]?.index))).filter(Boolean);
  const whole = (x: string) => /,./.test(x.trim()) && !/,\s*$/.test(x) && PLACE.test(fold(x)) && !/^\s*\d/.test(x);
  for (const sep of [/;\s*\n?/, /\n+/]) { const parts = s.split(sep).filter((x) => x.trim()); if (parts.length > 1 && parts.every(whole)) return parts.map(glue); }
  return [glue(s.replace(/;/g, ","))].filter(Boolean);
}
