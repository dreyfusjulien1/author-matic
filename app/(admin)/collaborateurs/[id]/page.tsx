import Link from "next/link";
import { notFound } from "next/navigation";
import { q } from "@/lib/db.ts";
import { getAuthor, getChanges } from "@/lib/repo.ts";
import { centerList, companyList } from "@/lib/entries.ts";
import { fullName, issuesOf } from "@/lib/names.ts";
import { toProfile, type ResponseStatus } from "@/lib/types.ts";
import { ArchiveButton, AuthorEditor, FlagButton, RestoreButton } from "@/components/AuthorEditor.tsx";
import { AuthorRegistries } from "@/components/Registries.tsx";
import { Status } from "@/components/Status.tsx";
import { PersonalLink } from "@/components/PersonalLink.tsx";
import { fmtDate } from "@/lib/dates.ts";

const SOURCE = { author: "Auteur", admin: "Administrateur", import: "Import" };
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) { const a = await getAuthor((await params).id); return { title: a ? fullName(a) : "Fiche" }; }
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const a = await getAuthor((await params).id);
  if (!a) notFound();
  const [changes, companies, centers, studies] = await Promise.all([getChanges(a.id), companyList(), centerList(),
    q<{ id: string; title: string; status: ResponseStatus }>("select s.id, s.title, sa.status from study_authors sa join studies s on s.id=sa.study_id where sa.author_id=$1 and not (sa.status='declined' and sa.via='admin') order by s.created_at desc", [a.id])]);
  const issues = issuesOf(a), flagged = a.needs_review || !!a.note;
  return <>
    <div className="head"><div><h1>{fullName(a)}</h1><p className="muted">{a.verified_at ? `Actualisée le ${fmtDate(a.verified_at)} par ${a.verified_by === "author" ? "l’auteur" : a.verified_by === "admin" ? "un administrateur" : a.verified_by}` : "Jamais confirmée par l’auteur"}</p></div><ArchiveButton id={a.id} archived={a.archived} /></div>
    {issues.length > 0 && <div className="note row wrap between" style={{ marginBottom: 20 }}><span>{issues.map((i) => i.label).join(" · ")}</span>{flagged && <FlagButton id={a.id} />}</div>}
    <div className="dash">
      <div className="card c8"><AuthorEditor version={`${a.updated_at}${a.verified_at}`} id={a.id} seen={a.updated_at} initial={toProfile(a)} orcid={{ auto: a.orcid_auto, hints: a.orcid_hints }} companies={companies} centers={centers} /></div>
      <div className="c4 stack" style={{ alignContent: "start" }}>
        <section className="card"><h2>Projets de recherche</h2><AuthorRegistries id={a.id} value={a.registries} /></section>
        <section className="card"><h2>Études</h2>{studies.length ? <ul className="feed">{studies.map((s) => <li key={s.id}><Link href={`/etudes/${s.id}`}>{s.title}</Link><Status s={s.status} /></li>)}</ul> : <p className="muted">Aucune étude.</p>}</section>
        {!a.archived && <section className="card stack"><div className="stack s"><h2 style={{ margin: 0 }}>Lien personnel</h2><p className="muted small">Pour que cette personne mette à jour sa fiche.</p></div><PersonalLink studyId={null} people={[{ id: a.id, name: fullName(a) }]} /></section>}
        <section className="card"><h2>Historique</h2><ul className="feed">{changes.map((c) => <li key={c.id}><span>{c.summary}</span><span className="muted">{fmtDate(c.at)}</span><p>{c.actor || SOURCE[c.source]}</p>{c.before && c.summary.startsWith("Modifié") && <div style={{ gridColumn: "1 / -1", marginLeft: -10 }}><RestoreButton id={c.id} /></div>}</li>)}</ul></section>
      </div>
    </div>
  </>;
}
