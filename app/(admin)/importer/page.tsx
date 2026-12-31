import Link from "next/link";
import { q } from "@/lib/db.ts";
import { getStudies } from "@/lib/repo.ts";
import { ImportTabs } from "@/components/ImportTabs.tsx";
import type { StudyAuthor } from "@/lib/types.ts";
export const metadata = { title: "Importer un tableau" };
export default async function Page({ searchParams }: { searchParams: Promise<{ etude?: string; tuto?: string }> }) {
  const [{ etude = "", tuto }, studies, links] = await Promise.all([searchParams, getStudies(), q<StudyAuthor>("select study_id, author_id, status, via from study_authors where not (status='declined' and via='admin') and status<>'requested'")]);
  const options = studies.map((s) => ({ id: s.id, title: s.title, collective: s.collective, authors: Object.fromEntries(links.filter((l) => l.study_id === s.id).map((l) => [l.author_id, l.status])) }));
  const known = options.some((s) => s.id === etude);
  return <><div className="head"><h1>Importer un tableau</h1><Link className="btn" href={known ? `/etudes/${etude}` : etude ? "/etudes" : "/collaborateurs"}>Annuler</Link></div>
    <ImportTabs guide={tuto !== undefined} studies={options} start={{ kind: known ? "old" : etude === "nouvelle" ? "new" : "none", study: known ? etude : "" }} /></>;
}
