import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { q, type Tx } from "./db.ts";
import { ensureSetting, getSetting } from "./repo.ts";
import type { Study, StudyAuthor } from "./types.ts";

export const portalToken = () => ensureSetting("portal_token", () => randomBytes(12).toString("base64url"));
export async function baseUrl() {
  const set = await getSetting("public_url");
  if (set) return set;
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
}
/** Un lien donne accès soit à la base (mise à jour de fiche), soit à une étude précise. */
export async function resolveToken(token: string): Promise<{ study: Study | null } | null> {
  if (token.length < 10) return null;
  if (token === (await getSetting("portal_token"))) return { study: null };
  const [study] = await q<Study>("select * from studies where token=$1 and state='active'", [token]);
  return study ? { study } : null;
}
/** Le lien d'une étude ne sert qu'à ses auteurs : ni personne hors liste, ni demande en attente, ni refus décidé par l'administrateur. */
export const IN_STUDY = "status<>'requested' and not (status='declined' and via='admin')";
export const studyAuthor = async (studyId: string, authorId: string, t?: Tx): Promise<StudyAuthor | undefined> =>
  (await q<StudyAuthor>(`select * from study_authors where study_id=$1 and author_id=$2 and ${IN_STUDY}`, [studyId, authorId], t))[0];
