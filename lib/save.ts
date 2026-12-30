import { q, type Tx } from "./db.ts";
import { linksKey } from "./coi.ts";
import { validEmails } from "./names.ts";
import { toProfile, type Author, type Profile } from "./types.ts";

const LABELS: [keyof Profile, string][] = [
  ["first_name", "nom"], ["last_name", "nom"], ["title", "titres"], ["degrees", "titres"], ["emails", "email"], ["country", "pays"],
  ["center", "centre"], ["group_type", "type de population"], ["affiliations", "affiliations"],
  ["coi", "liens d'intérêt"], ["interests", "liens d'intérêt"], ["coi_statement", "liens d'intérêt"], ["orcid", "ORCID"],
];
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const canon = (p: Profile) => ({ ...p, orcid: p.orcid ?? "", interests: linksKey(p.interests) });

export function diffLabels(before: Profile, after: Profile): string[] {
  const a = canon(before), b = canon(after);
  return [...new Set(LABELS.filter(([k]) => !eq(a[k], b[k])).map(([, l]) => l))];
}

/** La fiche a changé depuis son ouverture : on n'écrase pas le travail de l'autre. */
export class Stale extends Error {}

/** Enregistre une fiche et garde la version précédente dans l'historique. */
export async function saveProfile(
  t: Tx, id: string | null, next: Profile,
  opt: { source: "author" | "admin"; verified: boolean; needsReview?: boolean; summary?: string; actor?: string; seen?: string; registries?: string[] },
): Promise<string> {
  const prev = id ? (await q<Author>("select * from authors where id=$1 for update", [id], t))[0] : undefined;
  if (id && !prev) throw new Error("Fiche introuvable");
  if (prev && opt.seen && opt.seen !== prev.updated_at) throw new Stale();
  const before = prev ? toProfile(prev) : null;

  // Une page ouverte ou une version enregistrée avant l'ajout de l'ORCID n'en dit rien : on garde celui de la fiche.
  next = { ...next, orcid: next.orcid ?? prev?.orcid ?? "" };
  // Une phrase rédigée à la main ne survit pas à un changement des liens d'intérêt.
  if (before && next.coi_statement && next.coi_statement === before.coi_statement) {
    const links = (p: Profile) => ({ c: p.coi, i: canon(p).interests });
    if (!eq(links(before), links(next))) next = { ...next, coi_statement: "" };
  }
  const changed = before ? diffLabels(before, next) : [];
  const values = [
    next.title, next.first_name, next.last_name, next.degrees, next.emails, next.country, next.center, next.group_type,
    JSON.stringify(next.affiliations), next.coi, JSON.stringify(next.interests), next.coi_statement, next.orcid,
  ];
  let key = id;
  if (prev) {
    await q(
      `update authors set title=$1, first_name=$2, last_name=$3, degrees=$4, emails=$5, country=$6, center=$7, group_type=$8,
       affiliations=$9::text::jsonb, coi=$10, interests=$11::text::jsonb, coi_statement=$12, orcid=$13,
       orcid_auto=orcid_auto and orcid=$13 and not $16, orcid_checked=case when $13='' and orcid<>'' then coalesce(orcid_checked, now()) when $13='' and (first_name<>$2 or last_name<>$3) then null else orcid_checked end,
       center_raw=case when center=$7 and group_type is not distinct from $8 then center_raw else '' end,
       updated_at=case when $14 then now() else updated_at end where id=$15`,
      [...values, changed.length > 0, id, opt.verified], t);
  } else {
    [{ id: key }] = await q<{ id: string }>(
      `insert into authors (title, first_name, last_name, degrees, emails, country, center, group_type, affiliations, coi, interests, coi_statement, orcid, needs_review, registries)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9::text::jsonb,$10,$11::text::jsonb,$12,$13,$14,$15::text::jsonb) returning id`,
      [...values, !!opt.needsReview, JSON.stringify(opt.registries ?? [])], t);
  }
  // Adresse corrigée par l'administrateur : les liens déjà partis à l'ancienne ne doivent plus ouvrir la fiche.
  if (before && opt.source === "admin" && !eq(validEmails(before.emails), validEmails(next.emails))) await q("delete from author_links where author_id=$1", [key], t);
  if (opt.verified) await q("update authors set verified_at=now(), verified_by=$2, note='' where id=$1", [key, opt.source === "author" ? "author" : opt.actor || "admin"], t);
  if (!before || changed.length || opt.verified) {
    const summary = opt.summary ?? (!before ? "Fiche créée" : changed.length ? `Modifié : ${changed.join(", ")}` : "Confirmé sans changement");
    await q("insert into changes (author_id, source, summary, before, after, actor) values ($1,$2,$3,$4::text::jsonb,$5::text::jsonb,$6)",
      [key, opt.source, summary, before && JSON.stringify(before), JSON.stringify(next), opt.actor ?? ""], t);
  }
  return key!;
}
