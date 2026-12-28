import { AlignmentType, Document, Packer, Paragraph, TextRun } from "docx";
import type { Profile } from "../types.ts";
import { buildByline, buildConflicts, buildInvestigators } from "../byline.ts";

const pack = (children: Paragraph[], margin: number) =>
  Packer.toBuffer(new Document({
    creator: "Author-matic",
    styles: { default: { document: { run: { font: "Times New Roman", size: 24, language: { value: "en-US" } } } } },
    sections: [{ properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: margin, right: margin, bottom: margin, left: margin } } }, children }],
  }));

const double = { line: 480, lineRule: "auto" as const };

export function buildTitlePage(title: string, authors: Profile[], collective: string) {
  const b = buildByline(authors, collective);
  const runs = b.authors.flatMap((a, i) => [
    new TextRun(`${i ? "; " : ""}${a.name}`),
    ...(a.nums.length ? [new TextRun({ text: a.nums.join(","), superScript: true })] : []),
  ]);
  return pack([
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { ...double, after: 240 }, children: [new TextRun({ text: title, bold: true })] }),
    new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { ...double, after: 240 }, children: [...runs, new TextRun(b.suffix)] }),
    ...b.affiliations.map((aff, i) => new Paragraph({
      spacing: double,
      children: [new TextRun({ text: String(i + 1), superScript: true }), new TextRun(` ${aff}`)],
    })),
  ], 1417);
}

export function buildAppendix(people: Profile[], collective: string) {
  const rows = buildInvestigators(people);
  return pack([
    new Paragraph({ alignment: AlignmentType.JUSTIFIED, children: [new TextRun({ text: `Supplemental Appendix. ${collective ? `${collective} - ` : ""}List of Investigators (in alphabetical order)`, bold: true })] }),
    new Paragraph({ children: [] }),
    ...rows.map((r) => new Paragraph({ children: [new TextRun({ text: r.name, bold: true }), new TextRun(r.detail)] })),
  ], 1411);
}

export function buildCoiDoc(people: Profile[]) {
  const c = buildConflicts(people);
  const p = (children: TextRun[]) => new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: double, children });
  return pack([
    p([new TextRun({ text: "CONFLICT OF INTEREST (IN ALPHABETIC ORDER)", bold: true })]),
    ...c.statements.map((s) => p([new TextRun(s)])),
    ...(c.closing ? [p([new TextRun(c.closing)])] : []),
    ...(c.unknown.length ? [p([new TextRun({ text: `[TO BE COMPLETED - disclosure not received from: ${c.unknown.join(", ")}]`, highlight: "yellow" })])] : []),
  ], 1417);
}
