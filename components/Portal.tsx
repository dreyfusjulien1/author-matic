"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { declineStudy, leave, requestLink, searchAuthors, submitPortal, type Hit, type LinkAnswer } from "@/app/p/[token]/actions.ts";
import { CERTIFICATION } from "@/lib/coi.ts";
import { validEmails } from "@/lib/names.ts";
import type { Center, OrcidHint, Profile, ResponseStatus, Support } from "@/lib/types.ts";
import { Help } from "./fields.tsx";
import { ProfileForm } from "./ProfileForm.tsx";
import { Icon } from "./ui.tsx";

const EMPTY: Profile = { title: "", first_name: "", last_name: "", degrees: "", emails: "", country: "", center: "", group_type: null, affiliations: [], coi: "unknown", interests: [], coi_statement: "" };

type Props = { token: string; study: boolean; companies: string[]; centers: Center[]; author: { id: string; profile: Profile; orcid: { auto: boolean; hints: OrcidHint[] } } | null; answer: { status: ResponseStatus; support: Support[] } | null };

export function Portal({ isNew, expired, ready, ...props }: Props & { isNew: boolean; expired: boolean; ready: boolean }) {
  if (!props.author && !isNew) return <Finder token={props.token} study={props.study} expired={expired} ready={ready} />;
  return <Flow {...props} />;
}

function Finder({ token, study, expired, ready }: { token: string; study: boolean; expired: boolean; ready: boolean }) {
  const router = useRouter();
  const [text, setText] = useState(""), [hits, setHits] = useState<Hit[] | null>(null), last = useRef(0);
  useEffect(() => {
    const run = ++last.current;
    if (text.replace(/\s/g, "").length < 2) { setHits(null); return; }
    const t = setTimeout(async () => { const r = await searchAuthors(token, text); if (run === last.current) setHits(r); }, 180);
    return () => clearTimeout(t);
  }, [text, token]);
  const [answer, setAnswer] = useState<{ hit: Hit; r: LinkAnswer } | null>(null), [busy, start] = useTransition();
  const ask = (hit: Hit) => start(async () => setAnswer({ hit, r: await requestLink(token, hit.id) }));
  if (answer) return <Answer {...answer} busy={busy} again={() => ask(answer.hit)} back={() => { setAnswer(null); setText(""); }} />;
  if (!ready) return <p className="note">Personal links cannot be sent at the moment. Please try again later, or contact the study coordinator.</p>;
  return <section className="stack">
    {expired && <p className="note">Your personal link has expired. Choose your name to receive a new one.</p>}
    <label className="field"><span style={{ fontSize: 17 }}>What is your name?</span><span className="search"><Icon n="search" /><input className="input" style={{ minHeight: 54, fontSize: 18 }} autoFocus autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your last name" /></span></label>
    <div aria-live="polite" className="stack">{hits && hits.length > 0 && <ul className="hits">{hits.map((h) => <li key={h.id}><button disabled={busy} onClick={() => ask(h)}><span><strong>{h.name}</strong><span className="muted small" style={{ display: "block" }}>{h.place}</span></span><span aria-hidden="true">→</span></button></li>)}</ul>}
      {study && hits?.length === 0 && <p className="muted">This name is not in the author list of this manuscript. Check the spelling, or contact the study coordinator.</p>}
      {!study && hits && <p className="muted">{hits.length ? "Not you? " : "We could not find you. "}<button className="btn s" onClick={() => router.push(`/p/${token}?a=new`)}>Create my profile</button></p>}</div>
    {!hits && <p className="muted">Choose your name and we will email you a personal link to your profile.{study && " You will review your details, confirm your co-authorship and complete your ICMJE disclosure. About two minutes."}</p>}
  </section>;
}

function Answer({ hit, r, busy, again, back }: { hit: Hit; r: LinkAnswer; busy: boolean; again: () => void; back: () => void }) {
  const sent = r.state === "sent";
  return <div className="card stack" role="status">
    <h2 className="serif" style={{ fontSize: 26, fontWeight: 500, margin: 0 }}>{sent ? "Check your email" : r.state === "wait" ? "Please wait a few minutes" : r.state === "noemail" ? "We have no email address for you" : "The email could not be sent"}</h2>
    {sent ? <><p>We sent a personal link for {hit.name} to:</p><p style={{ overflowWrap: "anywhere" }}><strong>{r.to.join(", ")}</strong></p><p className="muted">Nothing after a few minutes? Look in your spam folder. If this address is no longer yours, contact the study coordinator.</p></>
      : <p>{r.state === "wait" ? "Several links have already been requested. Check your inbox and spam folder, or try again in 15 minutes." : r.state === "noemail" ? "Please contact the study coordinator, who can send you your personal link." : "Please try again, or contact the study coordinator."}</p>}
    <div className="row wrap">{(sent || r.state === "failed") && <button className="btn s" disabled={busy} onClick={again}>{busy ? "Sending…" : sent ? "Send it again" : "Try again"}</button>}<button className="btn ghost s" onClick={back}>This is not me</button></div>
  </div>;
}

/** Une seule page : tout est visible, modifiable, puis confirmé en bas. */
function Flow({ token, study, companies, centers, author, answer }: Props) {
  const router = useRouter();
  const [id, setId] = useState(author?.id ?? null), [profile, setProfile] = useState(author?.profile ?? EMPTY), [step, setStep] = useState<"form" | "done" | "declined">("form");
  const [support, setSupport] = useState<Support[]>(answer?.support ?? []), [funded, setFunded] = useState((answer?.support.length ?? 0) > 0);
  const [error, setError] = useState(""), [busy, run] = useTransition();
  const to = (s: typeof step) => { setStep(s); setError(""); requestAnimationFrame(() => window.scrollTo({ top: 0 })); };

  if (step === "done") return <div className="card stack"><span className="tag ok" style={{ justifySelf: "start" }}><Icon n="check" />Confirmed</span><h2 className="serif" style={{ fontSize: 26, fontWeight: 500, margin: 0 }}>Thank you, {profile.first_name}.</h2>
    <p>{study ? "Your co-authorship and your ICMJE disclosure are recorded. Nothing else to do." : "Your profile is up to date."}</p><div><button className="btn s" onClick={() => to("form")}>Change something</button></div></div>;
  if (step === "declined") return <div className="card stack"><h2 className="serif" style={{ fontSize: 26, fontWeight: 500, margin: 0 }}>Noted, you will not be listed as an author.</h2><div><button className="btn s" onClick={() => to("form")}>I changed my mind</button></div></div>;

  const send = (p: Profile) => {
    if (!validEmails(p.emails).length) return setError("Please enter a valid email address.");
    const rows = funded ? support.filter((s) => s.entity.trim()) : [];
    if (study && funded && !rows.length) return setError("Please name who supported this manuscript, or answer No.");
    setError("");
    run(async () => {
      const r = await submitPortal(token, id, p, rows);
      if (r.expired) return setError("Your personal link has expired and nothing was saved. Please open this page again to receive a new one.");
      if (!r.ok) return setError("Something went wrong and nothing was saved. Please try again.");
      if (r.id) setId(r.id);
      setProfile(p); to("done");
    });
  };
  const edit = (i: number, patch: Partial<Support>) => setSupport(support.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return <div className="stack">
    <div className="row wrap between"><p>{author ? "Check your details, correct what has changed, then confirm at the bottom of the page." : "Fill in your details, then confirm at the bottom of the page."}</p><button type="button" className="btn ghost s" style={{ marginLeft: -10 }} disabled={busy} onClick={() => run(async () => { await leave(); router.push(`/p/${token}`); router.refresh(); })}>This is not me</button></div>
    {answer?.status === "confirmed" && <p className="note info">You have already confirmed. You can still make changes and confirm again.</p>}
    <div className="card"><ProfileForm lang="en" initial={profile} orcid={author?.orcid} companies={companies} centers={centers} busy={busy} submit={busy ? "Saving…" : study ? "Confirm" : "Save my profile"} onSubmit={send}
      after={study && author && answer && <button type="button" className="btn ghost" disabled={busy} onClick={() => { if (confirm("Decline co-authorship of this manuscript?")) run(async () => { if (await declineStudy(token, author.id)) to("declined"); else setError("Something went wrong. Please try again."); }); }}>I do not wish to be a co-author</button>}>
      {study && <section className="group"><div className="lab"><h2>Support for this manuscript</h2><Help about="Support for this manuscript" text="Anything that helped this work since it was first planned: funding, study materials, medical writing, article processing charges. No time limit." /></div>
        <p>Did you receive any support for this manuscript, such as funding, study materials, medical writing or publication fees?</p>
        <div className="choice"><button type="button" aria-pressed={!funded} onClick={() => setFunded(false)}>No</button><button type="button" aria-pressed={funded} onClick={() => { setFunded(true); if (!support.length) setSupport([{ entity: "", comment: "" }]); }}>Yes</button></div>
        {funded && <>{support.map((s, i) => <div className="row" key={i}><input className="input grow" aria-label="Supporter" placeholder="Company or organization" value={s.entity} onChange={(e) => edit(i, { entity: e.target.value })} /><input className="input grow" aria-label="Type of support" placeholder="Type of support" value={s.comment} onChange={(e) => edit(i, { comment: e.target.value })} /></div>)}<div><button type="button" className="btn s" onClick={() => setSupport([...support, { entity: "", comment: "" }])}><Icon n="plus" />Add</button></div></>}</section>}
      {study && <p className="agree">By confirming, I agree to be a co-author of this manuscript. {CERTIFICATION}</p>}
      {error && <p className="note err" role="alert">{error}</p>}
    </ProfileForm></div>
  </div>;
}
