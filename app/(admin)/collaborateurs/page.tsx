import Link from "next/link";
import { loadDirectory } from "@/lib/entries.ts";
import { Browse, type Preset } from "@/components/Directory.tsx";
export const metadata = { title: "Collaborateurs" };
const KEYS = ["registry", "country", "kind", "center", "fresh", "coi", "company", "study", "title", "orcid", "issue"] as const;
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const [data, params] = await Promise.all([loadDirectory(), searchParams]);
  const preset: Preset = Object.fromEntries(KEYS.filter((k) => params[k]).map((k) => [k, params[k]]));
  return <>
    <div className="head"><h1>Collaborateurs</h1><span className="row"><Link className="btn" href="/importer">Importer un tableau</Link><Link className="btn main" href="/collaborateurs/nouveau">Ajouter</Link></span></div>
    <Browse key={JSON.stringify(preset)} {...data} preset={preset} />
  </>;
}
