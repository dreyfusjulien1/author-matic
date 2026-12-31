import ExcelJS from "exceljs";

/** Colonnes du modèle : titre, largeur, et l'aide affichée au survol du titre dans Excel. */
export const TEMPLATE: [string, number, string][] = [
  ["Nom", 22, "Obligatoire."], ["Prénom", 18, "Conseillé."], ["Diplômes", 14, "Exemple : MD, PhD"],
  ["Email", 32, "Conseillé : c'est le plus sûr pour reconnaître une personne déjà sur le site."],
  ["Centre", 26, "Le nom court de l'hôpital."], ["Pays", 16, "En français ou en anglais."],
  ["Affiliation", 60, "En anglais, comme dans l'article. Plusieurs affiliations : une par ligne dans la case (Alt + Entrée)."],
  ["Conflits d'intérêts", 50, "« Aucun », ou par exemple : Consultant pour Abbott. Case vide : non renseigné."], ["ORCID", 24, "Facultatif."],
];
export async function buildTemplate(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet("À remplir", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = TEMPLATE.map(([header, width]) => ({ header, width, style: { alignment: { vertical: "top", wrapText: true } } }));
  ws.getRow(1).eachCell((c, i) => { c.note = TEMPLATE[i - 1][2]; c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2348C7" } }; });
  return Buffer.from(await wb.xlsx.writeBuffer());
}
