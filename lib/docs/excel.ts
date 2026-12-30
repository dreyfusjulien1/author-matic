import ExcelJS from "exceljs";
import type { Author } from "../types.ts";
import { fullName, withDegrees } from "../names.ts";
import { statementOf } from "../coi.ts";

export type ExcelRow = { author: Author; status?: string; responded_at?: string | null };

/** Mêmes colonnes que le fichier Excel d'origine, plus la réponse à l'étude. */
export async function buildExcel(rows: ExcelRow[], withStatus: boolean): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Investigators", { views: [{ state: "frozen", ySplit: 1 }] });
  const maxAff = Math.max(2, ...rows.map((r) => r.author.affiliations.length));
  ws.columns = [
    { header: "COUNTRY", width: 18 }, { header: "CENTER", width: 34 },
    { header: "GROUP (1=medical, 2=surgical, 3=transcatheter, 4=medical+surgical, 5=medical+transcatheter, 6=surgical+transcatheter, 7=medical+surgical+transcatheter)", width: 12 },
    { header: "Title", width: 7 }, { header: "Sort name", width: 28 }, { header: "Name and credentials", width: 34 }, { header: "Email", width: 34 },
    ...Array.from({ length: maxAff }, (_, i) => ({ header: `Affiliation ${i + 1}`, width: 60 })),
    { header: "Conflict of interest", width: 60 }, { header: "Date of actualisation", width: 16 },
    ...(withStatus ? [{ header: "Co-authorship", width: 16 }, { header: "Response date", width: 16 }] : [{ header: "Research project", width: 24 }]),
    { header: "ORCID", width: 22 },
  ];
  for (const { author: a, status, responded_at } of rows) {
    ws.addRow([
      a.country.toUpperCase(), a.center_raw || a.center, a.group_type, a.title,
      `${a.last_name.toUpperCase()} ${a.first_name}`, withDegrees(a), a.emails,
      ...Array.from({ length: maxAff }, (_, i) => a.affiliations[i] ?? ""),
      a.coi === "none" ? "None" : a.coi === "some" ? statementOf(a) || fullName(a) : "",
      a.verified_at ? new Date(a.verified_at) : null,
      ...(withStatus ? [status ?? "", responded_at ? new Date(responded_at) : null] : [a.registries.join(", ")]),
      a.orcid,
    ]);
  }
  ws.getRow(1).font = { bold: true };
  ws.eachRow((r) => { r.alignment = { vertical: "top", wrapText: true }; });
  ws.columns.forEach((c) => { if (String(c.header).includes("ate of") || String(c.header) === "Response date") c.numFmt = "dd/mm/yyyy"; });
  return Buffer.from(await wb.xlsx.writeBuffer());
}
