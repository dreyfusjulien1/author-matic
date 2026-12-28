"use client";
import { useState } from "react";

const PATHS = {
  search: "M7 12.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM11 11l3.5 3.5", x: "M4 4l8 8M12 4l-8 8", check: "M3 8.5l3.2 3.2L13 4.8", down: "M4 6l4 4 4-4",
  plus: "M8 3v10M3 8h10", copy: "M5.5 5.5v-3h8v8h-3M2.5 5.5h8v8h-8z", dl: "M8 2v8M4.5 7L8 10.5 11.5 7M2.5 13.5h11", minus: "M4 8h8",
  grip: "M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01", mail: "M2 3.5h12v9H2zM2 4l6 5 6-5", clock: "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12ZM8 5v3l2 1.5", alert: "M8 2l6.5 11.5h-13zM8 6.5v3M8 11.6v.01",
};
export const Icon = ({ n }: { n: keyof typeof PATHS }) => <svg className="i" viewBox="0 0 16 16" aria-hidden="true"><path d={PATHS[n]} /></svg>;

export function Copy({ text, html, label, className = "btn s" }: { text: string; html?: string; label: string; className?: string }) {
  const [state, set] = useState<"" | "ok" | "ko">("");
  return (
    <button type="button" className={className} onClick={async () => {
      try {
        if (html) await navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([text], { type: "text/plain" }), "text/html": new Blob([html], { type: "text/html" }) })]);
        else await navigator.clipboard.writeText(text);
        set("ok");
      } catch { set("ko"); }
      setTimeout(() => set(""), 1800);
    }}>
      <Icon n={state === "ok" ? "check" : "copy"} /><span aria-live="polite">{state === "ok" ? "Copié" : state === "ko" ? "Copie refusée" : label}</span>
    </button>
  );
}

const DAY = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Paris" });
export const fmt = (d: string | null) => (d ? DAY.format(new Date(d)) : "Jamais");

export const Kinds = ({ on }: { on: string[] }) => {
  const all = [["medical", "M", "Médical"], ["surgical", "C", "Chirurgical"], ["transcatheter", "T", "Transcathéter"]];
  return <span className="kinds" title={all.filter(([k]) => on.includes(k)).map((x) => x[2]).join(", ") || "Type non renseigné"}>
    {all.map(([k, l]) => <b key={k} className={on.includes(k) ? "on" : ""} aria-hidden="true">{l}</b>)}
    <span className="sr">{all.filter(([k]) => on.includes(k)).map((x) => x[2]).join(", ")}</span>
  </span>;
};
