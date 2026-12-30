import { after } from "next/server";
import { currentAdmin } from "@/lib/auth.ts";
import { addFile, autoBackup, BadBackup, MAX_FILE } from "@/lib/backup.ts";
import { findOrcidsQuietly } from "@/lib/orcid-fill.ts";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Appelé chaque nuit par Vercel (vercel.json). Sans danger s'il est appelé par un inconnu : au plus une sauvegarde par jour, et rien n'est renvoyé. */
export async function GET() {
  after(() => findOrcidsQuietly());
  try { await autoBackup(); } catch (e) {
    console.error("Sauvegarde automatique :", e);
    return new Response("Sauvegarde impossible", { status: 500 });
  }
  return new Response("ok", { headers: { "cache-control": "no-store" } });
}

/** Un administrateur ajoute un fichier de sauvegarde. */
export async function POST(req: Request) {
  const me = await currentAdmin();
  if (!me) return new Response("Reconnectez-vous, puis réessayez.", { status: 401 });
  if (Number(req.headers.get("content-length")) > MAX_FILE) return new Response("Ce fichier est trop gros.", { status: 413 });
  try { await addFile(new Uint8Array(await req.arrayBuffer()), me.name); } catch (e) {
    if (e instanceof BadBackup) return new Response(e.message, { status: 400 });
    console.error("Fichier de sauvegarde :", e);
    return new Response("Ça n’a pas marché. Rien n’a été modifié.", { status: 500 });
  }
  return new Response("ok");
}
