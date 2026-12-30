import Link from "next/link";
import { after } from "next/server";
import { autoBackup, lastBackup } from "@/lib/backup.ts";
import { findOrcidsQuietly } from "@/lib/orcid-fill.ts";
import { q } from "@/lib/db.ts";
import { getAllStudyAuthors, getAuthors, getStudies } from "@/lib/repo.ts";
import { countries, FRESH_LABEL, freshness, fullName, issuesOf, kindsOf, type Freshness, type Kind } from "@/lib/names.ts";
import { REGISTRIES } from "@/lib/registries.ts";
import { Progress, tally } from "@/components/Status.tsx";
import { fmtDate } from "@/lib/dates.ts";

const pl = (n: number, one: string, many = one + "s") => `${n} ${n > 1 ? many : one}`;
const FRESH: [Freshness, string][] = [["fresh", "var(--f1)"], ["aging", "var(--f2)"], ["stale", "var(--f3)"], ["never", "var(--f0)"]];
const KINDS: [Kind, string][] = [["transcatheter", "Transcathéter"], ["surgical", "Chirurgical"], ["medical", "Médical"]];

/** Laisse le temps à la recherche des ORCID, qui se fait après l'affichage. */
export const maxDuration = 300;
export default async function Dashboard() {
  after(() => autoBackup().catch((e) => console.error("Sauvegarde automatique :", e)).then(() => findOrcidsQuietly()));
  const [authors, studies, links, feed, saved] = await Promise.all([getAuthors(), getStudies(), getAllStudyAuthors(),
    q<{ id: string; author_id: string; at: string; source: string; summary: string; first_name: string; last_name: string }>(
      "select c.id, c.author_id, c.at, c.source, c.summary, a.first_name, a.last_name from changes c join authors a on a.id=c.author_id where c.source<>'import' order by c.at desc limit 7"), lastBackup()]);
  const late = !!saved && Date.now() - Date.parse(saved) > 3 * 864e5;
  if (!authors.length) return <><p className="lede">Votre base est vide.</p><p style={{ marginTop: 24 }}><Link className="btn main" href="/collaborateurs/nouveau">Ajouter un collaborateur</Link></p></>;

  const total = authors.length;
  const active = studies.filter((s) => s.state === "active").map((s) => ({ s, n: tally(links.filter((l) => l.study_id === s.id)) }));
  const waiting = active.reduce((t, x) => t + x.n.pending, 0), asked = active.reduce((t, x) => t + x.n.requested, 0);
  const fresh = Object.fromEntries(FRESH.map(([k]) => [k, 0])) as Record<Freshness, number>;
  const byCountry = new Map<string, number>(), byKind = new Map<Kind, number>(), issues = new Map<string, number>();
  for (const a of authors) {
    fresh[freshness(a.verified_at)]++;
    for (const c of countries(a.country)) byCountry.set(c, (byCountry.get(c) ?? 0) + 1);
    for (const k of kindsOf(a.group_type)) byKind.set(k, (byKind.get(k) ?? 0) + 1);
    for (const l of new Set(issuesOf(a).map((i) => (i.code === "note" ? "Donnée à vérifier" : i.label)))) issues.set(l, (issues.get(l) ?? 0) + 1);
  }
  const upToDate = fresh.fresh + fresh.aging, toFix = authors.filter((a) => issuesOf(a).length).length;
  const last = authors.map((a) => a.verified_at).filter((x) => !!x).sort().at(-1) ?? null;
  const ranked = [...byCountry].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])), top = ranked.slice(0, 9), rest = ranked.slice(9);
  const max = top[0]?.[1] ?? 1, pct = (n: number) => `${Math.round((n / total) * 100)} % des collaborateurs`;

  return <>
    {late && <p className="note err" role="alert" style={{ marginBottom: 24 }}>Dernière sauvegarde le {fmtDate(saved)} : la sauvegarde automatique ne marche plus. <Link href="/reglages#sauvegardes">Voir les sauvegardes</Link></p>}
    <h1 className="lede"><Link href="/collaborateurs">{pl(total, "collaborateur")}</Link> dans {pl(byCountry.size, "pays", "pays")}.{" "}
      {active.length ? <><Link href="/etudes">{pl(active.length, "étude")}</Link> en cours, {waiting ? `${pl(waiting, "réponse")} à recevoir.` : "toutes les réponses reçues."}</> : <><Link href="/etudes/nouvelle">Créez votre première étude.</Link></>}</h1>
    <section className="figures num" aria-label="Chiffres clés">
      <Link href="/collaborateurs?fresh=never"><b>{Math.round((upToDate / total) * 100)} %</b><span>fiches confirmées depuis moins d’un an</span></Link>
      <Link href="/etudes"><b>{waiting}</b><span>réponses en attente</span></Link>
      <Link href="/etudes"><b>{asked}</b><span>demandes à valider</span></Link>
      <div><b>{last ? fmtDate(last) : "Aucune"}</b><span>dernière actualisation</span></div>
    </section>
    <div className="dash">
      <section className="card c7"><h2>Études en cours</h2>
        {active.length ? active.map(({ s, n }) => { const all = n.confirmed + n.pending; return (
          <Link className="studyrow" key={s.id} href={`/etudes/${s.id}`}><h3>{s.title}</h3><Progress n={n} /><span className="row between muted small num"><span>{n.confirmed} {n.confirmed > 1 ? "confirmés" : "confirmé"} sur {all}{n.declined ? `, ${pl(n.declined, "refus", "refus")}` : ""}</span><span>{s.sent_at ? `Envoyée le ${fmtDate(s.sent_at)}` : "Pas encore envoyée"}</span></span></Link>); })
          : <p className="muted">Aucune étude en cours.</p>}</section>
      <section className="card c5"><h2>Dernière actualisation des fiches</h2>
        <div className="bar" aria-hidden="true">{FRESH.map(([k, c]) => fresh[k] > 0 && <i key={k} style={{ flexGrow: fresh[k], background: c }} />)}</div>
        <div className="legend">{FRESH.map(([k, c]) => <Link key={k} href={`/collaborateurs?fresh=${k}`}><i className="dot" style={{ background: c }} /><span className="grow">{FRESH_LABEL[k]}</span><span className="num">{fresh[k]}</span></Link>)}</div></section>
      <section className="card c4"><h2>Pays</h2>
        {top.map(([c, n]) => <Link className="hb" key={c} href={`/collaborateurs?country=${encodeURIComponent(c)}`} data-tip={pct(n)}><span>{c}</span><span className="num"><i style={{ width: `${(n / max) * 78}%` }} />{n}</span></Link>)}
        {rest.length > 0 && <div className="hb" data-tip={rest.map(([c, n]) => `${c} ${n}`).join(", ")} tabIndex={0}><span className="muted">{pl(rest.length, "autre")}</span><span className="num"><i style={{ width: `${(rest.reduce((t, x) => t + x[1], 0) / max) * 78}%`, background: "var(--f0)" }} />{rest.reduce((t, x) => t + x[1], 0)}</span></div>}</section>
      <div className="c4 stack" style={{ alignContent: "start", gap: 20 }}>
        <section className="card"><h2>Projets de recherche</h2>{[...REGISTRIES.map((r): [string, string, number] => [r, r, authors.filter((a) => a.registries.includes(r)).length]), ["both", "Les deux", authors.filter((a) => a.registries.length > 1).length] as [string, string, number]].map(([k, l, n]) => <Link className="hb" key={k} href={`/collaborateurs?registry=${k}`} data-r={k} data-tip={pct(n)}><span>{l}</span><span className="num"><i style={{ width: `${(n / total) * 78}%` }} />{n}</span></Link>)}</section>
        <section className="card"><h2>Type de population par centre</h2>{KINDS.map(([k, l]) => <Link className="hb" key={k} href={`/collaborateurs?kind=${k}`} data-tip={pct(byKind.get(k) ?? 0)}><span>{l}</span><span className="num"><i style={{ width: `${((byKind.get(k) ?? 0) / total) * 100}%` }} />{byKind.get(k) ?? 0}</span></Link>)}</section>
        <section className="card"><h2>{toFix ? `${pl(toFix, "fiche")} à corriger` : "Rien à corriger"}</h2><div className="legend" style={{ marginTop: 0 }}>{[...issues].sort((a, b) => b[1] - a[1]).map(([l, n]) => <Link key={l} href={`/collaborateurs?issue=${encodeURIComponent(l)}`}><span className="grow">{l}</span><span className="num">{n}</span></Link>)}</div></section>
      </div>
      <section className="card c4"><h2>Activité</h2>{feed.length ? <ul className="feed">{feed.map((c) => <li key={c.id}><Link href={`/collaborateurs/${c.author_id}`}>{fullName(c)}</Link><span className="muted">{fmtDate(c.at)}</span><p>{c.summary}{c.source === "author" ? " (par l’auteur)" : ""}</p></li>)}</ul> : <p className="muted">Les mises à jour des auteurs apparaîtront ici.</p>}</section>
    </div>
  </>;
}
