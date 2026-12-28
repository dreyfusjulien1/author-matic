"use client";
import { useState, useTransition } from "react";
import { inviteAdmin, removeAdmin, renewInvite } from "@/app/actions.ts";
import { Copy } from "./ui.tsx";

export type Person = { id: string; name: string; email: string; me: boolean; state: string };
export function Admins({ people }: { people: Person[] }) {
  const [busy, start] = useTransition(), [name, setName] = useState(""), [email, setEmail] = useState("");
  const [out, setOut] = useState<{ who: string; link?: string; error?: string } | null>(null);
  const ask = (who: string, run: () => Promise<{ link?: string; error?: string }>, done?: () => void) =>
    start(async () => { const r = await run(); setOut({ who, ...r }); if (r.link) done?.(); });
  const local = out?.link?.startsWith("http://localhost");
  return <section className="card stack"><h2 style={{ margin: 0 }}>Administrateurs</h2>
    <p className="muted">Chacun a son compte. Tous ont les mêmes droits.</p>
    <ul className="feed">{people.map((p) => <li key={p.id}><span>{p.name}{p.me ? " (vous)" : ""}<br /><span className="muted">{p.email} · {p.state}</span></span>
      {!p.me && <span className="row"><button className="btn s" disabled={busy} onClick={() => ask(p.name, () => renewInvite(p.id))}>Nouveau lien</button>
        <button className="btn ghost s" disabled={busy} onClick={() => { if (confirm(`Retirer l’accès de ${p.name} ?`)) start(async () => { await removeAdmin(p.id); setOut(null); }); }}>Retirer</button></span>}</li>)}</ul>
    <form className="row wrap" style={{ alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); ask(name, () => inviteAdmin({ name, email }), () => { setName(""); setEmail(""); }); }}>
      <label className="field grow"><span>Nom</span><input className="input" required value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="field grow"><span>Email</span><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <button className="btn" disabled={busy}>Inviter</button></form>
    {out?.error && <p className="note err" role="alert">{out.error}</p>}
    {out?.link && <div className="note info stack" role="status" style={{ gap: 10 }}><span>Lien personnel pour {out.who}, valable 7 jours et une seule fois. Il ne sera plus affiché ensuite.</span>
      <div className="row"><input className="input grow" readOnly value={out.link} aria-label="Lien d’invitation" onFocus={(e) => e.target.select()} /><Copy text={out.link} label="Copier" /></div>
      {local && <span>Le site n’est pas encore en ligne : ce lien ne s’ouvre que sur cet ordinateur. Créez-en un nouveau après la mise en ligne.</span>}</div>}
  </section>;
}
