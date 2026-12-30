"use client";
import { useRef, useState } from "react";
import type { Center, OrcidHint, Profile } from "@/lib/types.ts";
import { CATEGORIES, NO_DRAFT, linksKey, settle, statementOf } from "@/lib/coi.ts";
import { groupOf, kindsOf, norm, type Kind } from "@/lib/names.ts";
import { cleanOrcid } from "@/lib/orcid.ts";
import { Disclosures } from "./Disclosures.tsx";
import { CenterInput, Degrees, Field, Help, Orcid } from "./fields.tsx";
import { Icon } from "./ui.tsx";

const T = {
  en: {
    you: "You", first: "First name", last: "Last name", title: "Title", degrees: "Degrees", emails: "Email", country: "Country", center: "Center", type: "Patient population at your center",
    kinds: { medical: "Medical", surgical: "Surgical", transcatheter: "Transcatheter" },
    aff: "Affiliations", addAff: "Add an affiliation", used: "Already used by colleagues from this center. Click to add:", remove: "Remove",
    coi: "Disclosures", ask: "In the past 36 months, have you had any of these with a company or organization related to your field?", exact: "Read the exact ICMJE wording",
    phrase: "How it will read in the manuscript",
    errOrcid: "This ORCID iD is not valid. Please check its 16 digits, or leave it empty.", errAsk: "Please answer the disclosure question.", errCompany: "You ticked a type of link: please add the company, or untick it.", errType: "You added a company: please tick at least one type of link, or remove it.",
    h: {
      first: "As it should be printed. Add a middle initial if you publish with one, e.g. Rebecca T.", last: "As it should be printed in the author list, accents included.",
      degrees: "Printed after your name in the author list. Choose “Other” if yours is not listed.", emails: "Where we write to you about manuscripts. Separate several addresses with a semicolon.",
      center: "Short name of your hospital. If it is already in the list, click it and the country is filled in for you.", country: "Country of your center.", orcid: "Your personal researcher identifier, asked by most journals. Leave it empty if you do not have one.",
      type: "The type of patients your center treats. Select all that apply.", title: "Not printed in the author list.",
      aff: "One box per affiliation, exactly as it should be printed: department, hospital, city, country. Put the main one first.",
      coi: "This fills in your ICMJE form. If you are unsure whether to mention a link, mention it.",
    },
  },
  fr: {
    you: "Identité", first: "Prénom", last: "Nom", title: "Titre", degrees: "Diplômes", emails: "Email", country: "Pays", center: "Centre", type: "Type de population par centre",
    kinds: { medical: "Médical", surgical: "Chirurgical", transcatheter: "Transcathéter" },
    aff: "Affiliations", addAff: "Ajouter une affiliation", used: "Déjà utilisées dans ce centre. Cliquez pour ajouter :", remove: "Retirer",
    coi: "Liens d’intérêt", ask: "Liens des 36 derniers mois avec une entreprise ou un organisme du domaine", exact: "Lire le texte exact de l’ICMJE",
    phrase: "Phrase qui paraîtra dans le manuscrit",
    errOrcid: "Cet ORCID n’est pas valide. Vérifiez ses 16 chiffres, ou laissez la case vide.", errAsk: "Indiquez si l’auteur a des liens d’intérêt.", errCompany: "Un type de lien est coché : ajoutez l’entreprise, ou décochez-le.", errType: "Une entreprise est ajoutée : cochez au moins un type de lien, ou retirez-la.",
    h: {
      first: "Tel qu’imprimé, avec l’initiale du deuxième prénom si l’auteur publie ainsi, ex. Rebecca T.", last: "Tel qu’imprimé dans la liste des auteurs, avec les accents.",
      degrees: "Imprimés après le nom. Choisissez « Autre » s’ils ne sont pas dans la liste.", emails: "Plusieurs adresses : séparez-les par un point-virgule.",
      center: "Nom court de l’hôpital. S’il existe déjà, cliquez dessus : le pays et le type de population se remplissent.", country: "Pays du centre.", orcid: "Identifiant personnel du chercheur, demandé par la plupart des revues. Laissez vide s’il n’en a pas.",
      type: "Plusieurs choix possibles.", title: "Non imprimé dans la liste des auteurs.",
      aff: "Une case par affiliation, telle qu’imprimée : service, hôpital, ville, pays. La principale en premier.",
      coi: "Sert à remplir l’ICMJE et le paragraphe de conflits d’intérêts.",
    },
  },
};
let seq = 0;

export function ProfileForm({ initial, lang, companies = [], centers = [], submit, onSubmit, children, after, busy, orcid }: {
  initial: Profile; lang: "en" | "fr"; companies?: string[]; centers?: Center[]; submit: string; busy?: boolean;
  onSubmit: (p: Profile) => void; children?: React.ReactNode; after?: React.ReactNode; orcid?: { auto: boolean; hints: OrcidHint[]; action?: React.ReactNode; search?: (p: Profile) => Promise<{ sure: string; hints: OrcidHint[] } | null> };
}) {
  const t = T[lang], en = lang === "en", alert = useRef<HTMLParagraphElement>(null);
  const [p, setP] = useState(initial);
  const [affs, setAffs] = useState(() => (initial.affiliations.length ? initial.affiliations : [""]).map((text) => ({ key: ++seq, text })));
  const [rows, setRows] = useState(initial.interests), [draft, setDraft] = useState(NO_DRAFT);
  const [own, setOwn] = useState(false), [error, setError] = useState("");
  const set = (k: keyof Profile) => (e: { target: { value: string } }) => setP({ ...p, [k]: e.target.value });
  const kinds = kindsOf(p.group_type);

  // Une saisie complète mais pas encore ajoutée compte comme ajoutée.
  const settled = settle(rows, draft, companies);
  const interests = settled.rows.map((x) => ({ ...x, entity: x.entity.trim(), comment: x.comment.trim() })), coi = interests.length ? "some" : p.coi === "none" ? "none" : "unknown";
  // La phrase d'origine n'est gardée que si les liens n'ont pas changé ; sinon elle est réécrite automatiquement.
  const stale = p.coi_statement === initial.coi_statement && (coi !== initial.coi || linksKey(interests) !== linksKey(initial.interests));
  const coi_statement = stale ? "" : p.coi_statement;
  const phrase = statementOf({ ...p, coi, interests, coi_statement });

  const center = centers.find((c) => norm(c.name) === norm(p.center));
  const known = (center?.affiliations ?? []).filter((x) => !affs.some((a) => norm(a.text) === norm(x)));
  const addAff = (text: string) => setAffs([...affs.filter((a) => a.text.trim()), { key: ++seq, text }]);
  const fail = (m: string) => { setError(m); requestAnimationFrame(() => alert.current?.scrollIntoView({ block: "center", behavior: "smooth" })); };

  function send(e: React.FormEvent) {
    e.preventDefault();
    if (settled.missing) return fail(settled.missing === "company" ? t.errCompany : t.errType);
    const id = cleanOrcid(p.orcid ?? "");
    if (id === null) return fail(t.errOrcid);
    if (en && coi === "unknown") return fail(t.errAsk);
    setError("");
    setRows(interests); setDraft(NO_DRAFT);
    onSubmit({ ...p, orcid: id, coi, coi_statement, affiliations: affs.map((a) => a.text.trim()).filter(Boolean), interests });
  }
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
          <Field label="ORCID" help={t.h.orcid}>{(id) => <Orcid id={id} lang={lang} value={p.orcid ?? ""} found={orcid?.auto ? initial.orcid : ""} hints={orcid?.hints ?? []} action={orcid?.action} search={orcid?.search && p.first_name.trim() && p.last_name.trim() ? () => orcid.search!({ ...p, affiliations: affs.map((a) => a.text.trim()).filter(Boolean) }) : undefined} onChange={(orcid) => setP((now) => ({ ...now, orcid }))} />}</Field>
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
        <Disclosures coi={p.coi} rows={rows} draft={draft} companies={companies} lang={lang} onChange={(s) => { setError(""); if (s.coi) setP({ ...p, coi: s.coi }); if (s.rows) setRows(s.rows); if (s.draft) setDraft(s.draft); }} />
        {phrase && <div className="phrase"><div className="row between"><strong className="small">{t.phrase}</strong>
            {!en && <button type="button" className="btn ghost s" onClick={() => { setOwn(!own); if (own) setP({ ...p, coi_statement: "" }); else setP({ ...p, coi_statement: phrase }); }}>{own ? "Revenir au texte automatique" : "Écrire moi-même"}</button>}</div>
            {own ? <textarea className="input" rows={4} aria-label={t.phrase} value={p.coi_statement} onChange={set("coi_statement")} /> : <p className="serif">{phrase}</p>}</div>}
        <details className="exact"><summary>{t.exact}</summary><ol start={2} lang="en">{CATEGORIES.map((c) => <li key={c.id} value={c.id}>{c.full}</li>)}</ol></details>
      </section>
      {children}
      {error && <p ref={alert} className="note err" role="alert">{error}</p>}
      <div className="row wrap"><button className={en ? "btn main big" : "btn main"} disabled={busy}>{submit}</button>{after}</div>
    </form>
  );
}
