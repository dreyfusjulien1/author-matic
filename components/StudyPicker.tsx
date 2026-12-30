"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createStudy, setStudyAuthors } from "@/app/actions.ts";
import { REGISTRIES, registriesIn } from "@/lib/registries.ts";
import { Directory, type Entry } from "./Directory.tsx";

export function StudyPicker({ entries, studies, study }: { entries: Entry[]; studies: Record<string, string>; study?: { id: string; collective: string; authors: string[] } }) {
  const router = useRouter();
  const [sel, setSel] = useState(new Set(study?.authors ?? []));
  const [title, setTitle] = useState(""), [group, setGroup] = useState(study?.collective ?? "TRIGISTRY"), [other, setOther] = useState(false);
  // La liste s'ouvre sur le projet de recherche de l'étude ; un autre choix reste possible au-dessus d'elle.
  const inGroup = other ? [] : registriesIn(group), registry = inGroup.length === 1 ? inGroup[0] : undefined;
  const outside = registry ? entries.filter((e) => sel.has(e.id) && !e.registries.includes(registry)).length : 0;
  const [busy, start] = useTransition();
  useEffect(() => {
    if (study) return;
    const saved = sessionStorage.getItem("am_pick");
    if (saved) { const { ids, registry } = JSON.parse(saved); setSel(new Set(ids)); if (registriesIn(registry).length) setGroup(registry); sessionStorage.removeItem("am_pick"); }
  }, [study]);
  // Ordre de départ alphabétique ; il se règle ensuite dans l'étude.
  const ids = entries.filter((e) => sel.has(e.id)).map((e) => e.id);
  const save = () => start(async () => {
    if (study) { await setStudyAuthors(study.id, study.authors, ids); router.push(`/etudes/${study.id}`); }
    else router.push(`/etudes/${await createStudy(title, group, ids)}`);
  });
  return <>
    {!study && <div className="card row wrap" style={{ alignItems: "end", gap: 16, marginBottom: 28 }}>
      <label className="field grow" style={{ minWidth: 260 }}><span>Titre du manuscrit</span><input className="input" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <div className="field"><span>Projet de recherche</span><div className="seg" role="group" aria-label="Projet de recherche">{REGISTRIES.map((r) => <button key={r} type="button" aria-pressed={!other && group === r} onClick={() => { setOther(false); setGroup(r); }}>{r}</button>)}<button type="button" aria-pressed={other} onClick={() => { setOther(true); setGroup(""); }}>Autre</button></div></div>
      {other && <label className="field"><span>Nom du groupe</span><input className="input" value={group} onChange={(e) => setGroup(e.target.value)} placeholder="Facultatif" /></label>}</div>}
    {registry && <p className="note info" style={{ marginBottom: 20 }}>Tout auteur choisi devient aussi collaborateur de {registry}, même s’il n’est aujourd’hui que dans {REGISTRIES.filter((r) => r !== registry).join(" ou ")}. Cliquez sur « Tous » pour voir tout le monde.</p>}
    <Directory key={registry ?? ""} preset={{ registry }} entries={entries} studies={studies} selected={sel} onSelect={setSel} dock={
      <div className="dock" role="region" aria-label="Auteurs choisis"><strong className="num">{sel.size} auteur{sel.size > 1 ? "s" : ""}</strong>{outside > 0 && <span className="small">{outside} {outside > 1 ? "rejoindront" : "rejoindra"} {registry}</span>}
        {sel.size > 0 && <button className="btn s" onClick={() => setSel(new Set())}>Tout retirer</button>}
        <button className="btn main s" disabled={busy || !sel.size || (!study && !title.trim())} title={!study && !title.trim() ? "Indiquez d’abord le titre" : undefined} onClick={save}>{study ? "Enregistrer la liste" : "Créer l’étude"}</button></div>} />
  </>;
}
