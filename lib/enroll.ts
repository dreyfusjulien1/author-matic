import { q, type Tx } from "./db.ts";
import { registriesIn } from "./registries.ts";

/** Un collaborateur peut être dans plusieurs registres : ajouter l'un ne retire jamais l'autre. */
export const enroll = (registry: string, ids: string[], t?: Tx) =>
  q("update authors set registries = registries || to_jsonb($1::text) where id=any($2::uuid[]) and not registries ? $1", [registry, ids], t);

/**
 * Être auteur d'une étude d'un registre, c'est en être collaborateur. Sans `ids` : tous les auteurs de l'étude.
 * Les refus et les demandes pas encore acceptées ne comptent pas. Une étude qui cite deux registres ne permet pas de choisir.
 */
export async function enrollFromStudy(study: string, ids: string[] | null, t?: Tx) {
  const [s] = await q<{ collective: string }>("select collective from studies where id=$1", [study], t);
  const [registry, other] = registriesIn(s?.collective ?? "");
  if (!registry || other) return;
  const rows = await q<{ author_id: string }>("select author_id from study_authors where study_id=$1 and status in ('pending','confirmed') and ($2::uuid[] is null or author_id=any($2::uuid[]))", [study, ids], t);
  await enroll(registry, rows.map((r) => r.author_id), t);
}
