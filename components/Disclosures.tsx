"use client";
import { useId, useRef, useState } from "react";
import type { Coi, Interest } from "@/lib/types.ts";
import { CATEGORIES, FAMILIES, NO_DRAFT, addNames, common, settle, splitCompanies, type Draft } from "@/lib/coi.ts";
import { suggest } from "@/lib/companies.ts";
import { norm } from "@/lib/names.ts";
import { Field } from "./fields.tsx";
import { Icon } from "./ui.tsx";

const T = {
  en: {
    by: "Start from", type: "Type of link", org: "Company", which: "Which companies?", whichFor: (x: string) => `${x}: with which companies?`, more: "Another company?", kinds: "What did you have with them?", kindsFor: (x: string) => `What did you have with ${x}?`,
    ph: "Type a company name", addOne: (x: string) => `Add “${x}”`, reuse: "Already in your answers:", addAll: "Add all", remove: "Remove", edit: "Edit", save: "Add to my list", update: "Save the change", cancel: "Cancel", none: "No, none of these",
    paid: "Who received it?", me: "Me", inst: "My institution", na: "Not specified", comment: "Comment (optional)", varies: "Differs by company", list: "Your list", showAll: (n: number) => `Show all ${n}`, undo: "Undo", gone: (x: string) => `${x} removed.`, allGone: "Your disclosures were removed.",
    h: "Type a name and press Enter. You can add several.", paidH: "Choose “My institution” if the money went to your hospital or university, not to you.",
  },
  fr: {
    by: "Partir de", type: "Type de lien", org: "Entreprise", which: "Quelles entreprises ?", whichFor: (x: string) => `${x} : avec quelles entreprises ?`, more: "Une autre entreprise ?", kinds: "Quels liens ?", kindsFor: (x: string) => `Quels liens avec ${x} ?`,
    ph: "Nom de l’entreprise", addOne: (x: string) => `Ajouter « ${x} »`, reuse: "Déjà citées :", addAll: "Tout ajouter", remove: "Retirer", edit: "Modifier", save: "Ajouter à la liste", update: "Enregistrer la modification", cancel: "Annuler", none: "Aucun lien d’intérêt",
    paid: "Qui a reçu ?", me: "L’auteur", inst: "Son institution", na: "Non précisé", comment: "Commentaire (facultatif)", varies: "Différent selon l’entreprise", list: "Liens ajoutés", showAll: (n: number) => `Tout voir (${n})`, undo: "Annuler", gone: (x: string) => `${x} : retiré.`, allGone: "Les liens d’intérêt ont été retirés.",
    h: "Tapez un nom puis Entrée. Vous pouvez en mettre plusieurs.", paidH: "« Son institution » si l’argent a été versé à l’hôpital ou à l’université.",
  },
};
const byId = new Map(CATEGORIES.map((c) => [c.id, c]));
type State = { coi: Coi; rows: Interest[]; draft: Draft };

/** Un seul cadre de saisie, dans le sens que l'on veut : type puis entreprises, ou entreprises puis types. La liste se remplit dessous. */
export function Disclosures({ coi, rows, draft, onChange, companies, lang }: State & { onChange: (s: Partial<State>) => void; companies: string[]; lang: "en" | "fr" }) {
  const t = T[lang], [mode, setMode] = useState<"type" | "org">("type"), [all, setAll] = useState(false), [undo, setUndo] = useState<(State & { text: string }) | null>(null);
  const box = useRef<HTMLDivElement>(null), title = useId();
  const label = (id: number) => (lang === "en" ? byId.get(id)!.short : byId.get(id)!.fr);
  const names = (ids: number[]) => ids.map(label).join(" + ");
  const editing = draft.replaces.length > 0, ready = draft.types.length > 0 && (draft.companies.length > 0 || !!draft.text.trim());
  const set = (patch: Partial<Draft>) => { setUndo(null); onChange({ coi: coi === "none" ? "unknown" : coi, draft: { ...draft, ...patch } }); };
  const pick = (more: string[]) => set({ companies: addNames(draft.companies, more, rows, companies), text: "" });
  const cancel = () => onChange({ draft: NO_DRAFT });
  const save = () => { const r = settle(rows, draft, companies); if (!r.missing) onChange({ coi: "some", rows: r.rows, draft: NO_DRAFT }); };
  const edit = (mine: Interest[]) => {
    setUndo(null);
    onChange({ draft: { types: [...new Set(mine.map((r) => r.category))], companies: [...new Set(mine.map((r) => r.entity))], text: "", recipient: common(mine, "recipient"), comment: common(mine, "comment"), replaces: mine } });
    requestAnimationFrame(() => box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  };
  const drop = (mine: Interest[], text: string) => { setUndo({ coi, rows, draft, text }); const left = rows.filter((r) => !mine.includes(r)); onChange({ rows: left, coi: left.length ? "some" : "unknown", draft: draft.replaces.some((r) => mine.includes(r)) ? NO_DRAFT : draft }); };
  const none = () => { setUndo(rows.length ? { coi, rows, draft, text: t.allGone } : null); onChange({ coi: coi === "none" ? "unknown" : "none", rows: [], draft: NO_DRAFT }); };

  const has = (id: number, name: string) => rows.some((r) => r.category === id && norm(r.entity) === norm(name));
  const cited = addNames([], rows.map((r) => r.entity), [], []).filter((c) => !draft.companies.some((x) => norm(x) === norm(c)) && !(draft.types.length && draft.types.every((id) => has(id, c))));
  const step1 = <div className="kindsof" role="group" aria-label={mode === "org" ? t.kinds : t.type}>{FAMILIES.map((f) => <div key={f.en}><h3>{lang === "en" ? f.en : f.fr}</h3><ul>{f.ids.map((id) => {
    const on = draft.types.includes(id), n = addNames([], rows.filter((r) => r.category === id).map((r) => r.entity), [], []).length;
    return <li key={id}><button type="button" className="tick" data-full={byId.get(id)!.full} aria-pressed={on} onClick={() => set({ types: on ? draft.types.filter((x) => x !== id) : [...draft.types, id].sort((a, b) => a - b) })}>
      <span className="box">{on && <Icon n="check" />}</span><span>{label(id)}</span>{n > 0 && <span className="n">{n}</span>}</button></li>; })}</ul></div>)}</div>;
  const step2 = <div className="stack s">
    {draft.companies.length > 0 && <ul className="chips">{draft.companies.map((c) => <li key={c} className="co"><span>{c}</span><button type="button" aria-label={`${t.remove} ${c}`} onClick={() => set({ companies: draft.companies.filter((x) => x !== c) })}><Icon n="x" /></button></li>)}</ul>}
    <Field label={draft.companies.length ? t.more : mode === "type" ? t.whichFor(names(draft.types)) : t.which} help={t.h}>{(id) => <CompanyInput id={id} value={draft.text} onChange={(text) => set({ text })} onAdd={pick} onEmptyEnter={save} companies={companies} addLabel={t.addOne} placeholder={t.ph} />}</Field>
    {cited.length > 0 && <div className="chips reuse"><span className="muted small">{t.reuse}</span>{cited.slice(0, 20).map((c) => <button type="button" key={c} className="chip" onClick={() => pick([c])}><Icon n="plus" />{c}</button>)}{cited.length > 1 && <button type="button" className="btn ghost s" onClick={() => pick(cited)}>{t.addAll}</button>}</div>}
  </div>;

  const groups = new Map<string, Interest[]>();
  for (const r of rows) { const k = mode === "type" ? String(r.category) : norm(r.entity); groups.set(k, [...(groups.get(k) ?? []), r]); }
  const order = FAMILIES.flatMap((f) => f.ids);
  const lines = [...groups.values()].sort((a, b) => (mode === "type" ? order.indexOf(a[0].category) - order.indexOf(b[0].category) : 0));
  const detail = (mine: Interest[]) => { const r = common(mine, "recipient"), c = common(mine, "comment"); const x = [r && (r === "me" ? t.me : t.inst).toLowerCase(), c].filter(Boolean).join(", "); return x && ` (${x})`; };

  return <>
    <div className="entry" ref={box}>
      <div className="row wrap by"><strong className="small" id={title}>{t.by}</strong><div className="seg" role="group" aria-labelledby={title}>
        <button type="button" aria-pressed={mode === "type"} onClick={() => setMode("type")}>{t.type}</button><button type="button" aria-pressed={mode === "org"} onClick={() => setMode("org")}>{t.org}</button></div></div>
      {mode === "type" ? <>{step1}{(draft.types.length > 0 || draft.companies.length > 0 || draft.text) && <div className="step">{step2}</div>}</>
        : <><div className="step">{step2}</div><div className="stack s"><strong className="small">{draft.companies.length ? t.kindsFor(draft.companies.join(", ")) : t.kinds}</strong>{step1}</div></>}
      {ready && <div className="step grid2">
        <Field label={t.paid} help={t.paidH}>{(id) => <select id={id} className="input" value={draft.recipient ?? "*"} onChange={(e) => set({ recipient: e.target.value as Interest["recipient"] })}>
          {draft.recipient === null && <option value="*" disabled>{t.varies}</option>}<option value="">{t.na}</option><option value="me">{t.me}</option><option value="institution">{t.inst}</option></select>}</Field>
        <label className="field"><span>{t.comment}</span><input className="input" value={draft.comment ?? ""} placeholder={draft.comment === null ? t.varies : undefined} onChange={(e) => set({ comment: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } }} /></label></div>}
      {(ready || editing) && <div className="row wrap"><button type="button" className="btn main" disabled={!ready} onClick={save}><Icon n={editing ? "check" : "plus"} />{editing ? t.update : t.save}</button><button type="button" className="btn ghost" onClick={cancel}>{t.cancel}</button></div>}
      {!ready && !editing && <button type="button" className="tick none" aria-pressed={coi === "none"} onClick={none}><span className="box">{coi === "none" && <Icon n="check" />}</span><span>{t.none}</span></button>}
    </div>
    {undo && <p className="note info row between" role="status"><span>{undo.text}</span><button type="button" className="btn s" onClick={() => { onChange({ coi: undo.coi, rows: undo.rows, draft: undo.draft }); setUndo(null); }}>{t.undo}</button></p>}
    {lines.length > 0 && <div className="stack s"><strong className="small">{t.list}</strong><div className="links">{(all || lines.length <= 12 ? lines : lines.slice(0, 8)).map((mine) => {
      const head = mode === "type" ? label(mine[0].category) : mine[0].entity;
      return <div className="linkrow" key={head} data-editing={mine.some((r) => draft.replaces.includes(r))}><div><strong>{head}</strong><span>{mode === "type" || common(mine, "recipient") !== null && common(mine, "comment") !== null ? <>{mine.map((r) => (mode === "type" ? r.entity : label(r.category))).join(mode === "type" ? ", " : " · ")}{detail(mine)}</> : mine.map((r) => label(r.category) + detail([r])).join(" · ")}</span></div>
        <button type="button" className="btn s" aria-label={`${t.edit} ${head}`} onClick={() => edit(mine)}>{t.edit}</button><button type="button" className="icon" aria-label={`${t.remove} ${head}`} onClick={() => drop(mine, t.gone(head))}><Icon n="x" /></button></div>; })}</div>
      {!all && lines.length > 12 && <div><button type="button" className="btn s" onClick={() => setAll(true)}>{t.showAll(lines.length)}</button></div>}</div>}
  </>;
}

/** Champ d'ajout : Entrée ajoute le nom et vide le champ pour le suivant ; Entrée sur un champ vide valide l'ensemble. */
function CompanyInput({ id, value, onChange, onAdd, onEmptyEnter, companies, addLabel, placeholder }: { id: string; value: string; onChange: (v: string) => void; onAdd: (names: string[]) => void; onEmptyEnter: () => void; companies: string[]; addLabel: (x: string) => string; placeholder: string }) {
  const list = useId(), [at, setAt] = useState(0), [shut, setShut] = useState(true);
  const typed = value.trim(), many = splitCompanies(value);
  const hits = many.length < 2 ? suggest(companies, typed) : [];
  const options = [...hits.map((c) => ({ text: c, names: [c] })), ...(typed && !hits.some((c) => norm(c) === norm(typed)) ? [{ text: addLabel(many.join(", ")), names: many }] : [])];
  const show = !shut && options.length > 0;
  // La première suggestion est déjà choisie : « edw » puis Entrée donne Edwards Lifesciences.
  const move = (n: number) => { setAt(n); document.getElementById(`${list}-${n}`)?.scrollIntoView({ block: "nearest" }); };
  const pick = (names: string[]) => { onAdd(names); setAt(0); };
  return <div className="combo" onBlur={() => setShut(true)} onFocus={() => setShut(false)}>
    <input id={id} className="input" role="combobox" aria-expanded={show} aria-controls={list} aria-autocomplete="list" aria-activedescendant={show ? `${list}-${at}` : undefined} autoComplete="off" enterKeyHint="done" value={value} placeholder={placeholder}
      onChange={(e) => { onChange(e.target.value); setAt(0); setShut(false); }}
      onKeyDown={(e) => {
        if (e.key === "Enter") { e.preventDefault(); if (show) pick(options[at].names); else if (many.length) pick(many); else onEmptyEnter(); }
        else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && show) { e.preventDefault(); move(Math.max(0, Math.min(options.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)))); }
        else if (e.key === "Escape") setShut(true);
      }} />
    {show && <ul id={list} role="listbox" aria-label={placeholder}>{options.map((o, i) => <li key={o.text} id={`${list}-${i}`} role="option" aria-selected={i === at} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o.names)}><strong>{o.text}</strong></li>)}</ul>}
  </div>;
}
