import Link from "next/link";
import { notFound } from "next/navigation";
import { loadDirectory } from "@/lib/entries.ts";
import { getStudy, getStudyAuthors } from "@/lib/repo.ts";
import { StudyPicker } from "@/components/StudyPicker.tsx";
export const metadata = { title: "Choisir les auteurs" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const study = await getStudy((await params).id);
  if (!study) notFound();
  const [data, rows] = await Promise.all([loadDirectory(), getStudyAuthors(study.id)]);
  return <><div className="head"><div><h1>Choisir les auteurs</h1><p className="muted">{study.title}</p></div><span className="row"><Link className="btn" href={`/importer?etude=${study.id}`}>Importer un tableau</Link><Link className="btn" href={`/etudes/${study.id}`}>Annuler</Link></span></div>
    <StudyPicker {...data} study={{ id: study.id, collective: study.collective, authors: rows.map((r) => r.author_id) }} /></>;
}
