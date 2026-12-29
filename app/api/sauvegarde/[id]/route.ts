import { isAdmin } from "@/lib/auth.ts";
import { readBackup } from "@/lib/backup.ts";

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return new Response("Connexion requise", { status: 401 });
  const { id } = await params;
  const b = /^[0-9a-f-]{36}$/i.test(id) ? await readBackup(id) : undefined;
  if (!b) return new Response("Sauvegarde introuvable", { status: 404 });
  return new Response(new Uint8Array(b.data), { headers: { "content-type": "application/gzip", "content-disposition": `attachment; filename="${b.name}"`, "cache-control": "no-store" } });
}
