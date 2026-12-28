"use client";
import { useActionState } from "react";
import { acceptInvite, createFirstAdmin, login } from "@/app/actions.ts";

const Brand = () => <div className="brand">Author<sup>matic</sup></div>;
const Password = ({ label = "Mot de passe", name = "password", fresh = false }: { label?: string; name?: string; fresh?: boolean }) =>
  <label className="field"><span>{label}</span><input className="input" type="password" name={name} required autoComplete={fresh ? "new-password" : "current-password"} /></label>;
const Problem = ({ text }: { text: string }) => text ? <p className="note err" role="alert">{text}</p> : null;

export function LoginForm() {
  const [error, act, busy] = useActionState(login, "");
  return <form action={act}><Brand />
    <label className="field"><span>Email</span><input className="input" type="email" name="email" required autoFocus autoComplete="username" /></label>
    <Password /><Problem text={error} />
    <button className="btn main" disabled={busy}>Se connecter</button>
  </form>;
}
/** `legacy` : la base a encore l'ancien mot de passe unique, qui devient celui de ce compte. */
export function FirstAccount({ legacy }: { legacy: boolean }) {
  const [error, act, busy] = useActionState(createFirstAdmin, "");
  return <form action={act}><Brand />
    <p className="muted">{legacy ? "Vous serez bientôt deux : chacun a maintenant son compte. Créez le vôtre avec votre mot de passe actuel." : "Première ouverture : créez votre compte."}</p>
    <label className="field"><span>Nom</span><input className="input" name="name" required autoFocus autoComplete="name" /></label>
    <label className="field"><span>Email</span><input className="input" type="email" name="email" required autoComplete="username" /></label>
    <Password label={legacy ? "Mot de passe actuel" : "Mot de passe"} fresh={!legacy} />{!legacy && <Password label="Confirmer" name="again" fresh />}
    <Problem text={error} />
    <button className="btn main" disabled={busy}>Créer mon compte</button>
  </form>;
}
export function InviteForm({ token, name, email }: { token: string; name: string; email: string }) {
  const [error, act, busy] = useActionState(acceptInvite.bind(null, token), "");
  return <form action={act}><Brand />
    <p className="muted">Bonjour {name}, choisissez votre mot de passe. Votre identifiant est {email}.</p>
    <input type="hidden" name="username" value={email} autoComplete="username" />
    <Password fresh /><Password label="Confirmer" name="again" fresh /><Problem text={error} />
    <button className="btn main" disabled={busy}>Ouvrir mon accès</button>
  </form>;
}
