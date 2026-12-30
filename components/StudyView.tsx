"use client";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import type { Profile, ResponseStatus, Study } from "@/lib/types.ts";
import { buildByline, buildConflicts } from "@/lib/byline.ts";
import { byLastName, fullName, withDegrees } from "@/lib/names.ts";
import { registriesIn } from "@/lib/registries.ts";
import { LANGS, langOf, type Lang } from "@/lib/langs.ts";
import { fillMail } from "@/lib/mail.ts";
import { deleteStudy, markSent, renewToken, reorderAuthors, setResponse, updateStudy } from "@/app/actions.ts";
import { Copy, fmt, Icon } from "./ui.tsx";
import { PersonalLink } from "./PersonalLink.tsx";
import { Progress, tally } from "./Status.tsx";

export type StudyRow = { id: string; profile: Profile; status: ResponseStatus; responded_at: string | null; certified: boolean; changedSince: boolean; emails: string[] };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const TABS = [["authors", "Auteurs"], ["mail", "Envoi"], ["docs", "Documents"], ["info", "Informations"]] as const;

export function StudyView({ study, rows, link, isLocal, fill, registry }: { study: Study; rows: StudyRow[]; link: string; isLocal: boolean; fill: Parameters<typeof fillMail>[1]; registry: number }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("authors");
  const n = tally(rows), main = rows.filter((r) => r.status !== "requested" && r.status !== "declined");
  return <>
    <div className="head" style={{ alignItems: "flex-start" }}><div className="grow stack s"><h1 style={{ maxWidth: "28em", fontSize: 30 }}>{study.title}</h1>
      <div className="row wrap" style={{ maxWidth: 620 }}><span className="grow" style={{ minWidth: 200 }}><Progress n={n} /></span><span className="muted small num">{n.confirmed} {n.confirmed > 1 ? "confirmés" : "confirmé"}, {n.pending} en attente{n.declined ? `, ${n.declined} refus` : ""}</span></div></div>
      <a className="btn main" href={`/api/etudes/${study.id}/tout`}><Icon n="dl" />Tout télécharger</a></div>
    <div className="tabs" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}{k === "authors" && <span className="muted num"> {main.length}</span>}</button>)}</div>
    {tab === "authors" && <Authors study={study} rows={rows} />}
    {tab === "mail" && <Mail study={study} rows={main} link={link} isLocal={isLocal} fill={fill} />}
    {tab === "docs" && <Docs study={study} rows={main} registry={registry} />}
    {tab === "info" && <Info study={study} />}
  </>;
}

function Authors({ study, rows }: { study: Study; rows: StudyRow[] }) {
  const main = rows.filter((r) => r.status !== "requested" && r.status !== "declined"), asked = rows.filter((r) => r.status === "requested"), left = rows.filter((r) => r.status === "declined");
  const [order, setOrder] = useState<string[] | null>(null);
  const [drag, setDrag] = useState<string | null>(null), [over, setOver] = useState<string | null>(null), [busy, start] = useTransition();
  const by = new Map(main.map((r) => [r.id, r]));
  const list = [...(order ?? []).filter((id) => by.has(id)), ...main.map((r) => r.id).filter((id) => !order?.includes(id))].map((id) => by.get(id)!);
  const commit = (ids: string[]) => { setOrder(ids); start(() => reorderAuthors(study.id, [...ids, ...asked.map((r) => r.id), ...left.map((r) => r.id)])); };
  const move = (id: string, to: number) => { const ids = list.map((r) => r.id).filter((x) => x !== id); ids.splice(Math.max(0, Math.min(ids.length, to)), 0, id); commit(ids); };
  const answer = (id: string, s: ResponseStatus) => start(() => setResponse(study.id, id, s));
  const choose = (r: StudyRow, s: ResponseStatus) => { if (s !== "declined" || confirm(`Refuser ${fullName(r.profile)} ? Cette personne n’apparaîtra plus dans l’étude et ne pourra plus y répondre. Pour la remettre : « Ajouter ou retirer ».`)) answer(r.id, s); };
  return <div className="stack">
    {asked.length > 0 && <section className="card"><h2>Demandes à rejoindre l’étude</h2><ul className="feed">{asked.map((r) => <li key={r.id}><Link href={`/collaborateurs/${r.id}`}>{withDegrees(r.profile)}</Link><span className="row" style={{ gap: 6 }}><button className="btn main s" disabled={busy} onClick={() => answer(r.id, "confirmed")}>Accepter</button><button className="btn s" disabled={busy} onClick={() => answer(r.id, "declined")}>Refuser</button></span><p>{r.profile.affiliations[0]}</p></li>)}</ul></section>}
    <div className="row wrap between"><p className="muted small">Glissez une ligne ou changez son numéro pour régler l’ordre des auteurs.</p><span className="row" style={{ gap: 8 }}>
      <button className="btn s" onClick={() => { if (confirm("Remplacer l’ordre actuel par l’ordre alphabétique ?")) commit([...list].sort((a, b) => byLastName(a.profile, b.profile)).map((r) => r.id)); }}>Trier A–Z</button>
      <Link className="btn s" href={`/etudes/${study.id}/auteurs`}><Icon n="plus" />Ajouter ou retirer</Link></span></div>
    <ol className="authors tablewrap" aria-busy={busy}>{list.map((r, i) => (
      <li key={r.id} draggable className={drag === r.id ? "drag" : over === r.id ? (list.findIndex((x) => x.id === drag) < i ? "over below" : "over") : ""} onDragStart={(e) => { setDrag(r.id); e.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => { setDrag(null); setOver(null); }}
        onDragOver={(e) => { e.preventDefault(); if (over !== r.id) setOver(r.id); }} onDrop={(e) => { e.preventDefault(); if (drag && drag !== r.id) move(drag, i); }}>
        <span className="grip" aria-hidden="true"><Icon n="grip" /></span>
        <input key={i} className="pos num" inputMode="numeric" aria-label={`Position de ${fullName(r.profile)}`} defaultValue={i + 1} onFocus={(e) => e.target.select()} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} onBlur={(e) => { const v = parseInt(e.target.value); if (v && v !== i + 1) move(r.id, v - 1); else e.target.value = String(i + 1); }} />
        <span style={{ minWidth: 0 }}><Link className="who" style={{ fontWeight: 600, textDecoration: "none" }} href={`/collaborateurs/${r.id}`}>{withDegrees(r.profile)}</Link><span className="muted small" style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.profile.affiliations.join("; ") || "Affiliation manquante"}</span></span>
        <span className="opt row" style={{ gap: 6 }}>{!r.emails.length && <span className="tag no">Sans email</span>}{r.profile.coi === "unknown" && <span className="tag warn">Liens non renseignés</span>}{r.changedSince && <span className="tag warn" title="La fiche a changé après la confirmation. L’ICMJE garde la version certifiée.">Fiche modifiée depuis</span>}{r.responded_at && <span className="muted small">{fmt(r.responded_at)}</span>}</span>
        <select className="status" data-s={r.status} aria-label={`Réponse de ${fullName(r.profile)}`} value={r.status} onChange={(e) => choose(r, e.target.value as ResponseStatus)}><option value="pending">En attente</option><option value="confirmed">Confirmé</option><option value="declined">Refusé</option></select>
        <a className="icon opt" href={`/api/etudes/${study.id}/icmje?auteur=${r.id}`} title={r.certified ? "ICMJE certifié par l’auteur" : "ICMJE non signé"} aria-label={`ICMJE de ${fullName(r.profile)}`}><Icon n="dl" /></a>
      </li>))}</ol>
    {!list.length && <div className="card empty">Aucun auteur.</div>}
    {left.length > 0 && <section className="card"><h2>Ne souhaitent pas être co-auteurs</h2><ul className="feed">{left.map((r) => <li key={r.id}><Link href={`/collaborateurs/${r.id}`}>{withDegrees(r.profile)}</Link><span className="row" style={{ gap: 6 }}><button className="btn s" disabled={busy} onClick={() => answer(r.id, "pending")}>Remettre dans la liste</button><button className="btn ghost s" disabled={busy} onClick={() => answer(r.id, "declined")}>Retirer de l’étude</button></span><p>Réponse donnée par l’auteur{r.responded_at ? ` le ${fmt(r.responded_at)}` : ""}</p></li>)}</ul></section>}
  </div>;
}

function Mail({ study, rows, link, isLocal, fill }: { study: Study; rows: StudyRow[]; link: string; isLocal: boolean; fill: Parameters<typeof fillMail>[1] }) {
  const [who, setWho] = useState<"all" | "pending">(study.sent_at ? "pending" : "all");
  const [subject, setSubject] = useState(study.mail_subject), [body, setBody] = useState(study.mail_body), [edit, setEdit] = useState(false), [busy, start] = useTransition();
  const all = rows.filter((r) => r.status === "pending" || (who === "all" && r.status === "confirmed")), count = (l: Lang) => all.filter((r) => langOf(r.profile.country) === l).length;
  const langs = (Object.keys(LANGS) as Lang[]).filter(count).sort((a, b) => count(b) - count(a));
  // « one » : un seul message en anglais pour tous. Sinon, une langue à la fois.
  const [pick, setPick] = useState<Lang | "one" | null>(null), lang: Lang | "one" = pick && (pick === "one" || langs.includes(pick)) ? pick : langs[0] ?? "one", used: Lang = lang === "one" ? "en" : lang, own = used === "en";
  const show = own ? { subject, body } : LANGS[used].study, text = { subject: fillMail(show.subject, fill, used), body: fillMail(show.body, fill, used) };
  const list = lang === "one" ? all : all.filter((r) => langOf(r.profile.country) === lang), mails = [...new Set(list.flatMap((r) => r.emails))], without = list.filter((r) => !r.emails.length);
  return <div className="dash">
    <div className="c5 stack" style={{ alignContent: "start" }}>
      <section className="card stack"><h2 style={{ margin: 0 }}>Destinataires</h2>
        <div className="seg" style={{ justifySelf: "start" }}><button aria-pressed={who === "all"} onClick={() => setWho("all")}>Tous</button><button aria-pressed={who === "pending"} onClick={() => setWho("pending")}>Sans réponse</button></div>
        {langs.length > 1 && <div className="field"><span>Langue</span><div className="chips">{langs.map((l) => <button key={l} type="button" className="chip" aria-pressed={lang === l} onClick={() => { setPick(l); setEdit(false); }}>{LANGS[l].name} <span className="num">{count(l)}</span></button>)}<button type="button" className="chip" aria-pressed={lang === "one"} onClick={() => { setPick("one"); setEdit(false); }}>Tous en anglais <span className="num">{all.length}</span></button></div>
          {lang !== "one" && <span className="muted small">Selon le pays de chacun. {langs.length} envois à faire, un par langue.</span>}</div>}
        <textarea className="input small" rows={6} readOnly aria-label="Adresses" value={mails.join("; ")} />
        <div className="row between"><span className="muted small num">{mails.length} adresses</span><Copy text={mails.join("; ")} label="Copier" /></div>
        {without.length > 0 && <p className="note">Sans email valide : {without.map((r) => fullName(r.profile)).join(", ")}</p>}</section>
      <section className="card stack"><div className="stack s"><h2 style={{ margin: 0 }}>Lien des auteurs</h2><p className="muted small">Le même pour tous. Chacun y choisit son nom et reçoit par email un accès à sa seule fiche.</p></div>
        <div className="row"><input className="input grow small" readOnly value={link} aria-label="Lien" onFocus={(e) => e.target.select()} /><Copy text={link} label="Copier" /></div>
        {isLocal && <p className="note">Ce lien ne fonctionne que sur cet ordinateur. Mettez le site en ligne avant de l’envoyer.</p>}
        <div className="row wrap"><a className="btn s" href={link} target="_blank" rel="noreferrer">Voir la page auteur</a><button className="btn ghost s" disabled={busy} onClick={() => { if (confirm("Changer le lien ? L’ancien cessera de fonctionner.")) start(() => renewToken(study.id)); }}>Changer le lien</button></div>
        <p className="muted small">Sur la page auteur, choisir un nom envoie vraiment un email à cette personne.</p></section>
      <section className="card stack"><div className="stack s"><h2 style={{ margin: 0 }}>Un auteur ne reçoit rien ?</h2><p className="muted small">Corrigez son email dans sa fiche, ou envoyez-lui vous-même son lien personnel.</p></div>
        <PersonalLink studyId={study.id} people={rows.map((r) => ({ id: r.id, name: `${fullName(r.profile)}${r.emails.length ? "" : " (sans email)"}` }))} /></section>
    </div>
    <section className="card c7 stack"><div className="row between"><h2 style={{ margin: 0, fontSize: 16 }}>Message</h2>
      {edit ? <button className="btn main s" disabled={busy} onClick={() => start(async () => { await updateStudy(study.id, { mail_subject: subject, mail_body: body }); setEdit(false); })}>Enregistrer</button> : <span className="row" style={{ gap: 8 }}>{own && <button className="btn ghost s" onClick={() => setEdit(true)}>Modifier</button>}<Copy key={`o${lang}`} text={text.subject} label="Copier l’objet" /><Copy key={`m${lang}`} text={text.body} label="Copier le message" /></span>}</div>
      {edit ? <><input className="input" aria-label="Objet" value={subject} onChange={(e) => setSubject(e.target.value)} /><textarea className="input" rows={18} aria-label="Message" value={body} onChange={(e) => setBody(e.target.value)} /><p className="muted small">Remplacés automatiquement : {"{titre}"}, {"{collectif}"}, {"{lien}"}</p></>
        : <><strong lang={used}>{text.subject}</strong><p lang={used} style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{text.body}</p>{!own && <p className="muted small">Traduction du message habituel. Un changement fait au message anglais n’y est pas repris.</p>}</>}
      <div className="row wrap" style={{ borderTop: "1px solid var(--line)", paddingTop: 16 }}><button className="btn" disabled={busy} onClick={() => start(() => markSent(study.id))}><Icon n="check" />Je viens de l’envoyer</button>{study.sent_at && <span className="muted">Dernier envoi : {fmt(study.sent_at)}</span>}</div></section>
  </div>;
}

function Docs({ study, rows, registry }: { study: Study; rows: StudyRow[]; registry: number }) {
  const [only, setOnly] = useState(false), [scope, setScope] = useState<"base" | "etude">("base"), [view, setView] = useState<"title" | "coi">("title");
  const list = rows.filter((r) => r.status === "confirmed" || (!only && r.status === "pending")), people = list.map((r) => r.profile);
  const b = useMemo(() => buildByline(people, study.collective), [people, study.collective]), c = useMemo(() => buildConflicts(people), [people]);
  const params = `?${new URLSearchParams({ ...(only ? { reponses: "confirmes" } : {}), ...(scope === "etude" ? { annexe: "etude" } : {}) })}`;
  const url = (d: string) => `/api/etudes/${study.id}/${d}${params}`;
  const signed = list.filter((r) => r.certified).length;
  const text = view === "title" ? `${study.title}\n\n${b.authors.map((a) => a.name + a.nums.join(",")).join("; ")}${b.suffix}\n\n${b.affiliations.map((a, i) => `${i + 1} ${a}`).join("\n")}` : [...c.statements, c.closing].filter(Boolean).join("\n");
  const html = view === "title" ? `<p><b>${esc(study.title)}</b></p><p>${b.authors.map((a) => `${esc(a.name)}<sup>${a.nums.join(",")}</sup>`).join("; ")}${esc(b.suffix)}</p>${b.affiliations.map((a, i) => `<p><sup>${i + 1}</sup> ${esc(a)}</p>`).join("")}` : [...c.statements, c.closing].filter(Boolean).map((s) => `<p>${esc(s)}</p>`).join("");
  const items: [string, string, string][] = [["titre", "Page de titre", "Word"], ["conflits", "Conflits d’intérêts", "Word"], ["annexe", "Annexe des investigateurs", "Word"], ["icmje", "Formulaires ICMJE", `${signed} signés sur ${list.length}`], ["excel", "Tableau des auteurs", "Excel"]];
  return <div className="docs">
    <div className="stack">
      <div className="card stack"><div className="field"><span>Auteurs inclus</span><div className="seg" style={{ justifySelf: "start" }}><button aria-pressed={!only} onClick={() => setOnly(false)}>Tous sauf refus</button><button aria-pressed={only} onClick={() => setOnly(true)}>Confirmés</button></div></div>
        <div className="field"><span>Annexe</span><div className="seg" style={{ justifySelf: "start" }}><button aria-pressed={scope === "base"} onClick={() => setScope("base")}>{registriesIn(study.collective).join(" et ") || "Toute la base"} ({registry})</button><button aria-pressed={scope === "etude"} onClick={() => setScope("etude")}>Cette étude</button></div></div></div>
      <div className="card doclist">{items.map(([d, l, k]) => <a key={d} href={url(d)} style={{ textDecoration: "none" }}><span className="grow"><strong>{l}</strong><span className="muted small" style={{ display: "block" }}>{k}</span></span><Icon n="dl" /></a>)}</div>
      <a className="btn main" href={url("tout")}><Icon n="dl" />Tout télécharger (zip)</a>
      {c.unknown.length > 0 && <p className="note">Liens d’intérêt non reçus : {c.unknown.join(", ")}</p>}
    </div>
    <div className="stack"><div className="row wrap between"><div className="seg"><button aria-pressed={view === "title"} onClick={() => setView("title")}>Page de titre</button><button aria-pressed={view === "coi"} onClick={() => setView("coi")}>Conflits d’intérêts</button></div><Copy text={text} html={html} label="Copier pour Word" /></div>
      <article className="paper" lang="en">{view === "title" ? <><h2>{study.title}</h2><p className="by">{b.authors.map((a, i) => <span key={i}>{i ? "; " : ""}{a.name}<sup>{a.nums.join(",")}</sup></span>)}{b.suffix}</p>{b.affiliations.map((a, i) => <p key={i}><sup>{i + 1}</sup> {a}</p>)}</>
        : <>{c.statements.map((s, i) => <p key={i}>{s}</p>)}{c.closing && <p>{c.closing}</p>}{c.unknown.length > 0 && <p><mark>[TO BE COMPLETED - disclosure not received from: {c.unknown.join(", ")}]</mark></p>}</>}</article></div>
  </div>;
}

function Info({ study }: { study: Study }) {
  const [busy, start] = useTransition(), [saved, setSaved] = useState(false);
  return <div className="card stack l" style={{ maxWidth: 760 }}><form className="stack" onSubmit={(e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; start(async () => { await updateStudy(study.id, f); setSaved(true); setTimeout(() => setSaved(false), 1800); }); }}>
    <label className="field"><span>Titre du manuscrit</span><textarea className="input" name="title" rows={2} required defaultValue={study.title} /></label>
    <div className="grid2"><label className="field"><span>Projet de recherche ou groupe</span><input className="input" name="collective" defaultValue={study.collective} /><span className="muted small">Si vous mettez TRIGISTRY ou MITRACURE, les auteurs de l’étude rejoignent ce projet.</span></label><label className="field"><span>Numéro de manuscrit</span><input className="input" name="manuscript_number" defaultValue={study.manuscript_number} /></label><label className="field"><span>Revue</span><input className="input" name="journal" defaultValue={study.journal} /></label></div>
    <div><button className="btn main" disabled={busy}>{saved ? "Enregistré" : "Enregistrer"}</button></div></form>
    <div className="row wrap" style={{ borderTop: "1px solid var(--line)", paddingTop: 18 }}><button className="btn" disabled={busy} onClick={() => start(() => updateStudy(study.id, { state: study.state === "active" ? "done" : "active" }))}>{study.state === "active" ? "Marquer comme terminée" : "Rouvrir l’étude"}</button><span className="muted small grow">{study.state === "active" ? "Le lien des auteurs sera désactivé." : ""}</span>
      <button className="btn ghost danger" disabled={busy} onClick={() => { if (confirm("Supprimer définitivement cette étude et les réponses reçues ? Les fiches des collaborateurs sont conservées.")) start(() => deleteStudy(study.id)); }}>Supprimer</button></div></div>;
}
