import { q } from "./db.ts";
import type { Author, Change, Study, StudyAuthor } from "./types.ts";

export const getAuthors = () => q<Author>("select * from authors where not archived");
export const getAuthor = async (id: string) =>
  /^[0-9a-f-]{36}$/i.test(id) ? (await q<Author>("select * from authors where id=$1", [id]))[0] : undefined;

export const getStudies = () => q<Study>("select * from studies order by state, created_at desc");
export const getStudy = async (id: string) =>
  /^[0-9a-f-]{36}$/i.test(id) ? (await q<Study>("select * from studies where id=$1", [id]))[0] : undefined;
/** Une personne refusée par l'administrateur n'apparaît plus dans l'étude. La ligne reste en base, et « Ajouter ou retirer » permet de la remettre. */
export const KEPT = "not (status='declined' and via='admin')";
export const getStudyAuthors = (id: string) =>
  q<StudyAuthor>(`select * from study_authors where study_id=$1 and ${KEPT} order by position`, [id]);
export const getAllStudyAuthors = () =>
  q<StudyAuthor>(`select study_id, author_id, position, status, responded_at, via from study_authors where ${KEPT}`);

export const getChanges = (authorId: string) =>
  q<Change>("select * from changes where author_id=$1 order by at desc limit 50", [authorId]);

export async function getSetting(key: string): Promise<string | null> {
  return (await q<{ value: string }>("select value from settings where key=$1", [key]))[0]?.value ?? null;
}
/** Crée la valeur si elle manque ; deux premières visites simultanées reçoivent la même. */
export async function ensureSetting(key: string, make: () => string): Promise<string> {
  const now = await getSetting(key);
  if (now) return now;
  await q("insert into settings (key, value) values ($1,$2) on conflict (key) do nothing", [key, make()]);
  return (await getSetting(key))!;
}
export const setSetting = (key: string, value: string) =>
  q("insert into settings (key, value) values ($1,$2) on conflict (key) do update set value=excluded.value", [key, value]);
