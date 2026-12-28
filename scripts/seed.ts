/** Import initial : Excel des investigateurs + auteurs, ordre et conflits d'intérêts des deux manuscrits. */
import { readFile, readdir } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { q, tx, getDb } from "../lib/db.ts";
import { norm, fullName } from "../lib/names.ts";
import type { Interest, Profile } from "../lib/types.ts";
import { MAIL_BODY, MAIL_SUBJECT } from "../lib/mail.ts";

const files = await readdir(".");
const find = (re: RegExp) => files.find((f) => re.test(f)) ?? (() => { throw new Error(`Fichier introuvable : ${re}`); })();

if ((await q("select 1 from authors limit 1")).length) {
  console.log("La base contient déjà des collaborateurs : import ignoré.");
  process.exit(0);
}

const cell = (v: ExcelJS.CellValue): string => {
  if (v == null) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("").trim();
    if ("text" in v) return cell(v.text as ExcelJS.CellValue);
    if ("result" in v) return cell(v.result as ExcelJS.CellValue);
  }
  return String(v).trim();
};

const KEEP = new Set(["CHU", "CCN", "ICP", "CVC", "USA", "NRW"]);
/** Un même centre écrit de deux façons dans l'Excel. */
const SAME: Record<string, string> = { Bichat: "Paris Bichat", "CVC Frankfurt": "Frankfurt CVC", Mayo: "Mayo Clinic" };
function cleanCenter(raw: string) {
  const name = raw
    .replace(/\(.*?\)/g, "")
    .replace(/\b(MEDICAL(?! CENTER)|MED|SURGICAL|SURGERY|TRANS?CATHETER|TRANCATHETER)\b/g, "")
    .replace(/,/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^(.+?)( and | AND )\1$/i, "$1").replace(/(\s+and)+\s*$/i, "")
    .split(" ").map((w) => (KEEP.has(w) ? w : w !== w.toUpperCase() ? w
      : /^(DE|LA|AND|Y)$/.test(w) ? w.toLowerCase() : w.toLowerCase().replace(/(^|-)\p{L}/gu, (c) => c.toUpperCase())))
    .join(" ").trim();
  return SAME[name] ?? name;
}
const cleanCountry = (s: string) =>
  s.split(" ").map((w) => (w === "USA" || w === "and" ? w : w.charAt(0) + w.slice(1).toLowerCase())).join(" ");
const splitAff = (s: string) =>
  s.split(/;\s+|\.\s+(?=\d\))/).map((x) => x.replace(/^\s*\d\)\s*/, "").replace(/\s+/g, " ").replace(/\.$/, "").trim()).filter(Boolean);

function splitName(sortName: string, display: string) {
  const words = sortName.split(" ");
  // Le nombre de prénoms vient de la colonne de tri, l'orthographe vient de la colonne « nom et titres ».
  const firstCount = words.length - words.findIndex((w) => /\p{Ll}/u.test(w));
  const [name, ...deg] = display.replace(/(?<!,) MSc$/, ", MSc").split(",").map((x) => x.trim());
  const fixed = name.split(" ").map((w) => (w.length > 2 && w === w.toUpperCase() ? w[0] + w.slice(1).toLowerCase() : w)).join(" ");
  const parts = fixed.split(" ");
  return { first_name: parts.slice(0, firstCount).join(" "), last_name: parts.slice(firstCount).join(" "), degrees: deg.join(", ").replace(/,(?=\S)/g, ", ") };
}

// --- Manuscrits
const NS = /<w:p[ >].*?<\/w:p>/gs;
async function paragraphs(file: string) {
  const xml = await (await JSZip.loadAsync(await readFile(file))).file("word/document.xml")!.async("string");
  return (xml.match(NS) ?? []).map((p) =>
    [...p.matchAll(/<w:r[ >].*?<\/w:r>/gs)].map(([r]) => {
      const t = [...r.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("")
        .replaceAll("&amp;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">");
      return t && r.includes('w:val="superscript"') ? `^${t}^` : t;
    }).join("").replaceAll("^^", "").trim()).filter(Boolean);
}
async function manuscript(file: string) {
  const ps = await paragraphs(file);
  const i = ps.findIndex((p) => p.includes("for the TRIGISTRY investigators"));
  const affs = new Map(ps.slice(i + 1).map((p) => p.match(/^\^(\d+)\^\s*(.+)$/)).filter((m) => !!m).map((m) => [m[1], m[2].trim()]));
  const authors = ps[i].replace(/ for the TRIGISTRY.*/, "").split(";").map((s) => {
    const [, name, deg, nums] = s.trim().match(/^([^,^]+)(?:,\s*([^^]*))?(?:\^([\d,]+)\^)?$/)!;
    return { name: name.trim(), degrees: (deg ?? "").trim(), affs: (nums ?? "").split(",").filter(Boolean).map((n) => affs.get(n)!) };
  });
  return { title: ps.slice(0, i).join(" ").replace(/\s+:/g, ":").trim(), authors, ps };
}
const hf = await manuscript(find(/^Heart Failure and Survival.*\.docx$/));
const anaemia = await manuscript(find(/^TRIGISTRY Anaemia.*\.docx$/));

// --- Conflits d'intérêts publiés dans le papier Heart Failure
const interests = new Map<string, Interest[]>();
for (const line of (await readFile("data/coi-heart-failure.txt", "utf8")).split("\n")) {
  if (!line.trim() || line.startsWith("#")) continue;
  const [name, ...parts] = line.trim().split("|");
  interests.set(norm(name), parts.flatMap((p) => {
    const at = p.indexOf(":");
    return p.slice(0, at).split(",").flatMap((c) => p.slice(at + 1).split(";").map((entity): Interest => ({
      entity: entity.trim(), category: parseInt(c), recipient: c.endsWith("i") ? "institution" : c.endsWith("m") ? "me" : "", comment: "",
    })));
  }));
}
const from = hf.ps.findIndex((p) => p.startsWith("CONFLICT OF INTEREST"));
const statements = hf.ps.slice(from + 1, hf.ps.findIndex((p) => p.startsWith("All other authors")));
const statementFor = (p: Pick<Profile, "first_name" | "last_name">) =>
  statements.find((s) => s.startsWith(p.first_name.split(" ")[0]) && norm(s.split(/ received| has /)[0]).endsWith(norm(p.last_name))) ?? "";
if (statements.length !== interests.size) throw new Error(`${statements.length} déclarations, ${interests.size} structurées`);

// --- Excel
type Row = Profile & { center_raw: string; note: string };
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(find(/^TRIGISTRY - list.*\.xlsx$/));
const people: Row[] = [];
wb.worksheets[0].eachRow((r, n) => {
  const v = (i: number) => cell(r.getCell(i).value);
  if (n === 1 || !v(6)) return;
  people.push({
    ...splitName(v(5), v(6)), title: v(4), emails: v(7), country: cleanCountry(v(1)), center: cleanCenter(v(2)), center_raw: v(2),
    group_type: v(3) ? Number(v(3)) : null, affiliations: [...splitAff(v(8)), ...splitAff(v(9))],
    coi: "unknown", interests: [], coi_statement: "", note: "",
  });
});

const known = new Map(people.map((p) => [norm(fullName(p)), p]));
for (const [label, m] of [["Anaemia", anaemia], ["Heart Failure", hf]] as const) {
  for (const a of m.authors) {
    let p = known.get(norm(a.name));
    if (!p) {
      const [first, ...last] = a.name.split(" ");
      p = { title: "Dr", first_name: first, last_name: last.join(" "), degrees: a.degrees, emails: "", country: "France", center: "Saint-Denis CCN", center_raw: "",
        group_type: null, affiliations: a.affs, coi: "unknown", interests: [], coi_statement: "", note: `Absent de l'Excel, ajouté depuis le papier ${label}` };
      people.push(p); known.set(norm(a.name), p);
      console.log("Ajouté :", a.name);
    } else if (a.degrees && p.degrees && a.degrees !== p.degrees) p.note = `Titres : « ${p.degrees} » dans l'Excel, « ${a.degrees} » dans le papier ${label}`;
  }
}
for (const a of hf.authors) {
  const p = known.get(norm(a.name))!;
  const rows = interests.get(norm(a.name));
  p.coi = rows ? "some" : "none";
  p.interests = rows ?? [];
  p.coi_statement = rows ? statementFor(p) : "";
  if (rows && !p.coi_statement) throw new Error(`Déclaration introuvable : ${a.name}`);
}

await tx(async (t) => {
  const ids = new Map<string, string>();
  for (const p of people) {
    const { note, center_raw, ...profile } = p;
    const [{ id }] = await q<{ id: string }>(
      `insert into authors (title, first_name, last_name, degrees, emails, country, center, center_raw, group_type, affiliations, coi, interests, coi_statement, note)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::text::jsonb,$11,$12::text::jsonb,$13,$14) returning id`,
      [p.title, p.first_name, p.last_name, p.degrees, p.emails, p.country, p.center, center_raw, p.group_type,
        JSON.stringify(p.affiliations), p.coi, JSON.stringify(p.interests), p.coi_statement, note], t);
    ids.set(norm(fullName(p)), id);
    await q(`insert into changes (author_id, source, summary, after) values ($1,'import',$2,$3::text::jsonb)`,
      [id, "Import du fichier Excel et des manuscrits", JSON.stringify(profile)], t);
  }
  for (const m of [anaemia, hf]) {
    const [{ id }] = await q<{ id: string }>(
      `insert into studies (token, title, collective, mail_subject, mail_body) values ($1,$2,'TRIGISTRY',$3,$4) returning id`,
      [randomBytes(12).toString("base64url"), m.title, MAIL_SUBJECT, MAIL_BODY], t);
    for (const [i, a] of m.authors.entries())
      await q(`insert into study_authors (study_id, author_id, position) values ($1,$2,$3)`, [id, ids.get(norm(a.name)), i], t);
  }
});
console.log(`${people.length} collaborateurs, 2 études (${hf.authors.length} et ${anaemia.authors.length} auteurs), ${interests.size} déclarations importées.`);
await (await getDb()).close();
