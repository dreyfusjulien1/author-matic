"use client";
import { useDeferredValue, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Coi } from "@/lib/types.ts";
import { FRESH_LABEL, fold, type Freshness, type Kind } from "@/lib/names.ts";
import { Copy, fmt, Icon, Kinds } from "./ui.tsx";

export type Entry = {
  id: string; first: string; last: string; degrees: string; title: string; emails: string[]; countries: string[]; center: string;
  kinds: Kind[]; coi: Coi; companies: string[]; fresh: Freshness; verified_at: string | null; studies: string[]; issues: string[]; affiliations: string;
};
type FacetId = "country" | "kind" | "center" | "fresh" | "coi" | "company" | "study" | "title" | "issue";
export type Preset = Partial<Record<FacetId, string>>;
type Picks = Partial<Record<FacetId, Record<string, "in" | "out">>>;

const COI: Record<Coi, string> = { none: "Aucun lien", some: "Liens déclarés", unknown: "Non renseigné" };
const KIND: Record<Kind, string> = { medical: "Médical", surgical: "Chirurgical", transcatheter: "Transcathéter" };
const FACETS: { id: FacetId; label: string; get: (e: Entry) => string[]; name?: (v: string) => string; open?: boolean; order?: string[] }[] = [
  { id: "country", label: "Pays", get: (e) => e.countries, open: true },
  { id: "kind", label: "Type de centre", get: (e) => e.kinds, name: (v) => KIND[v as Kind], open: true, order: ["medical", "surgical", "transcatheter"] },
  { id: "center", label: "Centre", get: (e) => (e.center ? [e.center] : []) },
  { id: "fresh", label: "Dernière actualisation", get: (e) => [e.fresh], name: (v) => FRESH_LABEL[v as Freshness], open: true, order: ["fresh", "aging", "stale", "never"] },
  { id: "coi", label: "Liens d’intérêt", get: (e) => [e.coi], name: (v) => COI[v as Coi], order: ["none", "some", "unknown"] },
  { id: "company", label: "Entreprise", get: (e) => e.companies },
  { id: "study", label: "Étude", get: (e) => e.studies },
  { id: "title", label: "Titre", get: (e) => [...(e.title ? [e.title] : []), ...e.degrees.split(",").map((d) => d.trim()).filter(Boolean)] },
  { id: "issue", label: "À corriger", get: (e) => e.issues },
];

export function useDirectory(entries: Entry[], preset: Preset) {
  const [query, setQuery] = useState("");
  const [picks, setPicks] = useState<Picks>(() => Object.fromEntries(Object.entries(preset).map(([k, v]) => [k, { [v!]: "in" }])));
  const text = useDeferredValue(query);
  const result = useMemo(() => {
    const words = fold(text).split(/\s+/).filter(Boolean);
    const base = entries.filter((e) => { const hay = fold([e.first, e.last, e.center, e.affiliations, ...e.emails, ...e.countries].join(" ")); return words.every((w) => hay.includes(w)); });
    const ok = (e: Entry, f: (typeof FACETS)[number]) => {
      const sel = Object.entries(picks[f.id] ?? {}); if (!sel.length) return true;
      const have = f.get(e), ins = sel.filter(([, s]) => s === "in");
      return (!ins.length || ins.some(([v]) => have.includes(v))) && !sel.some(([v, s]) => s === "out" && have.includes(v));
    };
    const counts = Object.fromEntries(FACETS.map((f) => {
      const n = new Map<string, number>();
      for (const e of entries) for (const v of f.get(e)) if (!n.has(v)) n.set(v, 0);
      for (const e of base) if (FACETS.every((g) => g === f || ok(e, g))) for (const v of new Set(f.get(e))) n.set(v, n.get(v)! + 1);
      return [f.id, n];
    })) as Record<FacetId, Map<string, number>>;
    return { rows: base.filter((e) => FACETS.every((f) => ok(e, f))), counts };
  }, [entries, text, picks]);
  const active = Object.values(picks).reduce((n, p) => n + Object.keys(p ?? {}).length, 0);
  return { query, setQuery, picks, setPicks, active, ...result };
}

function Facet({ f, counts, picks, set, names }: { f: (typeof FACETS)[number]; counts: Map<string, number>; picks: Record<string, "in" | "out">; set: (p: Record<string, "in" | "out">) => void; names: Record<string, string> }) {
  const [all, setAll] = useState(false), [find, setFind] = useState("");
  const label = (v: string) => f.name?.(v) ?? names[v] ?? v;
  const values = [...counts.keys()].sort((a, b) => f.order ? f.order.indexOf(a) - f.order.indexOf(b) : counts.get(b)! - counts.get(a)! || label(a).localeCompare(label(b), "fr"));
  const long = values.length > 8;
  const shown = find ? values.filter((v) => fold(label(v)).includes(fold(find))).slice(0, 30) : all ? values : values.filter((v, i) => i < 7 || picks[v]);
  const toggle = (v: string, s: "in" | "out") => { const next = { ...picks }; if (next[v] === s) delete next[v]; else next[v] = s; set(next); };
  if (!values.length) return null;
  return (
    <details open={f.open || Object.keys(picks).length > 0}>
      <summary>{f.label}<Icon n="down" /></summary>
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

export function Directory({ entries, studies, preset = {}, selected, onSelect, dock }: {
  entries: Entry[]; studies: Record<string, string>; preset?: Preset; selected: Set<string>; onSelect: (s: Set<string>) => void; dock: React.ReactNode;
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
        <div className="row"><div className="search grow"><Icon n="search" /><input className="input" type="search" placeholder="Nom, hôpital, ville, email" aria-label="Rechercher" value={d.query} onChange={(e) => d.setQuery(e.target.value)} /></div>
          <span className="muted num" role="status">{rows.length} sur {entries.length}</span></div>
        {rows.length ? <div className="tablewrap"><table>
          <thead><tr><th><input type="checkbox" aria-label="Tout sélectionner" checked={allOn} onChange={() => flip(rows.map((r) => r.id), !allOn)} /></th><Th k="last">Nom</Th><Th k="center">Centre</Th><Th k="country">Pays</Th><th>Liens d’intérêt</th><Th k="verified">Actualisée</Th></tr></thead>
          <tbody>{rows.map((e) => (
            <tr key={e.id} data-on={selected.has(e.id)}>
              <td><input type="checkbox" aria-label={`Sélectionner ${e.first} ${e.last}`} checked={selected.has(e.id)} onChange={(x) => flip([e.id], x.target.checked)} /></td>
              <td><Link className="who" href={`/collaborateurs/${e.id}`}>{e.last} {e.first}</Link> <span className="muted small">{e.degrees}</span>{e.issues.length > 0 && <span className="small" style={{ color: "var(--red)", display: "block" }}>{e.issues.join(" · ")}</span>}</td>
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

export function Browse({ entries, studies, preset }: { entries: Entry[]; studies: Record<string, string>; preset: Preset }) {
  const router = useRouter();
  const [sel, setSel] = useState(new Set<string>());
  const mails = entries.filter((e) => sel.has(e.id)).flatMap((e) => e.emails);
  return <Directory entries={entries} studies={studies} preset={preset} selected={sel} onSelect={setSel} dock={sel.size > 0 && (
    <div className="dock" role="region" aria-label="Sélection"><strong className="num">{sel.size} sélectionné{sel.size > 1 ? "s" : ""}</strong>
      <button className="btn main s" onClick={() => { sessionStorage.setItem("am_pick", JSON.stringify([...sel])); router.push("/etudes/nouvelle"); }}>Créer une étude</button>
      <Copy text={mails.join("; ")} label="Copier les emails" />
      <form action="/api/export" method="post"><input type="hidden" name="ids" value={[...sel].join(",")} /><button className="btn s">Excel</button></form>
      <button className="btn s" aria-label="Effacer la sélection" onClick={() => setSel(new Set())}><Icon n="x" /></button></div>)} />;
}
