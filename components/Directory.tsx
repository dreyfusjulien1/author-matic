"use client";
import { useDeferredValue, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { setRegistry } from "@/app/actions.ts";
import { REGISTRIES, type Registry } from "@/lib/registries.ts";
import type { Coi } from "@/lib/types.ts";
import { FRESH_LABEL, fold, type Freshness, type Kind } from "@/lib/names.ts";
import { Mark } from "./Registries.tsx";
import { Copy, fmt, Icon, Kinds } from "./ui.tsx";

export type Entry = {
  id: string; registries: string[]; first: string; last: string; degrees: string; title: string; emails: string[]; countries: string[]; center: string;
  kinds: Kind[]; coi: Coi; companies: string[]; fresh: Freshness; verified_at: string | null; studies: string[]; issues: string[]; affiliations: string; orcid: "yes" | "auto" | "hint" | "no";
};
type FacetId = "country" | "kind" | "center" | "fresh" | "coi" | "company" | "study" | "title" | "orcid" | "issue";
export type Preset = Partial<Record<FacetId | "registry", string>>;
type Picks = Partial<Record<FacetId, Record<string, "in" | "out">>>;

const COI: Record<Coi, string> = { none: "Aucun lien", some: "Liens déclarés", unknown: "Non renseigné" };
const ORCID: Record<Entry["orcid"], string> = { yes: "Renseigné", auto: "Trouvé, à vérifier", hint: "Proposition à choisir", no: "Manquant" };
const KIND: Record<Kind, string> = { medical: "Médical", surgical: "Chirurgical", transcatheter: "Transcathéter" };
const FACETS: { id: FacetId; label: string; get: (e: Entry) => string[]; name?: (v: string) => string; open?: boolean; order?: string[] }[] = [
  { id: "country", label: "Pays", get: (e) => e.countries, open: true },
  { id: "kind", label: "Type de population par centre", get: (e) => e.kinds, name: (v) => KIND[v as Kind], open: true, order: ["medical", "surgical", "transcatheter"] },
  { id: "center", label: "Centre", get: (e) => (e.center ? [e.center] : []) },
  { id: "fresh", label: "Dernière actualisation", get: (e) => [e.fresh], name: (v) => FRESH_LABEL[v as Freshness], open: true, order: ["fresh", "aging", "stale", "never"] },
  { id: "coi", label: "Liens d’intérêt", get: (e) => [e.coi], name: (v) => COI[v as Coi], order: ["none", "some", "unknown"] },
  { id: "company", label: "Entreprise", get: (e) => e.companies },
  { id: "study", label: "Étude", get: (e) => e.studies },
  { id: "title", label: "Titre", get: (e) => [...(e.title ? [e.title] : []), ...e.degrees.split(",").map((d) => d.trim()).filter(Boolean)] },
  { id: "orcid", label: "ORCID", get: (e) => [e.orcid], name: (v) => ORCID[v as Entry["orcid"]], order: ["yes", "auto", "hint", "no"] },
  { id: "issue", label: "À corriger", get: (e) => e.issues },
];

/** Le choix du projet de recherche est au-dessus de la liste : c'est le premier tri, et celui de l'export. */
const SCOPES: [string, string, (e: Entry) => boolean][] = [
  ["", "Tous", () => true],
  ...REGISTRIES.map((r): [string, string, (e: Entry) => boolean] => [r, r, (e) => e.registries.includes(r)]),
  ["both", "Les deux", (e) => e.registries.length > 1],
  ["none", "Sans projet", (e) => !e.registries.length],
];

export function useDirectory(entries: Entry[], preset: Preset) {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState(SCOPES.some(([k]) => k === preset.registry) ? preset.registry! : "");
  const [picks, setPicks] = useState<Picks>(() => Object.fromEntries(Object.entries(preset).filter(([k]) => k !== "registry").map(([k, v]) => [k, { [v!]: "in" }])));
  const text = useDeferredValue(query);
  const result = useMemo(() => {
    const words = fold(text).split(/\s+/).filter(Boolean);
    const found = entries.filter((e) => { const hay = fold([e.first, e.last, e.center, e.affiliations, ...e.emails, ...e.countries].join(" ")); return words.every((w) => hay.includes(w)); });
    const ok = (e: Entry, f: (typeof FACETS)[number]) => {
      const sel = Object.entries(picks[f.id] ?? {}); if (!sel.length) return true;
      const have = f.get(e), ins = sel.filter(([, s]) => s === "in");
      return (!ins.length || ins.some(([v]) => have.includes(v))) && !sel.some(([v, s]) => s === "out" && have.includes(v));
    };
    const inScope = SCOPES.find(([k]) => k === scope)![2], base = found.filter(inScope);
    const counts = Object.fromEntries(FACETS.map((f) => {
      const n = new Map<string, number>();
      for (const e of entries) for (const v of f.get(e)) if (!n.has(v)) n.set(v, 0);
      for (const e of base) if (FACETS.every((g) => g === f || ok(e, g))) for (const v of new Set(f.get(e))) n.set(v, n.get(v)! + 1);
      return [f.id, n];
    })) as Record<FacetId, Map<string, number>>;
    const near = found.filter((e) => FACETS.every((f) => ok(e, f))), scopes = Object.fromEntries(SCOPES.map(([k, , is]) => [k, near.filter(is).length]));
    return { scopes, rows: base.filter((e) => FACETS.every((f) => ok(e, f))), counts };
  }, [entries, text, picks, scope]);
  const active = Object.values(picks).reduce((n, p) => n + Object.keys(p ?? {}).length, 0);
  return { query, setQuery, scope, setScope, picks, setPicks, active, ...result };
}

function Facet({ f, counts, picks, set, names }: { f: (typeof FACETS)[number]; counts: Map<string, number>; picks: Record<string, "in" | "out">; set: (p: Record<string, "in" | "out">) => void; names: Record<string, string> }) {
  const [all, setAll] = useState(false), [find, setFind] = useState("");
  const label = (v: string) => f.name?.(v) ?? names[v] ?? v;
  // Une longue liste ne montre que ce qui existe dans le projet affiché ; un choix déjà coché reste visible.
  const values = [...counts.keys()].filter((v) => f.order || counts.get(v) || picks[v]).sort((a, b) => f.order ? f.order.indexOf(a) - f.order.indexOf(b) : counts.get(b)! - counts.get(a)! || label(a).localeCompare(label(b), "fr"));
  const long = values.length > 8;
  const shown = find ? values.filter((v) => fold(label(v)).includes(fold(find))).slice(0, 30) : all ? values : values.filter((v, i) => i < 7 || picks[v]);
  const toggle = (v: string, s: "in" | "out") => { const next = { ...picks }; if (next[v] === s) delete next[v]; else next[v] = s; set(next); };
  if (!values.length) return null;
  return (
    <details open={f.open || Object.keys(picks).length > 0}>
      <summary><span>{f.label}{f.id === "country" && <span className="total num"><span className="sr"> : </span>{values.filter((v) => counts.get(v)).length}</span>}</span><Icon n="down" /></summary>
      {long && <input className="input" style={{ minHeight: 32, padding: "3px 10px", margin: "6px 0", fontSize: 14 }} placeholder={`Chercher parmi ${values.length}`} aria-label={`Chercher : ${f.label}`} value={find} onChange={(e) => setFind(e.target.value)} />}
      {shown.map((v) => (
        <div className="facet" key={v} data-s={picks[v]}>
          <button type="button" aria-pressed={!!picks[v]} title={label(v)} onClick={() => toggle(v, picks[v] ?? "in")}><span className="box">{picks[v] && <Icon n={picks[v] === "in" ? "check" : "minus"} />}</span><span>{label(v)}</span><span className="n num">{counts.get(v)}</span></button>
          <button type="button" className="ex" aria-label={`Exclure ${label(v)}`} onClick={() => toggle(v, "out")}>{picks[v] === "out" ? "Exclu" : "Exclure"}</button>
        </div>))}
      {long && !find && <button type="button" className="btn ghost s" onClick={() => setAll(!all)}>{all ? "Réduire" : `Tout voir (${values.length})`}</button>}
    </details>
  );
}

export function Directory({ entries, studies, preset = {}, selected, onSelect, dock, onRegistry, onScope }: {
  entries: Entry[]; studies: Record<string, string>; preset?: Preset; selected: Set<string>; onSelect: (s: Set<string>) => void; dock: React.ReactNode; onRegistry?: (e: Entry[], r: Registry, on: boolean) => void; onScope?: (s: string) => void;
}) {
  const d = useDirectory(entries, preset), [open, setOpen] = useState(false);
  const [sort, setSort] = useState<{ k: "last" | "center" | "country" | "verified"; up: boolean }>({ k: "last", up: true });
  const rows = useMemo(() => {
    const key = (e: Entry) => sort.k === "last" ? fold(e.last + " " + e.first) : sort.k === "center" ? fold(e.center || "zzz") : sort.k === "country" ? fold(e.countries[0] ?? "zzz") : e.verified_at ?? "";
    return [...d.rows].sort((a, b) => (key(a).localeCompare(key(b)) || fold(a.last).localeCompare(fold(b.last))) * (sort.up ? 1 : -1));
  }, [d.rows, sort]);
  const allOn = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const flip = (ids: string[], on: boolean) => { const s = new Set(selected); ids.forEach((i) => (on ? s.add(i) : s.delete(i))); onSelect(s); };
  const Th = ({ k, children }: { k: typeof sort.k; children: string }) => <th aria-sort={sort.k === k ? (sort.up ? "ascending" : "descending") : undefined}><button onClick={() => setSort({ k, up: sort.k === k ? !sort.up : true })}>{children}{sort.k === k ? (sort.up ? " ↑" : " ↓") : ""}</button></th>;
  return (
    <div className="dir">
      <aside className="filters" aria-label="Filtres" data-open={open || undefined}>
        <div className="row between" style={{ minHeight: 34 }}><strong>Filtres</strong><span className="row" style={{ gap: 6 }}>{d.active > 0 && <button className="btn ghost s" onClick={() => d.setPicks({})}>Effacer ({d.active})</button>}<button className="btn s fopen" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Masquer" : "Afficher"}</button></span></div>
        {FACETS.map((f) => <Facet key={f.id} f={f} counts={d.counts[f.id]} names={studies} picks={d.picks[f.id] ?? {}} set={(p) => d.setPicks({ ...d.picks, [f.id]: p })} />)}
      </aside>
      <div className="stack">
        <div className="scopes" role="group" aria-label="Projet de recherche">{SCOPES.filter(([k]) => k !== "none" || d.scope === "none" || entries.some((e) => !e.registries.length)).map(([k, l]) =>
          <button key={k} data-r={k || undefined} aria-pressed={d.scope === k} onClick={() => { d.setScope(k); onScope?.(k); }}><span>{l}</span><b className="num">{d.scopes[k]}</b></button>)}</div>
        <div className="row wrap"><div className="search grow" style={{ minWidth: 200 }}><Icon n="search" /><input className="input" type="search" placeholder="Nom, hôpital, ville, email" aria-label="Rechercher" value={d.query} onChange={(e) => d.setQuery(e.target.value)} /></div>
          <span className="muted num" role="status">{rows.length} sur {entries.length}</span>
          {onRegistry && <form action="/api/export" method="post"><input type="hidden" name="ids" value={rows.map((r) => r.id).join(",")} /><input type="hidden" name="registry" value={d.scope} /><button className="btn" disabled={!rows.length} title="Exporter la liste affichée"><Icon n="dl" />Exporter en Excel</button></form>}</div>
        {rows.length ? <div className="tablewrap"><table>
          <thead><tr><th><input type="checkbox" aria-label="Tout sélectionner" checked={allOn} onChange={() => flip(rows.map((r) => r.id), !allOn)} /></th><Th k="last">Nom</Th>{REGISTRIES.map((r) => <th key={r} className="regcol" data-r={r}>{r}</th>)}<Th k="center">Centre</Th><Th k="country">Pays</Th><th>Liens d’intérêt</th><Th k="verified">Actualisée</Th></tr></thead>
          <tbody>{rows.map((e) => (
            <tr key={e.id} data-on={selected.has(e.id)}>
              <td><input type="checkbox" aria-label={`Sélectionner ${e.first} ${e.last}`} checked={selected.has(e.id)} onChange={(x) => flip([e.id], x.target.checked)} /></td>
              <td><Link className="who" href={`/collaborateurs/${e.id}`}>{e.last} {e.first}</Link> <span className="muted small">{e.degrees}</span>{e.issues.length > 0 && <span className="small" style={{ color: "var(--red)", display: "block" }}>{e.issues.join(" · ")}</span>}</td>
              {REGISTRIES.map((r) => { const on = e.registries.includes(r); return <td key={r} className="regcol"><Mark r={r} on={on} who={`${e.first} ${e.last}`} onClick={onRegistry && (() => onRegistry([e], r, !on))} /></td>; })}
              <td><span className="row" style={{ gap: 8 }}><Kinds on={e.kinds} />{e.center || <span className="muted">Non renseigné</span>}</span></td>
              <td>{e.countries.join(", ")}</td>
              <td>{e.coi === "some" ? <span title={e.companies.join(", ")}>{e.companies.length} {e.companies.length > 1 ? "entreprises" : "entreprise"}</span> : <span className="muted">{e.coi === "none" ? "Aucun" : "Non renseigné"}</span>}</td>
              <td style={{ whiteSpace: "nowrap" }}><span className={`tag ${{ fresh: "ok", aging: "", stale: "warn", never: "" }[e.fresh]}`}>{fmt(e.verified_at)}</span></td>
            </tr>))}</tbody></table></div>
          : <div className="card empty">Aucun collaborateur ne correspond à ces filtres.</div>}
      </div>
      {dock}
    </div>
  );
}

export function Browse({ entries: saved, studies, preset }: { entries: Entry[]; studies: Record<string, string>; preset: Preset }) {
  const router = useRouter(), [, start] = useTransition();
  const [sel, setSel] = useState(new Set<string>()), [scope, setScope] = useState(preset.registry ?? "");
  // Le clic se voit tout de suite ; l'enregistrement suit.
  const [now, setNow] = useState<Record<string, string[]>>({}), [done, setDone] = useState<{ text: string; undo?: () => void } | null>(null);
  const entries = useMemo(() => saved.map((e) => (now[e.id] ? { ...e, registries: now[e.id] } : e)), [saved, now]);
  const chosen = entries.filter((e) => sel.has(e.id)), mails = chosen.flatMap((e) => e.emails);
  const change = (list: Entry[], r: Registry, on: boolean, undoing = false) => {
    const moved = list.filter((e) => e.registries.includes(r) !== on);
    if (!moved.length) return;
    const next = moved.map((e) => ({ ...e, registries: REGISTRIES.filter((x) => (x === r ? on : e.registries.includes(x))) }));
    setNow((n) => ({ ...n, ...Object.fromEntries(next.map((e) => [e.id, e.registries])) }));
    const who = moved.length === 1 ? `${moved[0].first} ${moved[0].last}` : `${moved.length} collaborateurs`;
    setDone(undoing ? null : { text: `${who} : ${on ? "ajout à" : "retrait de"} ${r}`, undo: () => change(next, r, !on, true) });
    start(async () => {
      try { await setRegistry(moved.map((e) => e.id), r, on); }
      catch { setNow((n) => { const m = { ...n }; moved.forEach((e) => delete m[e.id]); return m; }); setDone({ text: "Le projet de recherche n’a pas été enregistré. Réessayez." }); }
    });
  };
  return <>
    <Directory entries={entries} studies={studies} preset={preset} selected={sel} onSelect={setSel} onRegistry={change} onScope={setScope} dock={sel.size > 0 && (
    <div className="dock" role="region" aria-label="Sélection"><strong className="num">{sel.size} sélectionné{sel.size > 1 ? "s" : ""}</strong>
      <details className="menu" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}><summary className="btn s">Projet de recherche</summary><div>{REGISTRIES.map((r) => { const n = chosen.filter((e) => e.registries.includes(r)).length; return (
        <div key={r} className="row between"><span><span className="tag reg" data-r={r}>{r}</span><span className="muted small num">{n} sur {sel.size}</span></span>
          <span className="row" style={{ gap: 6 }}><button className="btn s" disabled={n === sel.size} onClick={() => change(chosen, r, true)}>Ajouter</button><button className="btn ghost s" disabled={!n} onClick={() => change(chosen, r, false)}>Retirer</button></span></div>); })}</div></details>
      <button className="btn main s" onClick={() => { sessionStorage.setItem("am_pick", JSON.stringify({ ids: [...sel], registry: scope })); router.push("/etudes/nouvelle"); }}>Créer une étude</button>
      <Copy text={mails.join("; ")} label="Copier les emails" />
      <form action="/api/export" method="post"><input type="hidden" name="ids" value={[...sel].join(",")} /><button className="btn s">Excel</button></form>
      <button className="btn s" aria-label="Effacer la sélection" onClick={() => setSel(new Set())}><Icon n="x" /></button></div>)} />
    {done && <div className="toast" role="status" data-up={sel.size > 0 || undefined}><span>{done.text}</span>{done.undo && <button className="btn s" onClick={done.undo}>Annuler</button>}<button className="icon" aria-label="Fermer" onClick={() => setDone(null)}><Icon n="x" /></button></div>}
  </>;
}
