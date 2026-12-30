"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { archiveAuthor, clearFlag, confirmOrcid, searchOrcidNow, restoreVersion, saveAuthor } from "@/app/actions.ts";
import type { Center, OrcidHint, Profile } from "@/lib/types.ts";
import { RegistryChoice } from "./Registries.tsx";
import { ProfileForm } from "./ProfileForm.tsx";

export function AuthorEditor({ id, initial, companies, centers, version = "", seen, orcid }: { id: string | null; initial: Profile; companies: string[]; centers: Center[]; version?: string; seen?: string; orcid?: { auto: boolean; hints: OrcidHint[] } }) {
  const router = useRouter();
  const [busy, start] = useTransition(), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null), [verified, setVerified] = useState(false), [regs, setRegs] = useState<string[]>([]);
  return <ProfileForm key={version} initial={initial} orcid={{ auto: false, hints: [], ...orcid, search: searchOrcidNow, action: id && <button type="button" className="btn s" disabled={busy} onClick={() => start(() => confirmOrcid(id))}>C’est bien cette personne</button> }} lang="fr" companies={companies} centers={centers} busy={busy} submit={busy ? "Enregistrement…" : id ? "Enregistrer" : "Créer la fiche"}
    onSubmit={(p) => start(async () => {
      const r = await saveAuthor(id, p, verified, seen, regs);
      if (r.error) return setMsg({ ok: false, text: r.error });
      setVerified(false);
      if (!id) router.push(`/collaborateurs/${r.id}`); else setMsg({ ok: true, text: "Fiche enregistrée." });
    })}>
    {!id && <div className="field"><span>Projets de recherche</span><RegistryChoice value={regs} onChange={(r, on) => setRegs(on ? [...regs, r] : regs.filter((x) => x !== r))} /></div>}
    <label className="row"><input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} />L’auteur m’a confirmé ces informations (met à jour la date d’actualisation)</label>
    {msg && <p className={msg.ok ? "note info" : "note err"} role="status">{msg.text}</p>}
  </ProfileForm>;
}
export const FlagButton = ({ id }: { id: string }) => { const [b, s] = useTransition(); return <button className="btn s" disabled={b} onClick={() => s(() => clearFlag(id))}>C’est vérifié</button>; };
export const RestoreButton = ({ id }: { id: string }) => { const [b, s] = useTransition(); return <button className="btn ghost s" disabled={b} onClick={() => { if (confirm("Rétablir la fiche telle qu’elle était avant cette modification ?")) s(() => restoreVersion(id)); }}>Annuler cette modification</button>; };
export const ArchiveButton = ({ id, archived }: { id: string; archived: boolean }) => { const [b, s] = useTransition(); return <button className="btn ghost s" disabled={b} onClick={() => s(() => archiveAuthor(id, !archived))}>{archived ? "Réactiver" : "Archiver"}</button>; };
