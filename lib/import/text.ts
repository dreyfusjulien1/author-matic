import { headerOf, isData } from "./columns.ts";
import { isDegrees } from "./people.ts";

export type Sheet = { name: string; rows: string[][] };

/** Découpe un texte en cellules. Une cellule entre guillemets peut contenir le séparateur ou un retour à la ligne, comme dans Excel. */
export function cells(text: string, sep: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (c === sep) { row.push(cell.trim()); cell = ""; }
    else if (c === "\n") { row.push(cell.trim()); out.push(row); row = []; cell = ""; }
    else cell += c;
  }
  row.push(cell.trim()); out.push(row);
  return out.filter((r) => r.some(Boolean));
}

const MAIL = /[\w.+'-]+@[\w-]+(?:\.[\w-]+)+/g;
/** Liste écrite librement : « Jean Dupont, MD, CHU de Lille, France, jean@… » ou « Jean Dupont <jean@…>; … ». */
function freeText(text: string): string[][] {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const people = lines.length > 1 && !lines.some((l) => (l.match(/</g) ?? []).length > 1) ? lines : lines.flatMap((l) => l.split(/;|(?<=>)\s*,/));
  return [["Name", "Email", "Affiliation"], ...people.map((line) => {
    const mails = line.match(MAIL) ?? [], bits = line.replace(MAIL, " ").replace(/[<>"]|\(\s*\)/g, " ").replace(/^\s*(\d+[.)]|[-•*])\s+/, "").split(",").map((x) => x.replace(/^[\s:–-]+|[\s:–-]+$/g, "")).filter(Boolean);
    let n = 1;
    while (n < bits.length && isDegrees(bits[n])) n++;
    return [bits.slice(0, n).join(", "), mails.join("; "), bits.slice(n).join(", ")];
  }).filter((r) => r.some(Boolean))];
}

/** Texte collé ou fichier CSV, quel que soit le séparateur. */
export function parseText(raw: string): string[][] {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").trim();
  if (!text) return [];
  if (text.includes("\t")) return cells(text, "\t");
  const tries = [";", "|", ","].map((sep) => {
    const rows = cells(text, sep), width = rows[0].length, even = rows.filter((r) => r.length === width).length / rows.length;
    return { rows, width, even, heads: isData(rows[0]) ? 0 : rows[0].filter((c) => headerOf(c)).length };
  }).filter((t) => t.width > 1);
  const best = tries.filter((t) => t.heads > 1 && t.heads >= t.width / 2).sort((a, b) => b.heads - a.heads)[0] ?? tries.filter((t) => t.rows.length > 2 && t.even === 1 && t.width > 2).sort((a, b) => b.width - a.width)[0];
  if (best) return best.rows;
  // Une fiche par paragraphe : nom, email et adresse sur des lignes séparées.
  const blocks = text.split(/\n\s*\n/).map((b) => b.split("\n").map((l) => l.trim()).filter(Boolean));
  if (blocks.length > 1 && blocks.filter((b) => b.length > 1).length > blocks.length / 2) return freeText(blocks.map((b) => b.join(", ")).join("\n"));
  // Une seule colonne avec son titre.
  const lines = text.split("\n").filter((l) => l.trim());
  if (lines.length > 1 && headerOf(lines[0]) && !lines[0].includes(",") && !lines[0].includes("@")) return freeText(lines.slice(1).join("\n"));
  return freeText(text);
}

/** Excel français enregistre souvent ses CSV dans l'ancien codage de Windows. */
export function decode(bytes: Uint8Array): string {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return new TextDecoder("windows-1252").decode(bytes); }
}
