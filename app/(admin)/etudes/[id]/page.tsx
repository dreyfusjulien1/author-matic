import { notFound } from "next/navigation";
import { q } from "@/lib/db.ts";
import { getAuthors, getStudy, getStudyAuthors } from "@/lib/repo.ts";
import { baseUrl } from "@/lib/portal.ts";
import { validEmails } from "@/lib/names.ts";
import { inRegistries } from "@/lib/registries.ts";
import { diffLabels } from "@/lib/save.ts";
import { toProfile, type Author } from "@/lib/types.ts";
import { StudyView, type StudyRow } from "@/components/StudyView.tsx";
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) { return { title: (await getStudy((await params).id))?.title ?? "Étude" }; }
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const study = await getStudy((await params).id);
  if (!study) notFound();
  const [links, base, all] = await Promise.all([getStudyAuthors(study.id), baseUrl(), getAuthors()]);
  const people = new Map((await q<Author>("select a.* from authors a join study_authors s on s.author_id=a.id where s.study_id=$1", [study.id])).map((a) => [a.id, a]));
  const rows: StudyRow[] = links.map((l) => { const a = people.get(l.author_id)!; return {
    id: a.id, profile: toProfile(a), status: l.status, responded_at: l.responded_at, certified: l.via === "author" && l.status === "confirmed" && !!l.snapshot,
    changedSince: l.via === "author" && l.status === "confirmed" && !!l.snapshot && diffLabels(l.snapshot, { ...toProfile(a), orcid: l.snapshot.orcid }).length > 0, emails: validEmails(a.emails) }; });
  const link = `${base}/p/${study.token}`;
  return <StudyView study={study} rows={rows} link={link} isLocal={/\/\/(localhost|127\.|\[::1\])/.test(base)} fill={{ titre: study.title, collectif: study.collective, lien: link }} registry={inRegistries(all, study.collective).length} />;
}
