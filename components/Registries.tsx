"use client";
import { useState, useTransition } from "react";
import { setRegistry } from "@/app/actions.ts";
import { REGISTRIES, type Registry } from "@/lib/registries.ts";
import { Icon } from "./ui.tsx";

/** Case d'un projet de recherche dans la liste : cochée, vide, et cliquable là où on peut la changer. */
export function Mark({ r, on, who, onClick }: { r: Registry; on: boolean; who: string; onClick?: () => void }) {
  const box = <span className="mark" data-r={r} data-on={on || undefined}>{on && <Icon n="check" />}</span>;
  return onClick ? <button type="button" className="markbtn" aria-pressed={on} aria-label={`${r} : ${who}`} title={on ? `Retirer de ${r}` : `Ajouter à ${r}`} onClick={onClick}>{box}</button>
    : <span>{box}<span className="sr">{on ? "Oui" : "Non"}</span></span>;
}
export function RegistryChoice({ value, onChange, busy }: { value: string[]; onChange: (r: Registry, on: boolean) => void; busy?: boolean }) {
  return <div className="regs" role="group" aria-label="Projets de recherche">{REGISTRIES.map((r) => { const on = value.includes(r); return (
    <button key={r} type="button" data-r={r} aria-pressed={on} disabled={busy} onClick={() => onChange(r, !on)}><span className="mark" data-r={r} data-on={on || undefined}>{on && <Icon n="check" />}</span>{r}</button>); })}</div>;
}
/** Sur une fiche : enregistré dès le clic. */
export function AuthorRegistries({ id, value }: { id: string; value: string[] }) {
  const [busy, start] = useTransition(), [failed, setFailed] = useState(false);
  return <><RegistryChoice value={value} busy={busy} onChange={(r, on) => start(async () => { setFailed(false); await setRegistry([id], r, on).catch(() => setFailed(true)); })} />
    {failed && <p className="note err" role="alert" style={{ marginTop: 12 }}>Le projet de recherche n’a pas été enregistré. Réessayez.</p>}</>;
}
