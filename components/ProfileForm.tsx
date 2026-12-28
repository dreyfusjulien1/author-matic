"use client";
import { useId, useRef, useState } from "react";
import type { Center, Interest, Profile } from "@/lib/types.ts";
import { CATEGORIES, FAMILIES, linksKey, statementOf } from "@/lib/coi.ts";
import { groupOf, kindsOf, norm, type Kind } from "@/lib/names.ts";
import { CenterInput, Degrees, Field, Help } from "./fields.tsx";
import { Icon } from "./ui.tsx";

const T = {
  en: {
    you: "You", first: "First name", last: "Last name", title: "Title", degrees: "Degrees", emails: "Email", country: "Country", center: "Center", type: "Your center’s activity",
    kinds: { medical: "Medical", surgical: "Surgical", transcatheter: "Transcatheter" },
    aff: "Affiliations", addAff: "Add an affiliation", used: "Already used by colleagues from this center. Click to add:", remove: "Remove",
    coi: "Disclosures", ask: "In the past 36 months, have you had any of these with a company or organization related to your field?", exact: "Read the exact ICMJE wording",
    no: "No, none of these", yes: "Yes", org: "Company or organization", kind: "What did you have with this company?", paid: "Who received it?", me: "Me", inst: "My institution", na: "Not specified",
    comment: "Comment (optional)", addOrg: "Add a company", edit: "Edit", close: "Done", nothing: "No type selected", showAll: (n: number) => `Show all ${n} companies`,
    phrase: "How it will read in the manuscript",
    errAsk: "Please answer the disclosure question.", errLink: "For each company, enter its name and select at least one type.",
    h: {
      first: "As it should be printed. Add a middle initial if you publish with one, e.g. Rebecca T.", last: "As it should be printed in the author list, accents included.",
      degrees: "Printed after your name in the author list. Choose “Other” if yours is not listed.", emails: "Where we write to you about manuscripts. Separate several addresses with a semicolon.",
      center: "Short name of your hospital. If it is already in the list, click it and the country is filled in for you.", country: "Country of your center.",
      type: "What your center does for these patients. Select all that apply.", title: "Not printed in the author list.",
      aff: "One box per affiliation, exactly as it should be printed: department, hospital, city, country. Put the main one first.",
      coi: "This fills in your ICMJE form. If you are unsure whether to mention a link, mention it.",
      org: "One entry per company. The name as it should be printed.", paid: "Choose “My institution” if the money went to your hospital or university, not to you.",
    },
  },
  fr: {
    you: "Identité", first: "Prénom", last: "Nom", title: "Titre", degrees: "Diplômes", emails: "Email", country: "Pays", center: "Centre", type: "Type de centre",
    kinds: { medical: "Médical", surgical: "Chirurgical", transcatheter: "Transcathéter" },
    aff: "Affiliations", addAff: "Ajouter une affiliation", used: "Déjà utilisées dans ce centre. Cliquez pour ajouter :", remove: "Retirer",
    coi: "Liens d’intérêt", ask: "Liens des 36 derniers mois avec une entreprise ou un organisme du domaine", exact: "Lire le texte exact de l’ICMJE",
    no: "Aucun", yes: "Oui", org: "Entreprise ou organisme", kind: "Type de lien avec cette entreprise", paid: "Qui a reçu ?", me: "L’auteur", inst: "Son institution", na: "Non précisé",
    comment: "Commentaire (facultatif)", addOrg: "Ajouter une entreprise", edit: "Modifier", close: "Terminé", nothing: "Aucun type choisi", showAll: (n: number) => `Voir les ${n} entreprises`,
    phrase: "Phrase qui paraîtra dans le manuscrit",
    errAsk: "Indiquez si l’auteur a des liens d’intérêt.", errLink: "Pour chaque entreprise, indiquez le nom et au moins un type de lien.",
    h: {
      first: "Tel qu’imprimé, avec l’initiale du deuxième prénom si l’auteur publie ainsi, ex. Rebecca T.", last: "Tel qu’imprimé dans la liste des auteurs, avec les accents.",
      degrees: "Imprimés après le nom. Choisissez « Autre » s’ils ne sont pas dans la liste.", emails: "Plusieurs adresses : séparez-les par un point-virgule.",
      center: "Nom court de l’hôpital. S’il existe déjà, cliquez dessus : le pays et le type se remplissent.", country: "Pays du centre.",
      type: "Plusieurs choix possibles.", title: "Non imprimé dans la liste des auteurs.",
      aff: "Une case par affiliation, telle qu’imprimée : service, hôpital, ville, pays. La principale en premier.",
      coi: "Sert à remplir l’ICMJE et le paragraphe de conflits d’intérêts.",
      org: "Une entrée par entreprise, avec le nom tel qu’imprimé.", paid: "« Son institution » si l’argent a été versé à l’hôpital ou à l’université.",
    },
  },
};
const byId = new Map(CATEGORIES.map((c) => [c.id, c]));

type Link = { key: number; entity: string; cats: number[]; recipient: Interest["recipient"]; comment: string };
let seq = 0;
const blank = (): Link => ({ key: ++seq, entity: "", cats: [], recipient: "", comment: "" });
function group(rows: Interest[]): Link[] {
  const map = new Map<string, Link>();
  for (const i of rows) {
    const k = [i.entity, i.recipient, i.comment].join("|");
    if (!map.has(k)) map.set(k, { key: ++seq, entity: i.entity, cats: [], recipient: i.recipient, comment: i.comment });
    map.get(k)!.cats.push(i.category);
  }
  return [...map.values()];
}

export function ProfileForm({ initial, lang, companies = [], centers = [], submit, onSubmit, children, after, busy }: {
  initial: Profile; lang: "en" | "fr"; companies?: string[]; centers?: Center[]; submit: string; busy?: boolean;
  onSubmit: (p: Profile) => void; children?: React.ReactNode; after?: React.ReactNode;
}) {
  const t = T[lang], en = lang === "en", listId = useId(), alert = useRef<HTMLParagraphElement>(null);
  const [p, setP] = useState(initial);
  const [affs, setAffs] = useState(() => (initial.affiliations.length ? initial.affiliations : [""]).map((text) => ({ key: ++seq, text })));
  const [links, setLinks] = useState(() => group(initial.interests)), [open, setOpen] = useState<number[]>([]);
  const [own, setOwn] = useState(false), [all, setAll] = useState(links.length <= 8), [error, setError] = useState("");
  const set = (k: keyof Profile) => (e: { target: { value: string } }) => setP({ ...p, [k]: e.target.value });
  const kinds = kindsOf(p.group_type);
  const upd = (key: number, patch: Partial<Link>) => setLinks(links.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const label = (id: number) => (en ? byId.get(id)!.short : byId.get(id)!.fr);

  const used = links.filter((l) => l.entity.trim() || l.cats.length);
  const interests: Interest[] = p.coi === "some" ? used.flatMap((l) => l.cats.map((category) => ({ entity: l.entity.trim(), category, recipient: l.recipient, comment: l.comment.trim() }))) : [];
  // La phrase d'origine n'est gardée que si les liens n'ont pas changé ; sinon elle est réécrite automatiquement.
  const stale = p.coi_statement === initial.coi_statement && (p.coi !== initial.coi || linksKey(interests) !== linksKey(initial.interests));
  const coi_statement = stale ? "" : p.coi_statement;
  const phrase = statementOf({ ...p, interests: interests.filter((i) => i.entity), coi_statement });

  const center = centers.find((c) => norm(c.name) === norm(p.center));
  const known = (center?.affiliations ?? []).filter((x) => !affs.some((a) => norm(a.text) === norm(x)));
  const addAff = (text: string) => setAffs([...affs.filter((a) => a.text.trim()), { key: ++seq, text }]);
  const fail = (m: string) => { setError(m); requestAnimationFrame(() => alert.current?.scrollIntoView({ block: "center", behavior: "smooth" })); };

  function send(e: React.FormEvent) {
    e.preventDefault();
    if (en && p.coi === "unknown") return fail(t.errAsk);
    const bad = used.filter((l) => !l.entity.trim() || !l.cats.length);
    if (p.coi === "some" && (!used.length || bad.length)) { setOpen([...open, ...bad.map((l) => l.key)]); return fail(t.errLink); }
    setError("");
    onSubmit({ ...p, coi_statement, affiliations: affs.map((a) => a.text.trim()).filter(Boolean), interests });
  }
  const add = () => { const l = blank(); setLinks([...links, l]); setOpen([...open, l.key]); setAll(true); };

  return (
    <form onSubmit={send} className="stack l">
      <section className="group">
        <h2>{t.you}</h2>
        <div className="grid2">
          <Field label={t.first} help={t.h.first}>{(id) => <input id={id} className="input" required value={p.first_name} onChange={set("first_name")} autoComplete="given-name" />}</Field>
          <Field label={t.last} help={t.h.last}>{(id) => <input id={id} className="input" required value={p.last_name} onChange={set("last_name")} autoComplete="family-name" />}</Field>
          <Field label={t.degrees} help={t.h.degrees}>{(id) => <Degrees id={id} lang={lang} required={en} value={p.degrees} onChange={(degrees) => setP({ ...p, degrees })} />}</Field>
          <Field label={t.emails} help={t.h.emails}>{(id) => <input id={id} className="input" required={en} value={p.emails} onChange={set("emails")} autoComplete="email" inputMode="email" />}</Field>
          <Field label={t.center} help={t.h.center}>{(id) => <CenterInput id={id} lang={lang} centers={centers} value={p.center} onChange={(v) => setP({ ...p, center: v })}
            onPick={(c) => setP({ ...p, center: c.name, country: c.country || p.country, group_type: p.group_type ?? c.group_type })} />}</Field>
          <Field label={t.country} help={t.h.country}>{(id) => <input id={id} className="input" required={en} value={p.country} onChange={set("country")} autoComplete="country-name" />}</Field>
        </div>
        <div className="row wrap" style={{ gap: 24, alignItems: "flex-start" }}>
          <div className="field" role="group" aria-label={t.type}><div className="lab"><span>{t.type}</span><Help text={t.h.type} about={t.type} /></div><div className="chips">
            {(Object.keys(t.kinds) as Kind[]).map((k) => <button type="button" key={k} className="chip" aria-pressed={kinds.includes(k)}
              onClick={() => setP({ ...p, group_type: groupOf(kinds.includes(k) ? kinds.filter((x) => x !== k) : [...kinds, k]) })}>{t.kinds[k]}</button>)}
          </div></div>
          <div className="field" role="group" aria-label={t.title}><div className="lab"><span>{t.title}</span><Help text={t.h.title} about={t.title} /></div><div className="chips">
            {["Dr", "Pr"].map((x) => <button type="button" key={x} className="chip" aria-pressed={p.title === x} onClick={() => setP({ ...p, title: p.title === x ? "" : x })}>{en && x === "Pr" ? "Prof" : x}</button>)}
          </div></div>
        </div>
      </section>

      <section className="group">
        <div className="lab"><h2>{t.aff}</h2><Help text={t.h.aff} about={t.aff} /></div>
        <div className="stack s">
          {affs.map((a, i) => (
            <div className="affrow" key={a.key}><sup>{i + 1}</sup>
              <textarea className="input" rows={2} required={en && i === 0} aria-label={`${t.aff} ${i + 1}`} value={a.text} placeholder="Department of Cardiology, Hospital, City, Country"
                onChange={(e) => setAffs(affs.map((x) => (x.key === a.key ? { ...x, text: e.target.value.replace(/\n/g, " ") } : x)))} />
              {affs.length > 1 && <button type="button" className="icon" aria-label={`${t.remove} ${i + 1}`} onClick={() => setAffs(affs.filter((x) => x.key !== a.key))}><Icon n="x" /></button>}
            </div>))}
        </div>
        <div><button type="button" className="btn s" onClick={() => setAffs([...affs, { key: ++seq, text: "" }])}><Icon n="plus" />{t.addAff}</button></div>
        {known.length > 0 && <div className="stack s"><p className="muted small">{t.used}</p><ul className="sugg">{known.map((x) => <li key={x}><button type="button" onClick={() => addAff(x)}><Icon n="plus" /><span>{x}</span></button></li>)}</ul></div>}
      </section>

      <section className="group">
        <div className="lab"><h2>{t.coi}</h2><Help text={t.h.coi} about={t.coi} /></div>
        <p>{t.ask}</p>
        <div className="kindsof">{FAMILIES.map((f) => <div key={f.en}><h3>{en ? f.en : f.fr}</h3><ul>{f.ids.map((id) => <li key={id} data-full={byId.get(id)!.full}>{label(id)}</li>)}</ul></div>)}</div>
        <details className="exact"><summary>{t.exact}</summary><ol start={2} lang="en">{CATEGORIES.map((c) => <li key={c.id} value={c.id}>{c.full}</li>)}</ol></details>
        <div className="choice">
          <button type="button" aria-pressed={p.coi === "none"} onClick={() => { setError(""); setP({ ...p, coi: "none" }); }}>{t.no}</button>
          <button type="button" aria-pressed={p.coi === "some"} onClick={() => { setError(""); setP({ ...p, coi: "some" }); if (!links.length) add(); }}>{t.yes}</button>
        </div>
        {p.coi === "some" && <>
          <datalist id={listId}>{companies.map((c) => <option key={c} value={c} />)}</datalist>
          <div className="links">{links.filter((l, i) => all || i < 5 || open.includes(l.key)).map((l) => open.includes(l.key) ? (
            <div className="link" key={l.key}>
              <Field label={t.org} help={t.h.org}>{(id) => <input id={id} className="input" list={listId} autoFocus={!l.entity} value={l.entity} onChange={(e) => upd(l.key, { entity: e.target.value })} />}</Field>
              <div className="stack s" role="group" aria-label={t.kind}><strong className="small">{t.kind}</strong>
                {FAMILIES.map((f) => <div className="fam" key={f.en}><span>{en ? f.en : f.fr}</span><div className="chips">{f.ids.map((id) => <button type="button" key={id} className="chip" data-full={byId.get(id)!.full} aria-pressed={l.cats.includes(id)}
                  onClick={() => upd(l.key, { cats: l.cats.includes(id) ? l.cats.filter((x) => x !== id) : [...l.cats, id].sort((a, b) => a - b) })}>{label(id)}</button>)}</div></div>)}</div>
              <div className="grid2">
                <Field label={t.paid} help={t.h.paid}>{(id) => <select id={id} className="input" value={l.recipient} onChange={(e) => upd(l.key, { recipient: e.target.value as Link["recipient"] })}>
                  <option value="">{t.na}</option><option value="me">{t.me}</option><option value="institution">{t.inst}</option></select>}</Field>
                <label className="field"><span>{t.comment}</span><input className="input" value={l.comment} onChange={(e) => upd(l.key, { comment: e.target.value })} /></label>
              </div>
              <div className="row between"><button type="button" className="btn s" onClick={() => setOpen(open.filter((x) => x !== l.key))}><Icon n="check" />{t.close}</button>
                <button type="button" className="btn ghost s" onClick={() => setLinks(links.filter((x) => x.key !== l.key))}>{t.remove}</button></div>
            </div>) : (
            <div className="linkrow" key={l.key}><div><strong>{l.entity || "?"}</strong><span>{l.cats.map(label).join(", ") || t.nothing}{l.recipient && ` (${(l.recipient === "me" ? t.me : t.inst).toLowerCase()})`}{l.comment && `. ${l.comment}`}</span></div>
              <button type="button" className="btn s" aria-label={`${t.edit} ${l.entity}`} onClick={() => setOpen([...open, l.key])}>{t.edit}</button>
              <button type="button" className="icon" aria-label={`${t.remove} ${l.entity}`} onClick={() => setLinks(links.filter((x) => x.key !== l.key))}><Icon n="x" /></button></div>))}</div>
          <div className="row wrap">{!all && <button type="button" className="btn s" onClick={() => setAll(true)}>{t.showAll(links.length)}</button>}<button type="button" className="btn s" onClick={add}><Icon n="plus" />{t.addOrg}</button></div>
          {phrase && <div className="phrase"><div className="row between"><strong className="small">{t.phrase}</strong>
            {!en && <button type="button" className="btn ghost s" onClick={() => { setOwn(!own); if (own) setP({ ...p, coi_statement: "" }); else setP({ ...p, coi_statement: phrase }); }}>{own ? "Revenir au texte automatique" : "Écrire moi-même"}</button>}</div>
            {own ? <textarea className="input" rows={4} aria-label={t.phrase} value={p.coi_statement} onChange={set("coi_statement")} /> : <p className="serif">{phrase}</p>}</div>}
        </>}
      </section>
      {children}
      {error && <p ref={alert} className="note err" role="alert">{error}</p>}
      <div className="row wrap"><button className={en ? "btn main big" : "btn main"} disabled={busy}>{submit}</button>{after}</div>
    </form>
  );
}
