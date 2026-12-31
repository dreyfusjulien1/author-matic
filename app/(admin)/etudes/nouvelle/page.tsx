import Link from "next/link";
import { loadDirectory } from "@/lib/entries.ts";
import { StudyPicker } from "@/components/StudyPicker.tsx";
export const metadata = { title: "Nouvelle étude" };
export default async function Page() { return <><div className="head"><h1>Nouvelle étude</h1><Link className="btn" href="/importer?etude=nouvelle">Importer un tableau</Link></div><StudyPicker {...(await loadDirectory())} /></>; }
