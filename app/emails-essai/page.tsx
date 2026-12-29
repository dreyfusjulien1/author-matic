import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { mailState, testMails } from "@/lib/send.ts";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Emails d’essai" };
/** Uniquement sur un ordinateur : montre les emails que le site aurait envoyés. */
export default async function Page() {
  if (mailState() !== "essai") notFound();
  const mails = await testMails();
  return <main className="portal stack l"><header className="stack s"><div className="brand" style={{ color: "var(--ink-2)" }}>Author<sup>matic</sup></div><h1 className="title">Emails d’essai</h1><p className="muted">Rien n’est vraiment envoyé : voici ce que les auteurs recevraient.</p></header>
    {mails.length ? mails.map((m) => <article key={m.at} className="card stack"><div className="stack s"><strong>{m.subject}</strong><span className="muted small">À {m.to.join(", ")}, le {new Date(m.at).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}</span></div><div className="mailbody" dangerouslySetInnerHTML={{ __html: m.html }} />{m.files?.map((f) => <span key={f} className="muted small">Pièce jointe : {f}</span>)}</article>)
      : <p className="card empty">Aucun email pour l’instant. Ouvrez le lien d’une étude et choisissez un nom.</p>}
  </main>;
}
