"use client";
import { Fragment, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { importTable, previewTable, recheckPeople } from "@/app/actions.ts";
import { CATEGORIES } from "@/lib/coi.ts";
import { FIELDS, type Field, type Layout } from "@/lib/import/columns.ts";
import type { Row } from "@/lib/import/read.ts";
import type { Checked, Outcome } from "@/lib/import/run.ts";
import type { Sheet } from "@/lib/import/text.ts";
import { fullName, withDegrees } from "@/lib/names.ts";
import { REGISTRIES, registriesIn } from "@/lib/registries.ts";
import type { Profile } from "@/lib/types.ts";
import { Icon } from "./ui.tsx";

export type StudyOption = { id: string; title: string; collective: string; authors: Record<string, string> };
/** `pick` : fiche existante, « new » pour une nouvelle personne, vide tant qu'il faut trancher. */
type Line = Row & { match: Checked; pick: string; off: boolean };
type Kind = "none" | "new" | "old";
type Show = "all" | "known" | "new" | "check" | "off";
const pl = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
const first = (m: Checked) => (m.kind === "same" ? m.hits[0].id : m.kind === "maybe" ? "" : "new");
const WHERE: [Kind, string][] = [["none", "Collaborateurs"], ["new", "Nouvelle étude"], ["old", "Étude existante"]];

export function Import({ studies, start: from, onHelp }: { studies: StudyOption[]; start: { kind: Kind; study: string }; onHelp: () => void }) {
  const router = useRouter(), file = useRef<HTMLInputElement>(null);
  const [busy, go] = useTransition(), [error, setError] = useState(""), [over, setOver] = useState(false), [text, setText] = useState("");
  const [source, setSource] = useState(""), [sheets, setSheets] = useState<Sheet[]>([]), [at, setAt] = useState(0), [layout, setLayout] = useState<Layout | null>(null);
  const [lines, setLines] = useState<Line[]>([]), [skipped, setSkipped] = useState<{ line: number; text: string }[]>([]), [tooMany, setTooMany] = useState(false);
  const [kind, setKind] = useState<Kind>(from.kind), [study, setStudy] = useState(from.study), [title, setTitle] = useState(""), [group, setGroup] = useState(""), [chosen, setChosen] = useState(false);
  const [front, setFront] = useState(false), [complete, setComplete] = useState(false), [show, setShow] = useState<Show>("all"), [open, setOpen] = useState(-1), [done, setDone] = useState<Outcome | null>(null);

  const into = studies.find((s) => s.id === study), old = kind === "old" ? into : undefined;
  const project = kind === "old" ? registriesIn(into?.collective ?? "")[0] ?? "" : group;

  const read = (all: Sheet[], n: number, given: Layout | null) => go(async () => {
    const r = await previewTable(all[n].rows, given).catch(() => null);
    if (!r) return setError("La lecture n’a pas marché. Vérifiez votre connexion, puis réessayez.");
    setSheets(all); setAt(n); setLayout(r.layout); setSkipped(r.skipped); setTooMany(r.tooMany); setOpen(-1); setShow("all");
    setLines(r.people.map((p, i) => ({ ...p, match: r.matches[i], pick: first(r.matches[i]), off: r.matches[i].kind === "twice" })));
  });
  const load = (body: Blob | string, name: string) => { setError(""); setDone(null); go(async () => {
    const r = await fetch("/api/import", { method: "POST", body }).catch(() => null);
    if (!r?.ok) return setError(!r ? "Vérifiez votre connexion, puis réessayez." : r.status === 413 ? "Ce fichier est trop gros (4 Mo maximum)." : r.status < 500 ? await r.text() : "La lecture n’a pas marché. Réessayez.");
    const { sheets: all, best } = (await r.json()) as { sheets: Sheet[]; best: number };
    setSource(name);
    // Projet deviné dans le nom du fichier, de la feuille ou le titre du tableau ; il reste modifiable.
    if (!chosen) { const [r0] = registriesIn(`${name} ${all[best].name} ${all[best].rows.slice(0, 3).filter((r) => r.filter(Boolean).length < 3).flat().join(" ")}`); if (r0) setGroup(r0); }
    read(all, best, null);
  }); };
  const reset = () => { setSheets([]); setLines([]); setLayout(null); setText(""); setError(""); setDone(null); setSource(""); };
  const column = (i: number, f: Field) => { const fields = [...layout!.fields]; fields[i] = f; read(sheets, at, { ...layout!, fields }); };

  const patch = (i: number, p: Partial<Line>) => setLines((l) => l.map((x, j) => (j === i ? { ...x, ...p } : x)));
  /** Une correction peut changer la reconnaissance : tout est comparé à nouveau, sans toucher aux choix déjà faits ailleurs. */
  const correct = (i: number, profile: Profile) => go(async () => {
    const next = lines.map((l, j) => (j === i ? { ...l, profile, doubts: [] } : l)), found = await recheckPeople(next.map((l) => l.profile)).catch(() => null);
    if (!found) return setError("La correction n’a pas pu être vérifiée. Réessayez.");
    setLines(next.map((l, j) => { const m = found[j], same = m.kind === l.match.kind && m.hits[0]?.id === l.match.hits[0]?.id; return { ...l, match: m, pick: same && j !== i ? l.pick : first(m), off: same ? l.off : m.kind === "twice" }; }));
    setOpen(-1);
  });

  const on = lines.filter((l) => !l.off), stuck = on.filter((l) => !l.pick), doubtful = on.filter((l) => l.doubts.length && l.pick === "new");
  const known = on.filter((l) => l.pick && l.pick !== "new"), fresh = on.filter((l) => l.pick === "new"), gaps = known.filter((l) => l.match.fills[l.pick]?.length);
  const inside = (l: Line) => (l.pick !== "new" && old?.authors[l.pick]) || "";
  const isCheck = (l: Line) => !l.off && (!l.pick || (l.pick === "new" && l.doubts.length > 0));
  const tests: Record<Show, (l: Line) => boolean> = { all: () => true, known: (l) => known.includes(l), new: (l) => fresh.includes(l), check: isCheck, off: (l) => l.off };
  const companies = useMemo(() => [...new Set(lines.filter((l) => !l.off && l.pick === "new").flatMap((l) => l.companies))], [lines]);
  const missing = !lines.length ? "" : !on.length ? "Personne n’est choisi." : stuck.length ? `${pl(stuck.length, "personne")} à trancher avant d’importer` : kind === "new" && !title.trim() ? "Indiquez le titre de l’étude" : kind === "old" && !into ? "Choisissez l’étude" : "";

  const save = () => go(async () => {
    setError("");
    const r = await importTable({
      people: on.map((l) => ({ profile: l.profile, use: l.pick === "new" ? null : l.pick, force: l.pick === "new" && l.match.kind !== "new", note: l.doubts.length ? `À vérifier : ${l.doubts.join(" ; ")}` : "" })),
      registry: project || null, complete, study: kind === "none" ? { kind } : kind === "new" ? { kind, title, collective: group } : { kind, id: study, first: front },
    }).catch(() => ({ error: "L’import n’a pas marché. Vérifiez votre connexion avant de réessayer." }));
    if ("error" in r) return setError(r.error);
    setDone(r); window.scrollTo({ top: 0 }); router.refresh();
  });

  if (done) return <section className="card stack" style={{ maxWidth: 720 }} role="status">
    <h2 className="serif" style={{ margin: 0, fontSize: 24, fontWeight: 400 }}>Import terminé</h2>
    <ul className="tallies">
      <li><b className="num">{done.created}</b>{done.created > 1 ? "nouvelles fiches créées" : "nouvelle fiche créée"}</li>
      <li><b className="num">{done.known}</b>{done.known > 1 ? "déjà dans la base, pas ajoutées en double" : "déjà dans la base, pas ajoutée en double"}</li>
      {done.completed > 0 && <li><b className="num">{done.completed}</b>{done.completed > 1 ? "fiches complétées" : "fiche complétée"}</li>}
      {done.study && <li><b className="num">{done.joined}</b>{done.joined > 1 ? "auteurs ajoutés" : "auteur ajouté"} à l’étude{done.already ? `, ${done.already} y ${done.already > 1 ? "étaient" : "était"} déjà` : ""}</li>}
    </ul>
    {done.refused > 0 && <p className="note">{pl(done.refused, "personne a refusé", "personnes ont refusé")} cette étude auparavant : non remise{done.refused > 1 ? "s" : ""} d’office.</p>}
    <div className="row wrap">{done.study ? <Link className="btn main" href={`/etudes/${done.study}`}>Ouvrir l’étude</Link> : <Link className="btn main" href={project ? `/collaborateurs?registry=${project}` : "/collaborateurs"}>Voir les collaborateurs</Link>}
      <button className="btn" onClick={reset}>Importer un autre tableau</button></div>
  </section>;

  const projects = (none: string) => <div className="seg" role="group" aria-label="Projet de recherche">{[...REGISTRIES, ""].map((r) => <button key={r} type="button" aria-pressed={group === r} onClick={() => { setGroup(r); setChosen(true); }}>{r || none}</button>)}</div>;
  return <div className="stack" style={{ gap: 20 }}>
    <section className="card stack">
      <div className="row wrap" style={{ gap: 24, alignItems: "flex-end" }}>
        <div className="field"><span>Ajouter à</span><div className="seg" role="group" aria-label="Ajouter à">{WHERE.map(([k, l]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>)}</div></div>
        {kind === "new" && <label className="field grow" style={{ minWidth: 280 }}><span>Titre du manuscrit</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></label>}
        {kind === "old" && <label className="field grow" style={{ minWidth: 280 }}><span>Étude</span><select className="input" value={study} onChange={(e) => setStudy(e.target.value)}><option value="">Choisir…</option>{studies.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>}
        {kind !== "old" && <div className="field"><span>Projet de recherche</span>{projects("Aucun")}</div>}
      </div>
      {old && Object.keys(old.authors).length > 0 && <div className="row wrap"><span className="muted">{pl(Object.keys(old.authors).length, "auteur")} dans cette étude. Placer le tableau :</span>
        <div className="seg" role="group" aria-label="Place dans l’étude"><button type="button" aria-pressed={!front} onClick={() => setFront(false)}>À la suite</button><button type="button" aria-pressed={front} onClick={() => setFront(true)}>En tête, dans son ordre</button></div></div>}
    </section>
    {error && <p className="note err" role="alert">{error}</p>}

    {!sheets.length ? <section className="card stack">
      <div className="drop" data-over={over || undefined} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) load(f, f.name); }}>
        <strong>{busy ? "Lecture du tableau…" : "Déposez votre tableau ici"}</strong><p className="muted small">Excel ou CSV. L’ordre et le nom des colonnes n’ont pas d’importance. <button type="button" className="undo" onClick={onHelp}>Voir le tuto</button></p>
        <button className="btn main" disabled={busy} onClick={() => file.current?.click()}>Choisir un fichier</button>
        <input ref={file} type="file" accept=".xlsx,.xlsm,.csv,.tsv,.txt" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) load(f, f.name); }} /></div>
      <label className="field"><span>Ou collez un tableau ou une liste</span><textarea className="input" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={"Depuis Excel, Word ou un email, par exemple :\nJeanne Exemple, MD, PhD, Hôpital Central, Lyon, France, jeanne@example.org"} /></label>
      <div><button className="btn" disabled={busy || !text.trim()} onClick={() => load(text, "Texte collé")}>Lire ce texte</button></div>
    </section> : <>
      <section className="card stack">
        <div className="row between wrap"><div><strong>{source}</strong><p className="muted">{pl(lines.length, "personne lue", "personnes lues")}, dans l’ordre du tableau. Rien n’est encore enregistré.</p></div>
          <span className="row">{sheets.length > 1 && <select className="input" style={{ width: "auto" }} aria-label="Feuille" value={at} onChange={(e) => read(sheets, Number(e.target.value), null)}>{sheets.map((s, i) => <option key={i} value={i}>{s.name}</option>)}</select>}<button className="btn" onClick={reset}>Changer de tableau</button></span></div>
        {!lines.length && <p className="note">Aucune personne reconnue. Indiquez ci-dessous la colonne des noms, ou choisissez une autre feuille.</p>}
        {tooMany && <p className="note">Seules les 500 premières personnes sont prises. Importez le reste dans un second tableau.</p>}
        <details className="exact" open={!lines.length || undefined}><summary>Colonnes reconnues : {[...new Set(layout!.fields.filter(Boolean))].map((f) => FIELDS[f].toLowerCase()).join(", ") || "aucune"}</summary>
          <div className="columns">{layout!.fields.map((f, i) => { const sample = sheets[at].rows.slice(layout!.header + 1).map((r) => r[i]).find((c) => c?.trim()); return (sample || layout!.heads[i]) && <label key={i} className="field"><span title={layout!.heads[i]}>{layout!.heads[i] || `Colonne ${i + 1}, sans titre`}</span>
            <select className="input" value={f} disabled={busy} onChange={(e) => column(i, e.target.value as Field)}>{Object.entries(FIELDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><small title={sample}>{sample}</small></label>; })}</div></details>
        {skipped.length > 0 && <details className="exact"><summary>{pl(skipped.length, "ligne sans nom, laissée", "lignes sans nom, laissées")} de côté</summary><ul style={{ paddingTop: 8 }}>{skipped.map((s) => <li key={s.line}>Ligne {s.line} : {s.text}</li>)}</ul></details>}
        {companies.length > 0 && <details className="exact"><summary>{pl(companies.length, "entreprise nouvelle", "entreprises nouvelles")} sur le site, à relire</summary><p style={{ paddingTop: 8 }}>{companies.join(", ")}</p></details>}
      </section>
      {lines.length > 0 && <>
        <div className="scopes" role="group" aria-label="Afficher">{([["all", "Toutes", lines.length], ["known", "Déjà dans la base", known.length], ["new", "Nouvelles", fresh.length], ["check", "À vérifier", stuck.length + doubtful.length], ["off", "Laissées de côté", lines.length - on.length]] as [Show, string, number][]).filter(([k, , n]) => n || k === "all" || k === show).map(([k, l, n]) => <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)}><span>{l}</span><b className="num">{n}</b></button>)}</div>
        <div className="tablewrap" aria-busy={busy}><table className="import"><thead><tr><th>N°</th><th>Personne</th><th>Centre et affiliation</th><th>Liens d’intérêt</th><th>Reconnaissance</th><th><span className="sr">Actions</span></th></tr></thead>
          <tbody>{lines.map((l, i) => { const p = l.profile, hit = l.match.hits.find((h) => h.id === l.pick), status = inside(l); return tests[show](l) && <Fragment key={i}><tr data-off={l.off || undefined} data-check={isCheck(l) || undefined}>
            <td className="num muted">{i + 1}</td>
            <td><strong>{withDegrees(p)}</strong><span className="sub">{p.emails || "Sans email"}</span></td>
            <td>{[p.center, p.country].filter(Boolean).join(", ") || <span className="muted">Non précisé</span>}<span className="sub">{p.affiliations.join(" ; ")}</span></td>
            <td>{p.coi === "none" ? "Aucun" : p.coi === "some" ? <>{[...new Set(p.interests.map((x) => x.entity))].join(", ")}</> : <span className="muted">Non renseigné</span>}</td>
            <td>{l.off ? <span className="tag">{l.match.kind === "twice" ? `En double avec le n° ${l.match.of + 1}` : "Laissée de côté"}</span>
              : !l.pick ? <div className="stack s"><span className="tag warn">Est-ce la même personne ?</span>{l.match.hits.map((h) => <button key={h.id} className="same" onClick={() => patch(i, { pick: h.id })}><strong>Oui, {h.name}</strong><span>{[h.center, h.country, h.emails].filter(Boolean).join(", ")} ({h.why}{h.archived ? ", fiche archivée" : ""})</span></button>)}<button className="same" onClick={() => patch(i, { pick: "new" })}><strong>Non, nouvelle personne</strong></button></div>
              : hit ? <><span className="tag ok">Déjà dans la base</span><span className="sub">{fullName(p) !== hit.name ? `${hit.name}, ` : ""}{hit.why}{hit.archived ? ", fiche archivée remise en liste" : ""}</span>{status && <span className="sub">{status === "declined" ? "A refusé cette étude" : "Déjà dans cette étude"}</span>}{complete && l.match.fills[l.pick]?.length > 0 && <span className="sub">Complété : {l.match.fills[l.pick].join(", ")}</span>}</>
              : <><span className="tag info">Nouvelle fiche</span>{l.doubts.map((d) => <span key={d} className="sub warnink">{d[0].toUpperCase() + d.slice(1)}</span>)}</>}
              {!l.off && l.pick && l.match.hits.length > 0 && <button className="undo" onClick={() => patch(i, { pick: l.pick === "new" ? (l.match.kind === "same" ? l.match.hits[0].id : "") : l.match.kind === "same" ? "new" : "" })}>{l.pick === "new" ? "Revoir la ressemblance" : l.match.kind === "same" ? "Ce n’est pas la même personne" : "Changer"}</button>}</td>
            <td className="acts"><button className="btn ghost s" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>Corriger</button><button className="btn ghost s" onClick={() => patch(i, { off: !l.off, pick: l.off && l.match.kind === "twice" ? "new" : l.pick })}>{l.off ? "Reprendre" : "Écarter"}</button></td>
          </tr>{open === i && <tr className="edit"><td /><td colSpan={5}><Editor line={l} busy={busy} onSave={(x) => correct(i, x)} onClose={() => setOpen(-1)} /></td></tr>}</Fragment>; })}</tbody></table></div>
        <div className="dock wide" role="region" aria-label="Import"><strong className="num">{pl(on.length, "personne")}</strong>
          {gaps.length > 0 && <label className="small row" style={{ gap: 8, cursor: "pointer" }}><input type="checkbox" checked={complete} onChange={(e) => setComplete(e.target.checked)} />Compléter {pl(gaps.length, "fiche existante", "fiches existantes")}</label>}
          {missing && <span className="small">{missing}</span>}{stuck.length > 0 && show !== "check" && <button className="btn s" onClick={() => setShow("check")}>Les voir</button>}
          <button className="btn main s" disabled={busy || !!missing} onClick={save}>{busy ? "En cours…" : kind === "new" ? "Créer l’étude" : "Importer"}</button></div>
      </>}
    </>}
  </div>;
}

function Editor({ line, busy, onSave, onClose }: { line: Line; busy: boolean; onSave: (p: Profile) => void; onClose: () => void }) {
  const [p, setP] = useState(line.profile), [affs, setAffs] = useState(line.profile.affiliations.join("\n"));
  const text = (k: "first_name" | "last_name" | "degrees" | "emails" | "center" | "country", label: string) => <label className="field"><span>{label}</span><input className="input" value={p[k]} onChange={(e) => setP({ ...p, [k]: e.target.value })} /></label>;
  return <form className="stack" onSubmit={(e) => { e.preventDefault(); onSave({ ...p, last_name: p.last_name.trim(), affiliations: affs.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 10), coi: p.coi === "some" && !p.interests.length ? "unknown" : p.coi }); }}>
    <div className="grid2">{text("first_name", "Prénom")}{text("last_name", "Nom")}{text("degrees", "Diplômes")}{text("emails", "Email")}{text("center", "Centre")}{text("country", "Pays")}</div>
    <label className="field"><span>Affiliations, une par ligne</span><textarea className="input" rows={3} value={affs} onChange={(e) => setAffs(e.target.value)} /></label>
    {line.links && <div className="stack s"><strong className="small">Liens d’intérêt</strong><p className="muted small">Texte du tableau : {line.links}</p>
      {p.interests.length > 0 && <ul className="chips">{p.interests.map((x, i) => <li key={i} className="co"><span>{x.entity}<small>{CATEGORIES.find((c) => c.id === x.category)?.fr}{x.recipient === "institution" ? ", institution" : ""}</small></span><button type="button" aria-label={`Retirer ${x.entity}`} onClick={() => setP({ ...p, interests: p.interests.filter((_, j) => j !== i) })}><Icon n="x" /></button></li>)}</ul>}
      <p className="muted small">Pour en ajouter, ouvrez la fiche après l’import.</p></div>}
    <div className="row"><button className="btn main s" disabled={busy || !p.last_name.trim()}>Valider</button><button type="button" className="btn ghost s" onClick={onClose}>Annuler</button><button type="button" className="btn ghost s" onClick={() => setP({ ...p, first_name: p.last_name, last_name: p.first_name })}>Échanger prénom et nom</button></div>
  </form>;
}
