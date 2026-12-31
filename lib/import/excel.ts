import ExcelJS from "exceljs";
import type { Sheet } from "./text.ts";

const day = (d: Date) => (Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10));
function cell(v: ExcelJS.CellValue): string {
  if (v == null) return "";
  if (v instanceof Date) return day(v);
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("").trim();
    if ("text" in v) return cell(v.text as ExcelJS.CellValue);
    if ("result" in v) return cell(v.result as ExcelJS.CellValue);
    return "";
  }
  return String(v).replace(/\u00a0/g, " ").replace(/\r\n?/g, "\n").trim();
}
/** Feuilles visibles et remplies. Une ligne garde son numéro d'Excel. */
export async function readWorkbook(bytes: Uint8Array): Promise<Sheet[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  return wb.worksheets.filter((w) => w.state === "visible").map((w) => {
    const rows: string[][] = [], width = Math.min(w.columnCount, 60);
    w.eachRow((r, n) => { if (n <= 3000) rows[n - 1] = Array.from({ length: width }, (_, c) => cell(r.getCell(c + 1).value)); });
    return { name: w.name, rows: Array.from(rows, (r) => r ?? []) };
  }).filter((s) => s.rows.some((r) => r.some(Boolean)));
}
