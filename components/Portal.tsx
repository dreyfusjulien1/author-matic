"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { declineStudy, searchAuthors, submitPortal, type Hit } from "@/app/p/[token]/actions.ts";
import { CERTIFICATION } from "@/lib/coi.ts";
import { validEmails } from "@/lib/names.ts";
import type { Center, Profile, ResponseStatus, Support } from "@/lib/types.ts";
import { Help } from "./fields.tsx";
import { ProfileForm } from "./ProfileForm.tsx";
import { Icon } from "./ui.tsx";

const EMPTY: Profile = { title: "", first_name: "", last_name: "", degrees: "", emails: "", country: "", center: "", group_type: null, affiliations: [], coi: "unknown", interests: [], coi_statement: "" };

type Props = { token: string; study: boolean; companies: string[]; centers: Center[]; author: { id: string; profile: Profile } | null; answer: { status: ResponseStatus; support: Support[] } | null };

export function Portal({ isNew, ...props }: Props & { isNew: boolean }) {
  if (!props.author && !isNew) return <Finder token={props.token} study={props.study} />;
  return <Flow {...props} />;
}

function Finder({ token, study }: { token: string; study: boolean }) {
  const router = useRouter();
  const [text, setText] = useState(""), [hits, setHits] = useState<Hit[] | null>(null), last = useRef(0);
  useEffect(() => {
    const run = ++last.current;
    if (text.replace(/\s/g, "").length < 2) { setHits(null); return; }
    const t = setTimeout(async () => { const r = await searchAuthors(token, text); if (run === last.current) setHits(r); }, 180);
    return () => clearTimeout(t);
  }, [text, token]);
  const go = (a: string) => router.push(`/p/${token}?a=${a}`);
  return <section className="stack">
    <label className="field"><span style={{ fontSize: 17 }}>What is your name?</span><span className="search"><Icon n="search" /><input className="input" style={{ minHeight: 54, fontSize: 18 }} autoFocus autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your last name" /></span></label>
    <div aria-live="polite" className="stack">{hits && hits.length > 0 && <ul className="hits">{hits.map((h) => <li key={h.id}><button onClick={() => go(h.id)}><span><strong>{h.name}</strong><span className="muted small" style={{ display: "block" }}>{h.place}</span></span><span aria-hidden="true">→</span></button></li>)}</ul>}
      {hits && <p className="muted">{hits.length ? "Not you? " : "We could not find you. "}<button className="btn s" onClick={() => go("new")}>Create my profile</button></p>}</div>
    {study && !hits && <p className="muted">You will review your details, confirm your co-authorship and complete your ICMJE disclosure. About two minutes.</p>}
  </section>;
}

/** Une seule page : tout est visible, modifiable, puis confirmé en bas. */
function Flow({ token, study, companies, centers, author, answer }: Props) {
  const [id, setId] = useState(author?.id ?? null), [profile, setProfile] = useState(author?.profile ?? EMPTY), [step, setStep] = useState<"form" | "done" | "declined">("form");
  const [support, setSupport] = useState<Support[]>(answer?.support ?? []), [funded, setFunded] = useState((answer?.support.length ?? 0) > 0);
  const [error, setError] = useState(""), [requested, setRequested] = useState(false), [busy, run] = useTransition();
  const to = (s: typeof step) => { setStep(s); setError(""); requestAnimationFrame(() => window.scrollTo({ top: 0 })); };

  if (step === "done") return <div className="card stack"><span className="tag ok" style={{ justifySelf: "start" }}><Icon n="check" />{requested ? "Request sent" : "Confirmed"}</span><h2 className="serif" style={{ fontSize: 26, fontWeight: 500, margin: 0 }}>Thank you, {profile.first_name}.</h2>
    <p>{requested ? "The study coordinator will review your request." : study ? "Your co-authorship and your ICMJE disclosure are recorded. Nothing else to do." : "Your profile is up to date."}</p><div><button className="btn s" onClick={() => to("form")}>Change something</button></div></div>;
  if (step === "declined") return <div className="card stack"><h2 className="serif" style={{ fontSize: 26, fontWeight: 500, margin: 0 }}>Noted, you will not be listed as an author.</h2><div><button className="btn s" onClick={() => to("form")}>I changed my mind</button></div></div>;

  const send = (p: Profile) => {
    if (!validEmails(p.emails).length) return setError("Please enter a valid email address.");
    const rows = funded ? support.filter((s) => s.entity.trim()) : [];
    if (study && funded && !rows.length) return setError("Please name who supported this manuscript, or answer No.");
    setError("");
    run(async () => {
      const r = await submitPortal(token, id, p, rows);
      if (!r.ok) return setError("Something went wrong and nothing was saved. Please try again.");
      if (r.id) setId(r.id);
      setProfile(p); setRequested(!!r.requested); to("done");
    });
  };
  const edit = (i: number, patch: Partial<Support>) => setSupport(support.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return <div className="stack">
    <div className="row wrap between"><p>{author ? "Check your details, correct what has changed, then confirm at the bottom of the page." : "Fill in your details, then confirm at the bottom of the page."}</p><Link className="muted small" href={`/p/${token}`}>This is not me</Link></div>
    {answer?.status === "confirmed" && <p className="note info">You have already confirmed. You can still make changes and confirm again.</p>}
    <div className="card"><ProfileForm lang="en" initial={profile} companies={companies} centers={centers} busy={busy} submit={busy ? "Saving…" : study ? "Confirm" : "Save my profile"} onSubmit={send}
      after={study && author && answer && answer.status !== "requested" && <button type="button" className="btn ghost" disabled={busy} onClick={() => { if (confirm("Decline co-authorship of this manuscript?")) run(async () => { if (await declineStudy(token, author.id)) to("declined"); else setError("Something went wrong. Please try again."); }); }}>I do not wish to be a co-author</button>}>
      {study && <section className="group"><div className="lab"><h2>Support for this manuscript</h2><Help about="Support for this manuscript" text="Anything that helped this work since it was first planned: funding, study materials, medical writing, article processing charges. No time limit." /></div>
        <p>Did you receive any support for this manuscript, such as funding, study materials, medical writing or publication fees?</p>
        <div className="choice"><button type="button" aria-pressed={!funded} onClick={() => setFunded(false)}>No</button><button type="button" aria-pressed={funded} onClick={() => { setFunded(true); if (!support.length) setSupport([{ entity: "", comment: "" }]); }}>Yes</button></div>
        {funded && <>{support.map((s, i) => <div className="row" key={i}><input className="input grow" aria-label="Supporter" placeholder="Company or organization" value={s.entity} onChange={(e) => edit(i, { entity: e.target.value })} /><input className="input grow" aria-label="Type of support" placeholder="Type of support" value={s.comment} onChange={(e) => edit(i, { comment: e.target.value })} /></div>)}<div><button type="button" className="btn s" onClick={() => setSupport([...support, { entity: "", comment: "" }])}><Icon n="plus" />Add</button></div></>}</section>}
      {study && <p className="agree">By confirming, I agree to be a co-author of this manuscript. {CERTIFICATION}</p>}
      {error && <p className="note err" role="alert">{error}</p>}
    </ProfileForm></div>
  </div>;
}
