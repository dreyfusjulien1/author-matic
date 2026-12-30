import Link from "next/link";
import { getAllStudyAuthors, getStudies } from "@/lib/repo.ts";
import { Progress, tally } from "@/components/Status.tsx";
import { REGISTRIES, registriesIn } from "@/lib/registries.ts";
import { fmtDate } from "@/lib/dates.ts";
export const metadata = { title: "Études" };
export default async function Page({ searchParams }: { searchParams: Promise<{ registre?: string }> }) {
  const [all, links, { registre = "" }] = await Promise.all([getStudies(), getAllStudyAuthors(), searchParams]);
  const of = (r: string) => (r ? all.filter((s) => registriesIn(s.collective).some((x) => x === r)) : all), studies = of(registre);
  const block = (state: string, label: string) => { const list = studies.filter((s) => s.state === state); return list.length > 0 && <section className="card" style={{ marginBottom: 20 }}><h2>{label}</h2>{list.map((s) => { const n = tally(links.filter((l) => l.study_id === s.id)); return (
    <Link key={s.id} href={`/etudes/${s.id}`} className="studyrow">{s.collective && <span><span className="tag reg" data-r={registriesIn(s.collective)[0]}>{s.collective}</span></span>}<h3>{s.title}</h3><Progress n={n} /><span className="row between muted small num"><span>{n.confirmed} {n.confirmed > 1 ? "confirmés" : "confirmé"} sur {n.confirmed + n.pending}{n.requested ? `, ${n.requested} demande${n.requested > 1 ? "s" : ""} à valider` : ""}</span><span>{s.sent_at ? `Envoyée le ${fmtDate(s.sent_at)}` : `Créée le ${fmtDate(s.created_at)}`}</span></span></Link>); })}</section>; };
  return <><div className="head"><h1>Études</h1><Link className="btn main" href="/etudes/nouvelle">Nouvelle étude</Link></div>
    {all.length > 0 && <div className="scopes" role="group" aria-label="Projet de recherche" style={{ marginBottom: 20 }}>{["", ...REGISTRIES].map((r) => <Link key={r} data-r={r || undefined} aria-current={registre === r ? "true" : undefined} href={r ? `/etudes?registre=${r}` : "/etudes"}><span>{r || "Toutes"}</span><b className="num">{of(r).length}</b></Link>)}</div>}
    {studies.length ? <>{block("active", "En cours")}{block("done", "Terminées")}</> : <div className="card empty">{all.length ? "Aucune étude dans ce projet de recherche." : "Aucune étude pour l’instant."}</div>}</>;
}
