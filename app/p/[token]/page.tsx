import type { Metadata } from "next";
import { getAuthor } from "@/lib/repo.ts";
import { centerList, companyList } from "@/lib/entries.ts";
import { currentAuthor } from "@/lib/access.ts";
import { mailState } from "@/lib/send.ts";
import { resolveToken, studyAuthor } from "@/lib/portal.ts";
import { toProfile } from "@/lib/types.ts";
import { Portal } from "@/components/Portal.tsx";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "Your author profile" }, referrer: "no-referrer" };
export default async function Page({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ a?: string; expired?: string }> }) {
  const { token } = await params, { a, expired } = await searchParams;
  const scope = await resolveToken(token);
  if (!scope) return <main className="portal stack" lang="en"><div className="brand">Author<sup>matic</sup></div><h1 className="title">This link is no longer active.</h1><p className="muted">Please ask the study coordinator for a new one.</p></main>;
  const me = await currentAuthor(), found = me ? await getAuthor(me) : undefined, known = found && !found.archived ? found : undefined;
  const row = known && scope.study ? await studyAuthor(scope.study.id, known.id) : undefined;
  // Seule la fiche de l'auteur reconnu par son lien personnel s'ouvre. Création d'une fiche : lien général uniquement.
  const author = scope.study && !row ? undefined : known, isNew = !scope.study && a === "new", open = !!author || isNew;
  const [companies, centers] = open ? await Promise.all([companyList(), centerList()]) : [[], []];
  return <main className="portal stack l" lang="en">
    <header className="stack"><div className="brand" style={{ color: "var(--ink-2)" }}>Author<sup>matic</sup></div>
      {scope.study ? <div className="stack s"><p className="muted">{scope.study.collective ? `${scope.study.collective} manuscript` : "Manuscript"}</p><h1 className="title">{scope.study.title}</h1></div> : <h1 className="title">Your author profile</h1>}</header>
    <Portal key={`${a ?? ""}`} token={token} companies={companies} centers={centers} study={!!scope.study} expired={!!expired} ready={mailState() !== "absent"} isNew={isNew} author={author ? { id: author.id, profile: toProfile(author), orcid: { auto: author.orcid_auto, hints: author.orcid_hints } } : null}
      answer={row ? { status: row.status, support: row.support } : null} />
  </main>;
}
