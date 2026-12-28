import { readFile } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import type { Element as XElement, Document as XDocument } from "@xmldom/xmldom";
import type { Profile, Support } from "../types.ts";
import { icmjeRows } from "../coi.ts";
import { fullName } from "../names.ts";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const W14 = "http://schemas.microsoft.com/office/word/2010/wordml";

let template: Promise<Buffer> | undefined;
const loadTemplate = () => (template ??= readFile(path.join(process.cwd(), "templates", "icmje.docx")));

const all = (n: XElement | XDocument, tag: string, ns = W) => Array.from(n.getElementsByTagNameNS(ns, tag)) as XElement[];
const kids = (n: XElement, tag: string) =>
  Array.from(n.childNodes).filter((c) => (c as XElement).localName === tag && (c as XElement).namespaceURI === W) as XElement[];

function setText(doc: XDocument, p: XElement, text: string) {
  for (const r of kids(p, "r")) p.removeChild(r);
  const r = doc.createElementNS(W, "w:r");
  const t = doc.createElementNS(W, "w:t");
  t.setAttribute("xml:space", "preserve");
  t.appendChild(doc.createTextNode(text));
  r.appendChild(t);
  p.appendChild(r);
}

function check(sdt: XElement, on: boolean) {
  all(sdt, "checked", W14)[0].setAttributeNS(W14, "w14:val", on ? "1" : "0");
  all(sdt, "t")[0].textContent = on ? "☒" : "☐";
}

export type IcmjeInput = {
  profile: Profile;
  support: Support[];
  manuscript: string;
  number: string;
  /** Date de certification par l'auteur. Absente = formulaire non certifié, à signer. */
  certifiedAt: string | null;
};

export async function buildIcmje(input: IcmjeInput): Promise<Buffer> {
  const zip = await JSZip.loadAsync(await loadTemplate());
  const doc = new DOMParser().parseFromString(await zip.file("word/document.xml")!.async("string"), "text/xml");
  const sdts = all(doc, "sdt");
  const boxes = sdts.filter((s) => all(s, "checkbox", W14).length);
  const fields = sdts.filter((s) => !all(s, "checkbox", W14).length);
  if (fields.length !== 4 || boxes.length !== 14) throw new Error("Modèle ICMJE inattendu : 4 champs et 14 cases attendus.");

  const day = input.certifiedAt ? new Date(input.certifiedAt) : null;
  const values = [
    day ? new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Paris" }).format(day) : "",
    fullName(input.profile), input.manuscript, input.number,
  ];
  fields.forEach((sdt, i) => {
    const date = all(sdt, "date")[0];
    if (date) {
      if (day) date.setAttributeNS(W, "w:fullDate", day.toISOString().slice(0, 10) + "T00:00:00Z");
      else date.removeAttributeNS(W, "fullDate");
    }
    if (!values[i]) return;
    for (const h of all(sdt, "showingPlcHdr")) h.parentNode!.removeChild(h);
    setText(doc, all(sdt, "p")[0], values[i]);
  });

  // Case « None » et tableau des entités de chaque rubrique 1 à 13.
  const known = input.profile.coi !== "unknown";
  boxes.slice(0, 13).forEach((box, i) => {
    const item = i + 1;
    const rows = icmjeRows(item, input.profile, input.support);
    check(box, !rows.length && (item === 1 ? !!input.certifiedAt : known));
    if (!rows.length) return;
    let noneTable = box.parentNode as XElement;
    while (noneTable.localName !== "tbl") noneTable = noneTable.parentNode as XElement;
    const table = kids(noneTable.parentNode as XElement, "tbl")[1];
    let trs = kids(table, "tr");
    // La première et la dernière ligne portent les balises de permission : on duplique une ligne du milieu.
    while (trs.length < rows.length) {
      table.insertBefore(trs[1].cloneNode(true), trs[2]);
      trs = kids(table, "tr");
    }
    rows.forEach((row, r) => kids(trs[r], "tc").forEach((tc, c) => row[c] && setText(doc, kids(tc, "p")[0], row[c])));
  });
  check(boxes[13], !!input.certifiedAt);

  zip.file("word/document.xml", new XMLSerializer().serializeToString(doc));
  // Vignette d'aperçu du modèle : elle montrerait un formulaire vide.
  zip.remove("docProps/thumbnail.emf");
  const rels = await zip.file("_rels/.rels")!.async("string");
  zip.file("_rels/.rels", rels.replace(/<Relationship [^>]*thumbnail[^>]*\/>/, ""));
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
