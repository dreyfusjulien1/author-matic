import { q, tx } from "./db.ts";
import { orcidQuery, pickOrcid, type Found } from "./orcid.ts";
import { toProfile, type Author } from "./types.ts";

/** Répertoire public ORCID : gratuit, sans compte. Seuls le prénom et le nom y sont envoyés. */
async function search(a: Author): Promise<{ list: Found[]; total: number }> {
  const query = orcidQuery(a);
  if (!query) return { list: [], total: 0 };
  const res = await fetch(`https://pub.orcid.org/v3.0/expanded-search/?${new URLSearchParams({ q: query, rows: "50" })}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000), cache: "no-store" });
  if (!res.ok) throw new Error(`ORCID ne répond pas (${res.status})`);
  const out = (await res.json()) as { "expanded-result": Found[] | null; "num-found": number };
  return { list: out["expanded-result"] ?? [], total: out["num-found"] };
}

/** Une seule recherche par fiche : un ORCID retiré à la main ne revient donc jamais tout seul. */
async function fill(a: Author) {
  const { list, total } = await search(a), { sure, hints } = pickOrcid(a, list, total);
  await tx(async (t) => {
    const [now] = await q<Author>("select * from authors where id=$1 and orcid='' and orcid_checked is null for update", [a.id], t);
    if (!now) return;
    await q("update authors set orcid=$2, orcid_auto=$2<>'', orcid_checked=now(), orcid_hints=$3::text::jsonb, updated_at=case when $2<>'' then now() else updated_at end where id=$1", [a.id, sure, JSON.stringify(hints)], t);
    if (sure) await q("insert into changes (author_id, source, summary, before, after, actor) values ($1,'import','ORCID trouvé',$2::text::jsonb,$3::text::jsonb,'Recherche automatique')",
      [a.id, JSON.stringify(toProfile(now)), JSON.stringify({ ...toProfile(now), orcid: sure })], t);
  });
}

/** Cherche l'ORCID d'une fiche, ou de toutes celles qui n'ont pas encore été cherchées. En cas de panne, la suite se fait à la visite suivante. */
export async function findOrcids(id: string | null = null) {
  if (!id && !(await q(`insert into settings as s (key, value) values ('orcid_run', now()::text) on conflict (key) do update set value=excluded.value
    where s.value::timestamptz < now() - interval '2 minutes' returning key`)).length) return;
  const todo = await q<Author>("select * from authors where not archived and orcid='' and orcid_checked is null and ($1::uuid is null or id=$1::uuid) order by created_at limit 300", [id]);
  const end = Date.now() + 45_000;
  // Quatre à la fois : bien en dessous de la limite d'ORCID (12 par seconde).
  await Promise.all(Array.from({ length: 4 }, async () => { for (let a; Date.now() < end && (a = todo.shift()); ) await fill(a).catch((e) => { todo.length = 0; throw e; }); }));
}
/** À lancer après la réponse : une panne d'ORCID ne gêne personne. */
export const findOrcidsQuietly = (id: string | null = null) => findOrcids(id).catch((e) => console.error("Recherche ORCID :", e instanceof Error ? e.message : e));
