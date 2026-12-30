import { q, tx } from "./db.ts";
import { decide } from "./orcid.ts";
import { lookup, searchOrcid, searchPapers, web, type Answer, type State } from "./orcid-search.ts";
import { toProfile, type Author } from "./types.ts";

/** Un ORCID effacé à la main ne revient jamais tout seul : l'historique le dit. */
const TODO = `orcid='' and orcid_level<2 and not exists (select 1 from changes c where c.author_id=authors.id and c.before->>'orcid'<>'' and c.after->>'orcid'='')`;

/** Niveau 1 : ORCID consulté. Niveau 2 : Crossref aussi, recherche terminée. */
async function write(a: Author, { sure, hints }: Answer, level: 1 | 2) {
  await tx(async (t) => {
    const [now] = await q<Author>(`select * from authors where id=$1 and ${TODO} for update`, [a.id], t);
    if (!now) return;
    await q("update authors set orcid=$2, orcid_auto=$2<>'', orcid_checked=now(), orcid_level=$4, orcid_hints=$3::text::jsonb, updated_at=case when $2<>'' then now() else updated_at end where id=$1", [a.id, sure, JSON.stringify(hints), level], t);
    if (sure) await q("insert into changes (author_id, source, summary, before, after, actor) values ($1,'import','ORCID trouvé',$2::text::jsonb,$3::text::jsonb,'Recherche automatique')",
      [a.id, JSON.stringify(toProfile(now)), JSON.stringify({ ...toProfile(now), orcid: sure })], t);
  });
}

/** Une fiche qui vient d'être créée ou corrigée. */
export async function findOrcid(id: string) {
  const [a] = await q<Author>(`select * from authors where id=$1 and not archived and ${TODO}`, [id]);
  if (a) await write(a, await lookup(a), 2);
}

/** Toutes les fiches encore à chercher. Ce qui n'est pas fini à temps reprend à la visite suivante. */
export async function findOrcids(seconds = 240) {
  // Une seule recherche à la fois, même si plusieurs pages s'ouvrent ensemble.
  if (!(await q(`insert into settings as s (key, value) values ('orcid_run', (now() + $1::int * interval '1 second')::text) on conflict (key) do update set value=excluded.value
    where s.value::timestamptz < now() returning key`, [seconds + 30])).length) return;
  try {
    const todo = await q<Author>(`select * from authors where not archived and ${TODO} order by orcid_level, created_at limit 500`), end = Date.now() + seconds * 1000, left: [Author, State][] = [];
    // ORCID d'abord, pour tous. Trois à la fois : en dessous de sa limite (12 demandes par seconde).
    await Promise.all(Array.from({ length: 3 }, async () => {
      for (let a; Date.now() < end && (a = todo.shift()); ) try {
        const s = await searchOrcid(a, web), r = decide(a, s.list, s.common);
        await write(a, r, r.sure ? 2 : 1);
        if (!r.sure) left.push([a, s]);
      } catch (e) { todo.length = 0; throw e; }
    }));
    for (const [a, s] of left) {
      if (Date.now() > end) break;
      const more = await searchPapers(a, s, web);
      await write(a, decide(a, more.list, more.common), 2);
    }
  } finally { await q("delete from settings where key='orcid_run'"); }
}
/** À lancer après la réponse : une panne de ces répertoires ne gêne personne. */
const quiet = (run: Promise<unknown>) => run.catch((e) => console.error("Recherche ORCID :", e instanceof Error ? e.message : e));
export const findOrcidsQuietly = () => quiet(findOrcids());
export const findOrcidQuietly = (id: string) => quiet(findOrcid(id));
