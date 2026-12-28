import type { ResponseStatus } from "@/lib/types.ts";
export const STATUS: Record<ResponseStatus, [string, string]> = { confirmed: ["Confirmé", "ok"], pending: ["En attente", ""], declined: ["Refusé", "no"], requested: ["Demande", "info"] };
export const Status = ({ s }: { s: ResponseStatus }) => <span className={`tag ${STATUS[s][1]}`}>{STATUS[s][0]}</span>;
export function Progress({ n }: { n: Record<ResponseStatus, number> }) {
  const parts = [["confirmed", "var(--f1)"], ["pending", "var(--f0)"], ["declined", "var(--red)"]] as const;
  return <span className="bar thin" aria-hidden="true">{parts.map(([k, c]) => n[k] > 0 && <i key={k} style={{ flexGrow: n[k], background: c }} />)}</span>;
}
export const tally = (rows: { status: ResponseStatus }[]) => rows.reduce((n, r) => ({ ...n, [r.status]: n[r.status] + 1 }), { confirmed: 0, pending: 0, declined: 0, requested: 0 } as Record<ResponseStatus, number>);
