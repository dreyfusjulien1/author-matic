import { q } from "@/lib/db.ts";
import { findLink, remember } from "@/lib/access.ts";
import { portalToken } from "@/lib/portal.ts";

export const dynamic = "force-dynamic";
/** Lien personnel reçu par email : reconnaît l'appareil, puis ouvre la page de l'étude sans laisser le lien dans l'adresse. */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, link = await findLink(token);
  const page = !link ? "expired" : link.study_id ? (await q<{ token: string }>("select token from studies where id=$1", [link.study_id]))[0]?.token : await portalToken();
  if (link?.live) await remember(token, link.until);
  return new Response(null, { status: 303, headers: { Location: `/p/${page}${link && !link.live ? "?expired=1" : ""}`, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
