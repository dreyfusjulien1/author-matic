"use client";
import { useActionState, useTransition } from "react";
import { changePassword, renewToken, savePublicUrl } from "@/app/actions.ts";
import { Admins, type Person } from "./Admins.tsx";
import { Copy } from "./ui.tsx";
export function Settings({ url, link, people }: { url: string; link: string; people: Person[] }) {
  const [u, saveUrl, b1] = useActionState(savePublicUrl, ""), [p, savePass, b2] = useActionState(changePassword, ""), [busy, start] = useTransition();
  const msg = (m: string) => m && <p className={m === "ok" ? "note info" : "note err"} role="status">{m === "ok" ? "Enregistré." : m}</p>;
  return <div className="stack" style={{ maxWidth: 720, gap: 20 }}>
    <Admins people={people} />
    <section className="card stack"><h2 style={{ margin: 0 }}>Lien général de mise à jour</h2><p className="muted">Pour demander une actualisation hors étude. Toute personne qui a ce lien peut ouvrir et modifier les fiches.</p>
      <div className="row"><input className="input grow" readOnly value={link} aria-label="Lien général" onFocus={(e) => e.target.select()} /><Copy text={link} label="Copier" /></div>
      <div><button className="btn s" disabled={busy} onClick={() => { if (confirm("Changer le lien ? L’ancien cessera de fonctionner.")) start(() => renewToken(null)); }}>Changer le lien</button></div></section>
    <form className="card stack" action={saveUrl}><h2 style={{ margin: 0 }}>Adresse publique du site</h2><label className="field"><span className="sr">Adresse</span><input className="input" name="url" defaultValue={url} placeholder="À remplir après la mise en ligne" /></label>{msg(u)}<div><button className="btn" disabled={b1}>Enregistrer</button></div></form>
    <form className="card stack" action={savePass}><h2 style={{ margin: 0 }}>Votre mot de passe</h2><div className="grid2"><label className="field"><span>Actuel</span><input className="input" type="password" name="current" required autoComplete="current-password" /></label><label className="field"><span>Nouveau</span><input className="input" type="password" name="next" required autoComplete="new-password" /></label><span /><label className="field"><span>Confirmer</span><input className="input" type="password" name="again" required autoComplete="new-password" /></label></div>{msg(p)}<div><button className="btn" disabled={b2}>Changer</button></div></form>
    <form className="card row between" action="/api/export" method="post"><div><h2 style={{ margin: 0 }}>Sauvegarde Excel</h2><p className="muted">Toute la base, au format de votre fichier d’origine.</p></div><button className="btn">Télécharger</button></form>
  </div>;
}
