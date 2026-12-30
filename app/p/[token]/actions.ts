"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { q, tx } from "@/lib/db.ts";
import { fold, validEmails } from "@/lib/names.ts";
import { baseUrl, IN_STUDY, resolveToken, studyAuthor } from "@/lib/portal.ts";
import { saveProfile } from "@/lib/save.ts";
import { findOrcidsQuietly } from "@/lib/orcid-fill.ts";
import { currentAuthor, findLink, forget, LINK_DAYS, newLink, remember, tooManyMails } from "@/lib/access.ts";
import { langOf } from "@/lib/langs.ts";
import { linkMail, maskEmail } from "@/lib/mail.ts";
import { sendMail } from "@/lib/send.ts";
import { getAuthor } from "@/lib/repo.ts";
import { cleanProfile, cleanSupport } from "@/lib/validate.ts";

export type Hit = { id: string; name: string; place: string };

/** Les noms ne sont renvoyés qu'à partir de deux lettres, jamais la liste entière. Lien d'une étude : ses auteurs seulement. */
export async function searchAuthors(token: string, query: string): Promise<Hit[]> {
  const scope = await resolveToken(token);
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!scope || words.join("").length < 2) return [];
  const rows = await q<{ id: string; first_name: string; last_name: string; center: string; country: string }>(
    `select id, first_name, last_name, center, country from authors where not archived
     and ($1::text is null or id::text in (select author_id::text from study_authors where study_id::text=$1 and ${IN_STUDY})) order by last_name`, [scope.study?.id ?? null]);
  return rows
    .filter((r) => { const name = fold(`${r.first_name} ${r.last_name}`); return words.every((w) => name.includes(w)); })
    .slice(0, 6)
    .map((r) => ({ id: r.id, name: `${r.first_name} ${r.last_name}`, place: [r.center, r.country].filter(Boolean).join(", ") }));
}

export type LinkAnswer = { state: "sent"; to: string[] } | { state: "noemail" | "wait" | "failed" };
/** Envoie son lien personnel à l'auteur, uniquement aux adresses déjà présentes dans sa fiche. */
export async function requestLink(token: string, authorId: string): Promise<LinkAnswer> {
  const scope = await resolveToken(token), a = scope ? await getAuthor(authorId) : undefined;
  if (!scope || !a || a.archived || (scope.study && !(await studyAuthor(scope.study.id, a.id)))) return { state: "failed" };
  const to = validEmails(a.emails);
  if (!to.length) return { state: "noemail" };
  if (await tooManyMails(a.id)) return { state: "wait" };
  const link = `${await baseUrl()}/a/${await newLink(a.id, scope.study?.id ?? null)}`;
  const ok = await sendMail({ to, ...linkMail({ first: a.first_name, last: a.last_name, rank: a.title, title: scope.study?.title ?? "", collective: scope.study?.collective ?? "", link, days: LINK_DAYS }, langOf(a.country)) });
  return ok ? { state: "sent", to: to.map(maskEmail) } : { state: "failed" };
}
export const leave = async () => { await forget(); };

export async function submitPortal(
  token: string, authorId: string | null, input: unknown, supportInput: unknown,
): Promise<{ ok: boolean; id?: string; expired?: boolean }> {
  const scope = await resolveToken(token);
  if (!scope) return { ok: false };
  // Chacun n'enregistre que sa fiche. Sans fiche, seul le lien général permet d'en créer une.
  if (authorId ? authorId !== (await currentAuthor()) : !!scope.study) return { ok: false, expired: true };
  try {
    const profile = cleanProfile(input);
    if (profile.coi === "unknown") return { ok: false };
    const support = cleanSupport(supportInput);
    const out = await tx(async (t) => {
      if (authorId && !(await q("select 1 from authors where id=$1 and not archived", [authorId], t)).length) throw new Error("Fiche introuvable");
      if (scope.study && !(authorId && (await studyAuthor(scope.study.id, authorId, t)))) throw new Error("Personne absente de l'étude");
      const id = await saveProfile(t, authorId, profile, { source: "author", verified: true, needsReview: !authorId });
      if (scope.study) await q("update study_authors set status='confirmed', responded_at=now(), via='author', support=$3::text::jsonb, snapshot=$4::text::jsonb where study_id=$1 and author_id=$2",
        [scope.study.id, id, JSON.stringify(support), JSON.stringify(profile)], t);
      return { id };
    });
    if (!authorId) { const made = await newLink(out.id, null); await remember(made, (await findLink(made))!.until); }
    after(() => findOrcidsQuietly(out.id));
    revalidatePath("/", "layout");
    return { ok: true, ...out };
  } catch (e) {
    console.error(e);
    return { ok: false };
  }
}

export async function declineStudy(token: string, authorId: string): Promise<boolean> {
  const scope = await resolveToken(token);
  if (!scope?.study || authorId !== (await currentAuthor())) return false;
  const rows = await q(`update study_authors set status='declined', responded_at=now(), via='author', snapshot=null where study_id=$1 and author_id=$2 and ${IN_STUDY} returning author_id`, [scope.study.id, authorId]);
  revalidatePath("/", "layout");
  return rows.length > 0;
}
