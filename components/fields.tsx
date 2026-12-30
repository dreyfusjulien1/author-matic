"use client";
import { useId, useState, useTransition } from "react";
import { fold } from "@/lib/names.ts";
import { Icon } from "./ui.tsx";
import { cleanOrcid, orcidUrl } from "@/lib/orcid.ts";
import type { Center, OrcidHint } from "@/lib/types.ts";

/** Pastille « i » : l'aide apparaît au survol, au clavier et au toucher. */
export function Help({ text, about }: { text: string; about: string }) {
  const id = useId();
  return <span className="help"><button type="button" aria-label={`? ${about}`} aria-describedby={id}>i</button><span role="tooltip" id={id}>{text}</span></span>;
}

export function Field({ label, help, children }: { label: string; help: string; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return <div className="field"><div className="lab"><label htmlFor={id}>{label}</label><Help text={help} about={label} /></div>{children(id)}</div>;
}

const DEGREES = ["MD", "MD, PhD", "MD, MSc", "MD, MSc, PhD", "MD, MPH", "MD, MBA", "PhD", "MSc", "MSc, PhD", "BSc", "RN"];

export function Degrees({ id, value, onChange, required, lang }: { id: string; value: string; onChange: (v: string) => void; required: boolean; lang: "en" | "fr" }) {
  const [other, setOther] = useState(!!value && !DEGREES.includes(value));
  return <>
    <select id={id} className="input" required={required} value={other ? "*" : value} onChange={(e) => { const free = e.target.value === "*"; setOther(free); onChange(free ? "" : e.target.value); }}>
      <option value="">{lang === "en" ? "Select" : "Choisir"}</option>
      {DEGREES.map((d) => <option key={d} value={d}>{d}</option>)}
      <option value="*">{lang === "en" ? "Other" : "Autre"}</option>
    </select>
    {other && <input className="input" autoFocus={!value} required={required} aria-label={lang === "en" ? "Your degrees" : "Diplômes"} placeholder={lang === "en" ? "e.g. MD, FESC" : "ex. MD, FESC"} value={value} onChange={(e) => onChange(e.target.value)} />}
  </>;
}

/** Champ libre qui propose les centres déjà enregistrés. */
export function CenterInput({ id, value, centers, lang, onChange, onPick }: { id: string; value: string; centers: Center[]; lang: "en" | "fr"; onChange: (v: string) => void; onPick: (c: Center) => void }) {
  const [open, setOpen] = useState(false), [at, setAt] = useState(-1), [typed, setTyped] = useState(false);
  const words = typed ? fold(value).split(/\s+/).filter(Boolean) : [];
  const score = (c: Center) => (fold(c.name).startsWith(words[0] ?? "") ? 0 : words.every((w) => fold(c.name).includes(w)) ? 1 : 2);
  const hits = centers.filter((c) => { const t = fold([c.name, c.country, ...c.affiliations].join(" ")); return words.every((w) => t.includes(w)); }).sort((a, b) => score(a) - score(b)).slice(0, 40);
  const pick = (c: Center) => { onPick(c); setOpen(false); setAt(-1); setTyped(false); };
  const show = open && hits.length > 0;
  return <div className="combo" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) { setOpen(false); setTyped(false); } }}>
    <input id={id} className="input" role="combobox" aria-expanded={show} aria-controls={`${id}-l`} aria-autocomplete="list" aria-activedescendant={show && at >= 0 ? `${id}-${at}` : undefined} autoComplete="off" value={value}
      placeholder={lang === "en" ? "Type or pick from the list" : "Tapez ou choisissez dans la liste"}
      onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onChange={(e) => { onChange(e.target.value); setTyped(true); setOpen(true); setAt(-1); }}
      onKeyDown={(e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setOpen(true); const n = Math.max(0, Math.min(hits.length - 1, at + (e.key === "ArrowDown" ? 1 : -1))); setAt(n); document.getElementById(`${id}-${n}`)?.scrollIntoView({ block: "nearest" }); }
        else if (e.key === "Enter" && show && at >= 0) { e.preventDefault(); pick(hits[at]); }
        else if (e.key === "Escape") setOpen(false);
      }} />
    {show && <ul id={`${id}-l`} role="listbox" aria-label={lang === "en" ? "Known centers" : "Centres enregistrés"}>{hits.map((c, i) => (
      <li key={c.name} id={`${id}-${i}`} role="option" aria-selected={i === at} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(c)}><strong>{c.name}</strong><span>{c.country}</span></li>))}</ul>}
  </div>;
}

const O = {
  en: { found: "Found automatically. Please check that it is yours.", hints: "Is one of these you? Click to add it:", none: "no institution listed", see: "Open this ORCID record", find: "Find or create my ORCID iD" },
  fr: { found: "Trouvé automatiquement, à vérifier.", hints: "Même nom sur orcid.org. Cliquez si c’est cette personne :", none: "aucun établissement indiqué", see: "Voir la page ORCID", find: "Ouvrir orcid.org" },
};
/** ORCID : saisi, trouvé automatiquement (`found`), cherché avec le bouton (`search`, administrateurs), ou à choisir parmi les personnes du même nom. */
export function Orcid({ id, value, found, hints: known, lang, action, search, onChange }: { id: string; value: string; found?: string; hints: OrcidHint[]; lang: "en" | "fr"; action?: React.ReactNode; search?: () => Promise<{ sure: string; hints: OrcidHint[] } | null>; onChange: (v: string) => void }) {
  const t = O[lang], ok = cleanOrcid(value), link = (href: string, text: string) => <a href={href} target="_blank" rel="noreferrer">{text}</a>;
  const [busy, start] = useTransition(), [got, setGot] = useState<{ sure: string; hints: OrcidHint[] } | "ko" | null>(null);
  const hints = got && got !== "ko" ? got.hints : known, fresh = got && got !== "ko" ? got.sure : "";
  const run = search && (() => start(async () => { const r = await search().catch(() => null); setGot(r ?? "ko"); if (r?.sure) onChange(r.sure); }));
  return <>
    <input id={id} className="input num" value={value} placeholder="0000-0000-0000-0000" autoComplete="off" onChange={(e) => onChange(e.target.value)} onBlur={() => ok && onChange(ok)} />
    {ok ? <div className="small row wrap" style={{ gap: "4px 12px" }}>{(found === ok || fresh === ok) && <span className="warnink">{t.found}</span>}{link(orcidUrl(ok), t.see)}{found === ok && action}</div>
      : !value.trim() && <>
        {hints.length > 0 && <div className="stack s"><p className="muted small">{t.hints}</p><ul className="sugg">{hints.map((h) => <li key={h.orcid} className="row"><button type="button" className="grow" onClick={() => onChange(h.orcid)}><Icon n="plus" /><span>{h.name} <span className="muted small">{h.places.join(", ") || t.none}</span></span></button><span className="small">{link(orcidUrl(h.orcid), lang === "en" ? "See" : "Voir")}</span></li>)}</ul></div>}
        {got && !hints.length && <p className="muted small" role="status">{got === "ko" ? "La recherche n’a pas répondu. Réessayez dans un instant." : "Personne de ce nom n’a été trouvé."}</p>}
        <div className="small row wrap" style={{ gap: "4px 12px" }}>{run && <button type="button" className="btn s" disabled={busy} onClick={run}>{busy ? "Recherche…" : "Chercher l’ORCID"}</button>}{(run || !hints.length) && link("https://orcid.org/orcid-search/search", t.find)}</div></>}
  </>;
}
