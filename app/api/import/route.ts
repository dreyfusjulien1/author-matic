import { currentAdmin } from "@/lib/auth.ts";
import { MAX_FILE } from "@/lib/backup.ts";
import { readWorkbook } from "@/lib/import/excel.ts";
import { bestSheet } from "@/lib/import/read.ts";
import { context } from "@/lib/import/run.ts";
import { decode, parseText, type Sheet } from "@/lib/import/text.ts";

export const dynamic = "force-dynamic";
/** Premiers octets d'un JPEG, d'un PNG, d'un GIF ou d'une photo d'iPhone. */
const IMAGE = [[0xff, 0xd8, 0xff], [0x89, 0x50, 0x4e, 0x47], [0x47, 0x49, 0x46, 0x38], [-1, -1, -1, -1, 0x66, 0x74, 0x79, 0x70]];
const no = (text: string, status = 400) => new Response(text, { status });

/** Lit un tableau et renvoie ses cellules. Rien n'est enregistré, et le fichier n'est pas gardé. */
export async function POST(req: Request) {
  if (!(await currentAdmin())) return no("Reconnectez-vous, puis réessayez.", 401);
  if (Number(req.headers.get("content-length")) > MAX_FILE) return no("Ce fichier est trop gros (4 Mo maximum).", 413);
  const bytes = new Uint8Array(await req.arrayBuffer());
  let sheets: Sheet[];
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    if (new TextDecoder("latin1").decode(bytes).includes("word/document.xml")) return no("Un document Word ne se dépose pas ici. Ouvrez-le, copiez le tableau ou la liste, puis collez-le ci-dessous.");
    try { sheets = await readWorkbook(bytes); } catch (e) { console.error("Tableau illisible :", e instanceof Error ? e.message : e); return no("Ce fichier ne s’ouvre pas comme un tableau Excel. Enregistrez-le en .xlsx, ou copiez-collez le tableau."); }
  } else if (bytes[0] === 0xd0 && bytes[1] === 0xcf) return no("Ancien format Excel (.xls) ou fichier protégé. Dans Excel : « Enregistrer sous », puis .xlsx. Vous pouvez aussi copier-coller le tableau.");
  else if (bytes[0] === 0x25 && bytes[1] === 0x50) return no("Un PDF ne peut pas être lu. Copiez-collez plutôt le tableau.");
  else if (IMAGE.some((x) => x.every((b, i) => b < 0 || bytes[i] === b))) return no("Une photo ou une capture d’écran ne peut pas être lue. Il faut le fichier Excel, ou le texte copié-collé.");
  else sheets = [{ name: "Texte", rows: parseText(decode(bytes)) }];
  sheets = sheets.filter((s) => s.rows.length);
  if (!sheets.length) return no("Ce tableau est vide.");
  return Response.json({ sheets, best: bestSheet(sheets, await context()) });
}
