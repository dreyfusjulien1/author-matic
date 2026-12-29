"use client";
import { useActionState, useState, useTransition } from "react";
import { changePassword, renewToken, savePublicUrl, sendTestMail } from "@/app/actions.ts";
import { Admins, type Person } from "./Admins.tsx";
import { Copy } from "./ui.tsx";
export function Settings({ url, link, people, mail, children }: { children: React.ReactNode; url: string; link: string; people: Person[]; mail: { state: "gmail" | "essai" | "absent"; from: string } }) {
  const [u, saveUrl, b1] = useActionState(savePublicUrl, ""), [p, savePass, b2] = useActionState(changePassword, ""), [busy, start] = useTransition();
  const msg = (m: string) => m && <p className={m === "ok" ? "note info" : "note err"} role="status">{m === "ok" ? "Enregistré." : m}</p>;
  const [test, setTest] = useState("");
  return <div className="stack" style={{ maxWidth: 720, gap: 20 }}>
    <Admins people={people} />
    {children}
    <section className="card stack"><h2 style={{ margin: 0 }}>Envoi des emails</h2>
      <p className="muted">{mail.state === "gmail" ? `Les liens personnels partent de ${mail.from}.` : mail.state === "essai" ? "Sur cet ordinateur, aucun email ne part. Ils s’affichent sur la page des emails d’essai." : "Pas encore réglé : les auteurs ne peuvent pas recevoir leur lien personnel."}</p>
      {test && <p className={test.startsWith("ok") ? "note info" : "note err"} role="status">{test === "ok" ? "Email envoyé à votre adresse." : test === "ok-essai" ? "Email ajouté à la page des emails d’essai." : test}</p>}
      <div className="row wrap"><button className="btn s" disabled={busy || mail.state === "absent"} onClick={() => start(async () => setTest(await sendTestMail()))}>M’envoyer un essai</button>{mail.state === "essai" && <a className="btn ghost s" href="/emails-essai" target="_blank">Voir les emails d’essai</a>}</div></section>
    <section className="card stack"><h2 style={{ margin: 0 }}>Lien général de mise à jour</h2><p className="muted">Pour demander une actualisation hors étude. Chacun y choisit son nom et reçoit par email un accès à sa seule fiche. Une personne absente de la base peut créer la sienne.</p>
      <div className="row"><input className="input grow" readOnly value={link} aria-label="Lien général" onFocus={(e) => e.target.select()} /><Copy text={link} label="Copier" /></div>
      <div><button className="btn s" disabled={busy} onClick={() => { if (confirm("Changer le lien ? L’ancien cessera de fonctionner.")) start(() => renewToken(null)); }}>Changer le lien</button></div></section>
    <form className="card stack" action={saveUrl}><h2 style={{ margin: 0 }}>Adresse publique du site</h2><label className="field"><span className="sr">Adresse</span><input className="input" name="url" defaultValue={url} placeholder="À remplir après la mise en ligne" /></label>{msg(u)}<div><button className="btn" disabled={b1}>Enregistrer</button></div></form>
    <form className="card stack" action={savePass}><h2 style={{ margin: 0 }}>Votre mot de passe</h2><div className="grid2"><label className="field"><span>Actuel</span><input className="input" type="password" name="current" required autoComplete="current-password" /></label><label className="field"><span>Nouveau</span><input className="input" type="password" name="next" required autoComplete="new-password" /></label><span /><label className="field"><span>Confirmer</span><input className="input" type="password" name="again" required autoComplete="new-password" /></label></div>{msg(p)}<div><button className="btn" disabled={b2}>Changer</button></div></form>
    <form className="card row between" action="/api/export" method="post"><div><h2 style={{ margin: 0 }}>Export Excel</h2><p className="muted">Toute la base, au format de votre fichier d’origine.</p></div><button className="btn">Télécharger</button></form>
  </div>;
}
