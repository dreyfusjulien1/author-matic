import Link from "next/link";
import { getAllStudyAuthors, getStudies } from "@/lib/repo.ts";
import { Progress, tally } from "@/components/Status.tsx";
import { fmtDate } from "@/lib/dates.ts";
export const metadata = { title: "Études" };
export default async function Page() {
  const [studies, links] = await Promise.all([getStudies(), getAllStudyAuthors()]);
  const block = (state: string, label: string) => { const list = studies.filter((s) => s.state === state); return list.length > 0 && <section className="card" style={{ marginBottom: 20 }}><h2>{label}</h2>{list.map((s) => { const n = tally(links.filter((l) => l.study_id === s.id)); return (
    <Link key={s.id} href={`/etudes/${s.id}`} className="studyrow"><h3>{s.title}</h3><Progress n={n} /><span className="row between muted small num"><span>{n.confirmed} {n.confirmed > 1 ? "confirmés" : "confirmé"} sur {n.confirmed + n.pending + n.declined}{n.requested ? `, ${n.requested} demande${n.requested > 1 ? "s" : ""} à valider` : ""}</span><span>{s.sent_at ? `Envoyée le ${fmtDate(s.sent_at)}` : `Créée le ${fmtDate(s.created_at)}`}</span></span></Link>); })}</section>; };
  return <><div className="head"><h1>Études</h1><Link className="btn main" href="/etudes/nouvelle">Nouvelle étude</Link></div>
    {studies.length ? <>{block("active", "En cours")}{block("done", "Terminées")}</> : <div className="card empty">Aucune étude pour l’instant.</div>}</>;
}
