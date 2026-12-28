"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createStudy, setStudyAuthors } from "@/app/actions.ts";
import { Directory, type Entry } from "./Directory.tsx";

export function StudyPicker({ entries, studies, study }: { entries: Entry[]; studies: Record<string, string>; study?: { id: string; authors: string[] } }) {
  const router = useRouter();
  const [sel, setSel] = useState(new Set(study?.authors ?? []));
  const [title, setTitle] = useState(""), [group, setGroup] = useState("TRIGISTRY");
  const [busy, start] = useTransition();
  useEffect(() => {
    if (study) return;
    const saved = sessionStorage.getItem("am_pick");
    if (saved) { setSel(new Set(JSON.parse(saved))); sessionStorage.removeItem("am_pick"); }
  }, [study]);
  // Ordre de départ alphabétique ; il se règle ensuite dans l'étude.
  const ids = entries.filter((e) => sel.has(e.id)).map((e) => e.id);
  const save = () => start(async () => {
    if (study) { await setStudyAuthors(study.id, study.authors, ids); router.push(`/etudes/${study.id}`); }
    else router.push(`/etudes/${await createStudy(title, group, ids)}`);
  });
  return <>
    {!study && <div className="card grid2" style={{ gridTemplateColumns: "minmax(0,3fr) minmax(0,1fr)", marginBottom: 28 }}>
      <label className="field"><span>Titre du manuscrit</span><input className="input" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="field"><span>Registre ou groupe</span><input className="input" value={group} onChange={(e) => setGroup(e.target.value)} placeholder="Facultatif" /></label></div>}
    <Directory entries={entries} studies={studies} selected={sel} onSelect={setSel} dock={
      <div className="dock" role="region" aria-label="Auteurs choisis"><strong className="num">{sel.size} auteur{sel.size > 1 ? "s" : ""}</strong>
        {sel.size > 0 && <button className="btn s" onClick={() => setSel(new Set())}>Tout retirer</button>}
        <button className="btn main s" disabled={busy || !sel.size || (!study && !title.trim())} title={!study && !title.trim() ? "Indiquez d’abord le titre" : undefined} onClick={save}>{study ? "Enregistrer la liste" : "Créer l’étude"}</button></div>} />
  </>;
}
