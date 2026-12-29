"use client";
import { useState, useTransition } from "react";
import { createPersonalLink } from "@/app/actions.ts";
import { Copy } from "./ui.tsx";

/** Pour un auteur sans email valide, ou qui ne reçoit rien : l'administrateur lui transmet son lien lui-même. */
export function PersonalLink({ people, studyId }: { people: { id: string; name: string }[]; studyId: string | null }) {
  const one = people.length === 1 ? people[0].id : "";
  const [who, setWho] = useState(one), [link, setLink] = useState(""), [error, setError] = useState(""), [busy, start] = useTransition();
  const make = () => start(async () => { const r = await createPersonalLink(who, studyId); setLink(r ?? ""); setError(r ? "" : "Lien impossible à créer pour cette personne."); });
  return <>
    {!one && <select className="input" aria-label="Auteur" value={who} onChange={(e) => { setWho(e.target.value); setLink(""); setError(""); }}><option value="">Choisir un auteur</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
    {link ? <><div className="row"><input className="input grow small" readOnly value={link} aria-label="Lien personnel" onFocus={(e) => e.target.select()} /><Copy text={link} label="Copier" /></div><p className="muted small">Valable 30 jours. Il ouvre cette seule fiche : ne l’envoyez qu’à cette personne.</p></>
      : <div><button type="button" className="btn s" disabled={!who || busy} onClick={make}>{busy ? "Création…" : "Créer son lien"}</button></div>}
    {error && <p className="note err" role="alert">{error}</p>}
  </>;
}
