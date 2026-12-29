import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { q } from "./db.ts";

/** Lien personnel : seule son empreinte est gardée. Il ouvre une seule fiche, celle de l'auteur, pendant 30 jours. */
export const LINK_DAYS = 30;
const COOKIE = "am_author";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export async function newLink(authorId: string, studyId: string | null): Promise<string> {
  const token = randomBytes(24).toString("base64url");
  await q("delete from author_links where until < now() - interval '90 days'");
  await q(`insert into author_links (token, author_id, study_id, until) values ($1,$2,$3,now() + interval '${LINK_DAYS} days')`, [sha(token), authorId, studyId]);
  return token;
}
type Link = { author_id: string; study_id: string | null; until: string; live: boolean };
export const findLink = async (token: string): Promise<Link | undefined> =>
  token.length < 20 ? undefined : (await q<Link>(
    "select l.author_id, l.study_id, l.until, l.until>now() and not a.archived as live from author_links l join authors a on a.id=l.author_id where l.token=$1", [sha(token)]))[0];

// --- L'appareil reste reconnu jusqu'à la fin du lien.
const OPTIONS = { httpOnly: true, sameSite: "lax", path: "/p", secure: !!process.env.VERCEL } as const;
export const remember = async (token: string, until: string) => (await cookies()).set(COOKIE, token, { ...OPTIONS, expires: new Date(until) });
export const forget = async () => (await cookies()).set(COOKIE, "", { ...OPTIONS, maxAge: 0 });
/** L'auteur reconnu sur cet appareil, ou rien. */
export async function currentAuthor(): Promise<string | null> {
  const link = await findLink((await cookies()).get(COOKIE)?.value ?? "");
  return link?.live ? link.author_id : null;
}

/** Compte un essai ; vrai si la limite est dépassée sur la durée donnée. */
async function over(key: string, max: number, minutes: number) {
  const [{ count }] = await q<{ count: number }>(
    `insert into attempts as a (key, count, until) values ($1, 1, now() + $2::int * interval '1 minute')
     on conflict (key) do update set count=case when a.until<now() then 1 else a.count+1 end,
       until=case when a.until<now() then excluded.until else a.until end returning count`, [sha(key), minutes]);
  return count > max;
}
/** Évite qu'on inonde un auteur d'emails, et que le quota gratuit de Gmail (environ 500 par jour) soit épuisé. */
export async function tooManyMails(authorId: string) {
  const ip = ((await headers()).get("x-forwarded-for") ?? "local").split(",")[0].trim();
  return (await over(`mail auteur ${authorId}`, 3, 15)) || (await over(`mail ip ${ip}`, 30, 15)) || (await over("mail jour", 400, 1440));
}
