import type { Metadata } from "next";
import { q } from "@/lib/db.ts";
import { getAuthor } from "@/lib/repo.ts";
import { centerList, companyList } from "@/lib/entries.ts";
import { resolveToken } from "@/lib/portal.ts";
import { toProfile, type StudyAuthor } from "@/lib/types.ts";
import { Portal } from "@/components/Portal.tsx";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "Your author profile" }, referrer: "no-referrer" };
export default async function Page({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ a?: string }> }) {
  const { token } = await params, { a } = await searchParams;
  const scope = await resolveToken(token);
  if (!scope) return <main className="portal stack" lang="en"><div className="brand">Author<sup>matic</sup></div><h1 className="title">This link is no longer active.</h1><p className="muted">Please ask the study coordinator for a new one.</p></main>;
  const found = a && a !== "new" ? await getAuthor(a) : undefined, author = found && !found.archived ? found : undefined;
  const [row] = author && scope.study ? await q<StudyAuthor>("select * from study_authors where study_id=$1 and author_id=$2", [scope.study.id, author.id]) : [];
  const open = !!author || a === "new";
  const [companies, centers] = open ? await Promise.all([companyList(), centerList()]) : [[], []];
  return <main className="portal stack l" lang="en">
    <header className="stack"><div className="brand" style={{ color: "var(--ink-2)" }}>Author<sup>matic</sup></div>
      {scope.study ? <div className="stack s"><p className="muted">{scope.study.collective ? `${scope.study.collective} manuscript` : "Manuscript"}</p><h1 className="title">{scope.study.title}</h1></div> : <h1 className="title">Your author profile</h1>}</header>
    <Portal key={`${a ?? ""}`} token={token} companies={companies} centers={centers} study={!!scope.study} isNew={a === "new"} author={author ? { id: author.id, profile: toProfile(author) } : null}
      answer={row ? { status: row.status, support: row.support } : null} />
  </main>;
}
