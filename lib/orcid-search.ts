import { decide, orcidQuery, sameName, type Candidate, type Found } from "./orcid.ts";
import type { OrcidHint, Profile } from "./types.ts";

/**
 * Deux répertoires publics, gratuits et sans compte. Seuls le prénom et le nom leur sont envoyés.
 * ORCID : les personnes et leurs publications. Crossref : les ORCID que les revues déclarent avec chaque article, utile quand la page ORCID est vide.
 */
export type Get = (url: string) => Promise<unknown>;
type Who = Pick<Profile, "first_name" | "last_name" | "emails" | "country" | "center" | "affiliations">;
export type State = { list: Candidate[]; common: boolean };
export type Answer = { sure: string; hints: OrcidHint[] };

async function ask(url: string, tries = 1): Promise<unknown> {
  const res = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(12_000), cache: "no-store" });
  if (res.status === 404) return null;
  // « Trop de demandes » : on patiente un peu avant de recommencer.
  if (res.status === 429 && tries > 1) { await new Promise((r) => setTimeout(r, 4000)); return ask(url, tries - 1); }
  if (!res.ok) throw new Error(`${new URL(url).host} ne répond pas (${res.status})`);
  return res.json();
}
// Crossref n'accepte qu'une demande à la fois, et une par seconde.
let line: Promise<unknown> = Promise.resolve();
const slowly: Get = (url) => { const run = line.then(() => ask(url, 4)); line = run.catch(() => {}).then(() => new Promise((r) => setTimeout(r, 1100))); return run; };
export const web: Get = (url) => (url.startsWith("https://api.crossref.org/") ? slowly(url) : ask(url));

const API = "https://pub.orcid.org/v3.0";
type Works = { group?: { "work-summary": { title?: { title?: { value?: string } } | null; "journal-title"?: { value?: string } | null }[] }[] } | null;
/** Premier passage : ORCID seul. */
export async function searchOrcid(a: Who, get: Get = web): Promise<State> {
  const query = orcidQuery(a);
  if (!query) return { list: [], common: false };
  const out = (await get(`${API}/expanded-search/?${new URLSearchParams({ q: query, rows: "50" })}`)) as { "expanded-result": Found[] | null; "num-found": number } | null;
  const all = out?.["expanded-result"] ?? [], same = all.filter((r) => sameName(a, r["given-names"], r["family-names"])), common = same.length > 5 || (out?.["num-found"] ?? 0) > all.length;
  const list = same.map((r): Candidate => ({ orcid: r["orcid-id"], name: `${r["given-names"]} ${r["family-names"]}`, places: [...new Set(r["institution-name"] ?? [])], mails: r.email ?? [], titles: [] }));
  // Nom très porté : inutile de lire cinquante pages, Crossref départagera.
  if (list.length <= 12) for (const c of list) c.titles = ((await get(`${API}/${c.orcid}/works`)) as Works)?.group?.map((g) => `${g["work-summary"][0]?.title?.title?.value ?? ""} @ ${g["work-summary"][0]?.["journal-title"]?.value ?? ""}`) ?? [];
  return { list, common };
}

type Paper = { title?: string[]; "container-title"?: string[]; author?: { given?: string; family?: string; ORCID?: string; affiliation?: { name: string }[] }[] };
const papers = async (get: Get, p: Record<string, string>) => ((await get(`https://api.crossref.org/works?${new URLSearchParams({ ...p, select: "title,author,container-title" })}`)) as { message: { items: Paper[] } } | null)?.message.items ?? [];
/** Second passage, plus lent, pour les seules fiches encore indécises. */
export async function searchPapers(a: Who, { list: known, common }: State, get: Get = web): Promise<State> {
  const list = known.map((c) => ({ ...c, places: [...c.places], titles: [...c.titles] }));
  const add = (items: Paper[], only?: string) => {
    for (const w of items) for (const x of w.author ?? []) {
      const orcid = x.ORCID?.slice(-19);
      if (!orcid || (only ? orcid !== only : !sameName(a, x.given, x.family))) continue;
      let c = list.find((y) => y.orcid === orcid);
      if (!c) list.push((c = { orcid, name: `${x.given} ${x.family}`, places: [], mails: [], titles: [] }));
      c.titles.push(`${w.title?.[0] ?? ""} @ ${w["container-title"]?.[0] ?? ""}`);
      for (const z of x.affiliation ?? []) if (!c.places.includes(z.name)) c.places.push(z.name);
    }
  };
  if (orcidQuery(a)) add(await papers(get, { "query.author": `${a.first_name} ${a.last_name}`, filter: "has-orcid:true", rows: "30" }));
  if (!common) for (const c of known) if (!c.titles.length) add(await papers(get, { filter: `orcid:${c.orcid}`, rows: "20" }), c.orcid);
  // Une revue se trompe parfois de co-auteur : un ORCID vu seulement dans un article doit porter le bon nom, ou revenir au moins deux fois si son nom est caché.
  const ok = await Promise.all(list.map(async (c) => {
    if (known.some((k) => k.orcid === c.orcid)) return true;
    const p = (await get(`${API}/${c.orcid}/person`)) as { name?: { "given-names"?: { value?: string } | null; "family-name"?: { value?: string } | null } | null } | null;
    const first = p?.name?.["given-names"]?.value, last = p?.name?.["family-name"]?.value;
    if (!first && !last) return c.titles.length > 1;
    const parts = (s: string) => s.split(/[\s-]+/);
    return sameName(a, first, last) || parts(a.last_name).some((w) => w.length > 3 && sameName({ ...a, last_name: w }, first, last)) || parts(last ?? "").some((w) => sameName(a, first, w));
  }));
  return { list: list.filter((_, i) => ok[i]), common };
}
/** Les deux passages, pour une seule personne. Si Crossref ne répond pas, on garde ce qu'ORCID a donné. */
export async function lookup(a: Who, get: Get = web): Promise<Answer> {
  const s = await searchOrcid(a, get), r = decide(a, s.list, s.common);
  if (r.sure) return r;
  const more = await searchPapers(a, s, get).catch(() => s);
  return decide(a, more.list, more.common);
}
