import { splitCompanies } from "../coi.ts";
import { withCardiology } from "../companies.ts";
import { fold, norm } from "../names.ts";
import type { Coi, Interest } from "../types.ts";
import { near } from "./match.ts";
import { isDegrees } from "./people.ts";

const NONE = /^(none|no|non|nil|aucune?s?|neant|rien|nessuno|keine?|ningun[oa]?|geen|nothing)( (a|to) (declarer|declare|disclose|report))?[ .]*$|nothing (relevant )?to (declare|disclose|report)|\bno (relevant |known |potential |financial |other |competing )*(conflicts?|disclosures?|interests?|coi)\b|(pas|aucun) (de )?(conflit|lien|declaration)|rien a declarer|nessun conflitto|keine interessenkonflikte|sin conflicto/;
/** Mots qui disent le type de lien, et la rubrique ICMJE correspondante. */
const TYPES: [number, string][] = [
  [9, "advisory boards?|advisory panels?|scientific boards?|board members?|dsmb|data (and )?safety( monitoring)?( boards?)?|steering committees?|clinical events? committees?|conseils? scientifiques?|comites? scientifiques?"],
  [6, "expert testimony|expert witness|temoignages?( d.expert)?"],
  [5, "speaker('?s)?( bureau)?|speaking|lectur\\w+|honorari\\w+|honoraires?|presentations?|conferences?|orat(eur|rice)|moderat\\w+|educational (events?|activities)"],
  [4, "consult\\w*|proctor\\w*|advisors?|advisory|expertises?"],
  [2, "(research |institutional |unrestricted |educational )*(grants?|contracts?|funding|funds)|(research|salary|travel grant) support|(institutional|financial) support|bourses?|subventions?|contrats?( de recherche)?|financements?"],
  [3, "royalt\\w+|redevances?|licen[cs]\\w+"], [7, "travel\\w*|congress(es)?|congres|meetings?|voyages?|deplacements?"], [8, "patents?|brevets?"],
  [10, "leadership|president\\w*|chair(man|woman|person)?|fiduciary|treasurer|secretary"], [11, "stocks?( options?)?|shares|shareholders?|equity|actionnaires?|actions|co-?founders?|founders?|fondateur"],
  [12, "equipment|materiel|gifts?|medical writing"],
];
const ANY = new RegExp(`\\b(?:${TYPES.map(([, re]) => `(${re.replace(/\((?!\?)/g, "(?:")})`).join("|")})(?![\\p{L}])`, "gu");
const GIVEN = /\b(received?|receives|recu|fees|payments?|paid|remuneration|employee|employed)\b/;
const EDGE = "received?|receives|has|have|had|reports?|reported|declares?|discloses?|personal|fees?|payments?|support(?:ed)?|for|from|by|with|of|the|an?|and|or|to|at|in|on|as|is|was|were|are|been|being|part|member|also|he|she|they|his|her|other|others|both|between|outside|during|recu|recoit|percu|par|pour|avec|chez|de|des|du|d|la|le|les|et|ou|a|au|aux|non|yes|oui|company|companies|activities|via|including|e\\.g|etc";
const TRIM = new RegExp(`^(?:[\\s.,:;–—-]+|(?:${EDGE})(?=[\\s.,:;]|$))+|(?:[\\s.,:;–—-]+|(?:^|\\s)(?:${EDGE}))+$`, "i");
const FAR = /outside (of )?the submitted work|unrelated to (this|the)[^,.;]*|related to (this|the)[^,.;]*|during the conduct[^,.;]*/gi;
const INSTITUTION = /\(?\b(paid |made )?(to|for) (the|his|her|my|their|our) (institution|hospital|university|department)s?\)?|\(institution(al)?\)|\binstitutional(?= (grant|fee|fund|support|contract))/gi;

export function coiKind(text: string): Coi {
  const f = fold(text).trim();
  if (NONE.test(f)) return "none";
  return f.length > 5 && (f.match(ANY) || GIVEN.test(f)) ? "some" : "unknown";
}
/** `unknown` : entreprises jamais vues sur le site, à relire. */
export type Links = { coi: Coi; interests: Interest[]; doubts: string[]; unknown: string[] };

const MAIN = new Set(withCardiology([]));
/** Orthographe déjà connue du site : « Edwards » ou « Edward Lifesciences » deviennent « Edwards Lifesciences ». */
export function company(name: string, known: string[]): { name: string; known: boolean } {
  const bare = name.replace(/\s+(for|pour)\s.*$/i, "").replace(/[.,\s]+$/, "").replace(/,?\s+(inc|llc|ltd|gmbh|corp|co|sa|ag|srl|spa)\.?$/i, ""), n = norm(bare);
  const longer = (list: Iterable<string>) => [...list].filter((k) => fold(k).startsWith(`${fold(bare)} `));
  const main = [...MAIN].find((k) => norm(k) === n) ?? (longer(MAIN).length === 1 ? longer(MAIN)[0] : undefined);
  const hit = main ?? known.find((k) => norm(k) === n) ?? known.find((k) => n.length > 4 && norm(k).length > 4 && near(norm(k), n)) ??
    (n.length > 3 && longer(known).length === 1 ? longer(known)[0] : undefined);
  return hit ? { name: hit, known: true } : { name: bare, known: false };
}

/** Lit une phrase ou une liste de liens d'intérêt. Ce qui reste incertain est signalé, jamais inventé. */
export function readLinks(text: string, known: string[], person = ""): Links {
  const whole = text.normalize("NFC").replace(/[\u00a0\t ]+/g, " ").trim();
  // « No relevant disclosures. Receives support from … » : la suite compte.
  const parts = whole.split(/(?<=[.;])\s+(?=\p{Lu})|\n+/u), rest = parts.filter((p) => !NONE.test(fold(p).trim())), more = rest.length < parts.length && rest.some((p) => coiKind(p) === "some");
  const raw = more ? rest.join("\n") : whole, f = fold(raw);
  if (!norm(raw) || /^(n\/?a|na|nr|\?+|unknown|inconnu|tbd|pending)$/.test(f)) return { coi: "unknown", interests: [], doubts: [], unknown: [] };
  if (NONE.test(f) && !known.some((k) => norm(k).length > 4 && norm(raw).includes(norm(k)))) return { coi: "none", interests: [], doubts: [], unknown: [] };
  const interests: Interest[] = [], doubts = new Set<string>(), unknown = new Set<string>(), me = norm(person);
  const add = (name: string, types: number[], inst: boolean) => {
    const c = company(name, known);
    if (!c.known) unknown.add(c.name);
    if (!types.length) doubts.add(`type de lien non précisé pour ${c.name}`);
    for (const category of types.length ? types : [13]) if (!interests.some((i) => i.category === category && norm(i.entity) === norm(c.name))) interests.push({ entity: c.name, category, recipient: inst ? "institution" : "", comment: "" });
  };
  const names = (s: string) => splitCompanies(s.replace(/(\p{Lu}\p{L}+) and (\p{Lu}\p{L}+ (?:Foundation|Fund|Society|Association|Institute))/gu, (x, a) => (known.some((k) => fold(`${k} `).startsWith(fold(`${a} `))) ? x : x.replace(" and ", " \u0003 "))).replace(/[()]/g, ",").replace(/\s(?:and|et|und|ed?|y)\s/gi, ", ").replace(/\s\/\s/g, ", ")).map((x) => { let y = x.replace("\u0003", "and"), z; do { z = y; y = y.replace(TRIM, ""); } while (y !== z); return y; })
    .filter((x) => norm(x).length > 1 && !isDegrees(x) && !(me && me.includes(norm(x))) && x.split(" ").length < 7 && (/^[\p{Lu}\d]/u.test(x) || known.some((k) => norm(k) === norm(x))));
  let last: number[] = [], lastInst = false;
  for (const part of raw.split(/;|\n|\.(?=\s+\p{Lu})(?<!\b(?:Inc|Ltd|Co|St|Dr|Pr)\.)/u)) {
    let s = part.replace(FAR, " ");
    // Repère les types : même longueur avant et après `fold`, sauf caractères rares.
    const mark = (x: string) => { const g = fold(x); if (g.length !== x.length) x = g; let out = "", at = 0; for (const m of g.matchAll(ANY)) { out += x.slice(at, m.index) + `\u0001${TYPES[m.slice(1).findIndex(Boolean)][0]}\u0002`; at = m.index + m[0].length; } return out + x.slice(at); };
    // « Abbott (consulting, speaker) »
    s = s.replace(/([^,()]+?)\s*[([]([^()[\]]*)[)\]]/g, (all, who: string, inside: string) => {
      const types = [...mark(inside).matchAll(/\u0001(\d+)\u0002/g)].map((m) => Number(m[1])), n = names(who.replace(/^.*\bfrom\b/i, ""));
      if (!types.length || mark(who).includes("\u0001") || !n.length) return all;
      add(n.at(-1)!, types, /institution/i.test(inside)); for (const x of n.slice(0, -1)) add(x, types, false);
      return " ";
    });
    const inst = INSTITUTION.test(s); INSTITUTION.lastIndex = 0;
    const items = mark(s.replace(INSTITUTION, (x) => (/^institutional$/i.test(x) ? "" : " "))).split(/(\u0001\d+\u0002)/).map((x) => (x[0] === "\u0001" ? { type: parseInt(x.slice(1)) } : { names: names(x) })).filter((x) => x.type || x.names!.length);
    if (!items.length) continue;
    const typed = items.some((x) => x.type);
    if (!typed) { for (const x of items) for (const n of x.names!) add(n, last, lastInst); continue; }
    // « Consulting: Abbott » ou « Abbott: consulting » : le premier élément donne le sens.
    const after = !!items[0].names;
    let who: string[] = [], types: number[] = [];
    const flush = () => { for (const n of who) add(n, types, inst); if (types.length) last = types; who = []; types = []; };
    for (const x of items) {
      if (x.type) { if (!after && who.length) flush(); if (!types.includes(x.type)) types.push(x.type); }
      else { if (after && types.length) flush(); who.push(...x.names!); }
    }
    flush(); lastInst = inst;
  }
  if (!interests.length) return { coi: "unknown", interests: [], doubts: ["liens d’intérêt non compris"], unknown: [] };
  return { coi: "some", interests, doubts: [...doubts], unknown: [...unknown] };
}
