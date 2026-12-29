"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { backupNow, restoreFrom, setBackupMail } from "@/app/actions.ts";
import type { Backup } from "@/lib/backup.ts";

const WHEN = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
const when = (d: string) => WHEN.format(new Date(d));
const WHY = { auto: "Automatique", manual: "À la demande", before: "Avant une restauration", file: "Fichier ajouté" };
const pl = (n: number, one: string) => `${n} ${one}${n > 1 ? "s" : ""}`;

export function Backups({ list, mail }: { list: Backup[]; mail: { on: boolean; state: "gmail" | "essai" | "absent"; to: string } }) {
  const [busy, start] = useTransition(), [all, setAll] = useState(false), [out, setOut] = useState<{ ok: boolean; text: string } | null>(null);
  const file = useRef<HTMLInputElement>(null), router = useRouter();
  const run = (what: () => Promise<string>, done: string) => { setOut(null); start(async () => { const r = await what().catch(() => "Ça n’a pas marché. Vérifiez votre connexion."); setOut(r === "ok" ? { ok: true, text: done } : { ok: false, text: r }); }); };
  const last = list.filter((b) => b.reason !== "file").map((b) => b.checked_at).sort().at(-1);
  const send = async (f: File) => {
    const r = await fetch("/api/sauvegarde", { method: "POST", body: f, headers: { "content-type": "application/gzip" } });
    if (r.ok) router.refresh();
    return r.ok ? "ok" : r.status === 413 ? "Ce fichier est trop gros." : r.text();
  };
  return <section className="card stack" id="sauvegardes" style={{ scrollMarginTop: 76 }}>
    <div className="row between wrap"><h2 style={{ margin: 0, fontSize: 16 }}>Sauvegardes</h2><button className="btn s" disabled={busy} onClick={() => run(backupNow, "Sauvegarde à jour.")}>Sauvegarder maintenant</button></div>
    <p className="muted">Automatique chaque nuit. {last ? `Dernière : ${when(last)}.` : "La première se fera cette nuit."} Gardées 30 jours, puis une par mois pendant 6 mois.</p>
    {out && <p className={out.ok ? "note info" : "note err"} role="status">{out.text}</p>}
    {list.length > 0 && <ul className="feed">{(all ? list : list.slice(0, 5)).map((b) => <li key={b.id}>
      <span>{when(b.at)}<br /><span className="muted">{WHY[b.reason]}{b.actor ? ` (${b.actor})` : ""} · {pl(b.authors, "auteur")}, {pl(b.studies, "étude")}</span></span>
      <span className="row"><form action={`/api/sauvegarde/${b.id}`} method="post"><button className="btn ghost s">Télécharger</button></form>
        <button className="btn s" disabled={busy} onClick={() => { if (confirm(`Revenir au ${when(b.at)} ?\n\nLes auteurs, études et réponses reprendront leur état de ce moment. Tout ce qui a été saisi depuis sera retiré.\n\nL’état actuel est sauvegardé avant : vous pourrez y revenir.`)) run(() => restoreFrom(b.id), `Le site est revenu au ${when(b.at)}.`); }}>Restaurer</button></span></li>)}</ul>}
    <div className="row wrap">{list.length > 5 && <button className="btn ghost s" onClick={() => setAll(!all)}>{all ? "Voir moins" : `Voir les ${list.length} sauvegardes`}</button>}
      <button className="btn s" disabled={busy} onClick={() => file.current?.click()}>Ajouter un fichier de sauvegarde</button>
      <input ref={file} type="file" accept=".gz" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) run(() => send(f), "Fichier ajouté à la liste. Il ne remplace rien tant que vous ne le restaurez pas."); }} /></div>
    <div className="row between wrap" style={{ borderTop: "1px solid var(--line)", paddingTop: 16 }}><div className="grow" style={{ minWidth: 260 }}><strong>Copie hebdomadaire par email</strong>
      <p className="muted">{mail.state === "absent" ? "L’envoi des emails n’est pas encore réglé." : `Envoie chaque semaine une copie des données des auteurs à ${mail.to || "l’adresse Gmail du site"}, au cas où la base en ligne serait perdue.`}</p></div>
      <button className="btn s" disabled={busy || (mail.state === "absent" && !mail.on)} onClick={() => run(() => setBackupMail(!mail.on), mail.on ? "Copie par email arrêtée." : "Copie activée. La première vient de partir.")}>{mail.on ? "Arrêter" : "Activer"}</button></div>
  </section>;
}
