import { emailList, fold, fullName, norm, validEmails } from "../names.ts";
import type { Profile } from "../types.ts";

/** À une ou deux lettres près : « Duponf » et « Dupont ». Deux lettres inversées comptent pour une seule erreur. */
export function near(a: string, b: string): boolean {
  if (a === b) return true;
  const short = Math.min(a.length, b.length), max = short >= 9 ? 2 : short >= 5 ? 1 : 0;
  if (!max || Math.abs(a.length - b.length) > max) return false;
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i && j ? 0 : i + j)));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length] <= max;
}

export type Who = Pick<Profile, "first_name" | "last_name" | "emails" | "country" | "center">;
const words = (s: string) => fold(s).replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter(Boolean);
/** Diminutifs qui ne commencent pas comme le prénom entier. */
const SHORT = ["bill william", "will william", "bob robert", "dick richard", "rick richard", "mike michael", "jim james", "tony anthony", "ted edward", "liz elizabeth", "beth elizabeth", "peggy margaret", "jack john", "dave david", "steve stephen", "steve steven", "andy andrew", "joe joseph", "chuck charles", "hans johannes"].map((x) => x.split(" "));
/** 2 : même prénom, à une initiale près ; 1 : compatible (initiale seule, diminutif, faute de frappe) ; 0 : différent. */
function sameFirst(a: string, b: string): 0 | 1 | 2 {
  const x = words(a), y = words(b);
  if (!x.length || !y.length) return 1;
  if (x.join("") === y.join("")) return 2;
  if (x[0] === y[0] && x[0].length > 1) return x.length === 1 || y.length === 1 || x[1][0] === y[1][0] ? 2 : 1;
  const [s, l] = x[0].length <= y[0].length ? [x[0], y[0]] : [y[0], x[0]];
  return l.startsWith(s) || SHORT.some(([p, q]) => p === s && q === l) || (s.length > 3 && near(s, l)) ? 1 : 0;
}
function sameLast(a: string, b: string): 0 | 1 | 2 {
  const x = norm(a), y = norm(b);
  if (x === y) return x ? 2 : 0;
  const p = words(a), q = words(b), [s, l] = p.length <= q.length ? [p, q] : [q, p];
  return (l.length > s.length && s.every((w) => l.includes(w)) && s.join("").length > 3) || near(x, y) ? 1 : 0;
}
/** Domaine d'établissement : une messagerie grand public ne dit rien du centre. */
const domains = (s: string) => validEmails(s).map((e) => e.toLowerCase().split("@")[1]).filter((d) => !/^(gmail|googlemail|hotmail|yahoo|outlook|icloud|orange|wanadoo|free|laposte|gmx|web|live|me|aol|msn|sfr)\./.test(d));

export type Verdict = "same" | "maybe" | "no";
export function compare(a: Who, b: Who): { verdict: Verdict; why: string } {
  const mails = emailList(b.emails).map((e) => e.toLowerCase()), mail = validEmails(a.emails).some((e) => mails.includes(e.toLowerCase()));
  let last = sameLast(a.last_name, b.last_name), first = sameFirst(a.first_name, b.first_name);
  // Prénom et nom inversés dans l'un des deux, ou coupés à un autre endroit.
  const all = norm(b.first_name + b.last_name);
  if (norm(a.first_name + a.last_name) === all || norm(a.last_name + a.first_name) === all) { last = 2; first = 2; }
  if (!last || !first) return mail ? { verdict: "maybe", why: "même email, nom différent" } : { verdict: "no", why: "" };
  if (mail) return { verdict: "same", why: "même email" };
  const place = !!norm(a.center) && norm(a.center) === norm(b.center), away = !!a.country && !!b.country && !fold(a.country).includes(fold(b.country)) && !fold(b.country).includes(fold(a.country));
  const site = domains(a.emails).some((d) => domains(b.emails).includes(d));
  if (last === 2 && first === 2) return away && !site ? { verdict: "maybe", why: "même nom, autre pays" } : { verdict: "same", why: "même nom" };
  if (last === 2 && (place || site) && words(a.first_name).join("").length > 1) return { verdict: "same", why: "même nom, même centre" };
  return { verdict: "maybe", why: "nom proche" };
}

export type Hit = { id: string; name: string; center: string; country: string; emails: string; archived: boolean; why: string };
/** same : déjà dans la base ; maybe : à trancher ; new : nouvelle ; twice : déjà plus haut dans le tableau (`of`). */
export type Match = { kind: "same" | "maybe" | "new" | "twice"; of: number; hits: Hit[] };
export type Known = Who & { id: string; archived?: boolean };
const hit = (k: Known, why: string): Hit => ({ id: k.id, name: fullName(k), center: k.center, country: k.country, emails: k.emails, archived: !!k.archived, why });

/** Compare chaque ligne à la base, puis aux lignes précédentes du même tableau. */
export function matchAll(rows: Who[], base: Known[]): Match[] {
  const out: Match[] = [];
  rows.forEach((r, i) => {
    const seen = base.map((k) => ({ k, ...compare(r, k) })), same = seen.filter((x) => x.verdict === "same"), maybe = seen.filter((x) => x.verdict === "maybe");
    // Deux homonymes dans la base : seul l'email départage.
    const mail = same.filter((x) => x.why === "même email"), sure = same.length > 1 && mail.length === 1 ? mail : same;
    const m: Match = sure.length === 1 ? { kind: "same", of: -1, hits: [hit(sure[0].k, sure[0].why)] }
      : { kind: sure.length + maybe.length ? "maybe" : "new", of: -1, hits: [...sure, ...maybe].slice(0, 4).map((x) => hit(x.k, x.why)) };
    const of = rows.slice(0, i).findIndex((p, j) => out[j].kind !== "twice" && ((m.kind === "same" && out[j].kind === "same" && out[j].hits[0].id === m.hits[0].id) || compare(r, p).verdict === "same"));
    out.push(of >= 0 ? { kind: "twice", of, hits: m.hits } : m);
  });
  return out;
}
