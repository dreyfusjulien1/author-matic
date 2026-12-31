import { currentAdmin } from "@/lib/auth.ts";
import { buildTemplate } from "@/lib/import/template.ts";

export const dynamic = "force-dynamic";
/** Tableau vide à remplir, proposé dans le tuto d'importation. */
export async function GET() {
  if (!(await currentAdmin())) return new Response("Reconnectez-vous, puis réessayez.", { status: 401 });
  return new Response(new Uint8Array(await buildTemplate()), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": 'attachment; filename="Modele import Author-matic.xlsx"' } });
}
