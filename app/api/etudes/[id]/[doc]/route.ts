import JSZip from "jszip";
import { isAdmin } from "@/lib/auth.ts";
import { getAuthors, getStudy, getStudyAuthors } from "@/lib/repo.ts";
import { q } from "@/lib/db.ts";
import { buildAppendix, buildCoiDoc, buildTitlePage } from "@/lib/docs/word.ts";
import { buildExcel } from "@/lib/docs/excel.ts";
import { buildIcmje } from "@/lib/docs/icmje.ts";
import { fold, validEmails } from "@/lib/names.ts";
import { inRegistries } from "@/lib/registries.ts";
import type { Author, Study, StudyAuthor } from "@/lib/types.ts";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
type Row = StudyAuthor & { author: Author };

const slug = (s: string) => fold(s).replace(/[^a-z0-9]+/g, " ").trim().split(" ").slice(0, 8).join("-");
const send = (body: Buffer | string, type: string, name: string) =>
  // Envoi en flux : Vercel refuse les réponses d'un seul bloc au-delà de 4,5 Mo.
  new Response(typeof body === "string" ? body : new Blob([new Uint8Array(body)]).stream(), {
    headers: { "content-type": type, "content-disposition": `attachment; filename="${name.replace(/[^\x20-\x7e]/g, "")}"; filename*=UTF-8''${encodeURIComponent(name)}`, "cache-control": "no-store" },
  });

const icmje = (s: Study, r: Row) => {
  // Certifié par l'auteur : on imprime exactement ce qu'il a validé. Sinon, fiche actuelle, non signée.
  const certified = r.via === "author" && r.status === "confirmed" && r.snapshot;
  return buildIcmje({
    profile: certified ? r.snapshot! : r.author, support: certified ? r.support : [],
    manuscript: s.title, number: s.manuscript_number, certifiedAt: certified ? r.responded_at : null,
  });
};
const icmjeName = (r: Row) => `ICMJE - ${r.author.last_name} ${r.author.first_name}.docx`;

export async function GET(req: Request, ctx: { params: Promise<{ id: string; doc: string }> }) {
  if (!(await isAdmin())) return new Response("Connexion requise", { status: 401 });
  const { id, doc } = await ctx.params;
  const url = new URL(req.url);
  const study = await getStudy(id);
  if (!study) return new Response("Étude introuvable", { status: 404 });

  const people = new Map((await q<Author>("select a.* from authors a join study_authors s on s.author_id=a.id where s.study_id=$1", [id])).map((a) => [a.id, a]));
  const rows: Row[] = (await getStudyAuthors(id)).map((r) => ({ ...r, author: people.get(r.author_id)! }));
  const only = url.searchParams.get("reponses") === "confirmes";
  const list = rows.filter((r) => (only ? r.status === "confirmed" : r.status === "confirmed" || r.status === "pending"));
  const authors = list.map((r) => r.author);
  const name = slug(study.title);

  const appendix = async () => buildAppendix(url.searchParams.get("annexe") === "etude" ? authors : inRegistries(await getAuthors(), study.collective), study.collective);
  const excel = () => buildExcel(rows.filter((r) => r.status !== "declined").map((r) => ({ author: r.author, status: r.status, responded_at: r.responded_at })), true);
  const emails = () => authors.flatMap((a) => validEmails(a.emails)).join("; ");

  switch (doc) {
    case "titre": return send(await buildTitlePage(study.title, authors, study.collective), DOCX, `Title page - ${name}.docx`);
    case "annexe": return send(await appendix(), DOCX, `Supplementary appendix - ${name}.docx`);
    case "conflits": return send(await buildCoiDoc(authors), DOCX, `Conflicts of interest - ${name}.docx`);
    case "excel": return send(await excel(), XLSX, `Authors - ${name}.xlsx`);
    case "icmje": {
      const one = url.searchParams.get("auteur");
      if (one) {
        const r = rows.find((x) => x.author_id === one);
        return r ? send(await icmje(study, r), DOCX, icmjeName(r)) : new Response("Auteur introuvable", { status: 404 });
      }
      const zip = new JSZip();
      for (const r of list) zip.file(icmjeName(r), await icmje(study, r));
      return send(await zip.generateAsync({ type: "nodebuffer" }), "application/zip", `ICMJE - ${name}.zip`);
    }
    case "tout": {
      const zip = new JSZip();
      zip.file("1 Title page.docx", await buildTitlePage(study.title, authors, study.collective));
      zip.file("2 Conflicts of interest.docx", await buildCoiDoc(authors));
      zip.file("3 Supplementary appendix.docx", await appendix());
      zip.file("4 Authors.xlsx", await excel());
      zip.file("5 Emails.txt", emails());
      for (const r of list) zip.file(`ICMJE/${icmjeName(r)}`, await icmje(study, r));
      return send(await zip.generateAsync({ type: "nodebuffer" }), "application/zip", `${name}.zip`);
    }
  }
  return new Response("Document inconnu", { status: 404 });
}
