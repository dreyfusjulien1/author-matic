import { randomBytes } from "node:crypto";
import { z } from "zod";
import { q, tx, type Tx } from "../db.ts";
import { enroll, enrollFromStudy } from "../enroll.ts";
import { centerList, companyList } from "../entries.ts";
import { MAIL_BODY, MAIL_SUBJECT } from "../mail.ts";
import { isRegistry } from "../registries.ts";
import { saveProfile } from "../save.ts";
import { toProfile, type Author, type Profile } from "../types.ts";
import { cleanProfile } from "../validate.ts";
import type { Layout } from "./columns.ts";
import { matchAll, type Match } from "./match.ts";
import { firstNamesOf, MAX_PEOPLE, readRows, type Context, type Reading } from "./read.ts";

/** Les fiches archivées comptent aussi : importer quelqu'un d'archivé le fait revenir, sans créer de double. */
const everyone = (t?: Tx) => q<Author>("select * from authors", [], t);
export async function context(): Promise<Context & { base: Author[] }> {
  const [base, centers, companies] = await Promise.all([everyone(), centerList(), companyList()]);
  return { base, centers, companies, firstNames: firstNamesOf(base) };
}

/** Champs vides d'une fiche que le tableau permet de remplir. Ce qui est déjà écrit n'est jamais touché. */
export function fill(now: Profile, from: Profile): { next: Profile; labels: string[] } {
  const next = { ...now }, labels: string[] = [];
  const set = (label: string, empty: boolean, given: boolean, patch: Partial<Profile>) => { if (empty && given) { Object.assign(next, patch); labels.push(label); } };
  set("titre", !now.title, !!from.title, { title: from.title });
  set("diplômes", !now.degrees, !!from.degrees, { degrees: from.degrees });
  set("email", !now.emails, !!from.emails, { emails: from.emails });
  set("pays", !now.country, !!from.country, { country: from.country });
  set("centre", !now.center, !!from.center, { center: from.center });
  set("type de population", !now.group_type, !!from.group_type, { group_type: from.group_type });
  set("affiliation", !now.affiliations.length, !!from.affiliations.length, { affiliations: from.affiliations });
  set("liens d’intérêt", now.coi === "unknown", from.coi !== "unknown", { coi: from.coi, interests: from.interests, coi_statement: "" });
  set("ORCID", !now.orcid, !!from.orcid, { orcid: from.orcid });
  return { next, labels };
}

export type Checked = Match & { fills: Record<string, string[]> };
const check = (people: Profile[], base: Author[]): Checked[] => {
  const by = new Map(base.map((a) => [a.id, a]));
  return matchAll(people, base).map((m, i) => ({ ...m, fills: Object.fromEntries(m.hits.map((h) => [h.id, fill(toProfile(by.get(h.id)!), people[i]).labels])) }));
};
export type Preview = Reading & { matches: Checked[]; tooMany: boolean };
export async function preview(rows: string[][], layout: Layout | null): Promise<Preview> {
  const ctx = await context(), r = readRows(rows, ctx, layout), people = r.people.slice(0, MAX_PEOPLE);
  return { ...r, people, tooMany: r.people.length > MAX_PEOPLE, matches: check(people.map((p) => p.profile), ctx.base) };
}
/** Après une correction à l'écran. */
export const recheck = async (people: Profile[]) => check(people, await everyone());

const person = z.object({ profile: z.unknown(), use: z.uuid().nullable(), force: z.boolean(), note: z.string().max(2000) });
const order = z.object({
  people: z.array(person).min(1).max(MAX_PEOPLE), registry: z.string().refine(isRegistry).nullable(), complete: z.boolean(),
  study: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("none") }),
    z.object({ kind: z.literal("new"), title: z.string().trim().min(1).max(500), collective: z.string().trim().max(200) }),
    z.object({ kind: z.literal("old"), id: z.uuid(), first: z.boolean() }),
  ]),
});
/** `use` : fiche existante choisie ; `force` : nouvelle personne malgré la ressemblance ; `first` : l'ordre du tableau passe devant. */
export type Order = { people: { profile: Profile; use: string | null; force: boolean; note: string }[]; registry: string | null; complete: boolean; study: { kind: "none" } | { kind: "new"; title: string; collective: string } | { kind: "old"; id: string; first: boolean } };
export type Outcome = { study: string | null; created: number; known: number; completed: number; joined: number; already: number; refused: number };

/** Tout ou rien : au moindre problème, rien n'est ajouté. */
export async function importPeople(input: unknown, actor: string): Promise<Outcome> {
  const o = order.parse(input), people = o.people.map((p) => ({ ...p, profile: cleanProfile(p.profile) }));
  return tx(async (t) => {
    await q("select pg_advisory_xact_lock(4207)", [], t); // deux clics ou deux administrateurs à la fois : l'un après l'autre
    const base = await everyone(t), ids: string[] = [], out: Outcome = { study: null, created: 0, known: 0, completed: 0, joined: 0, already: 0, refused: 0 };
    for (const p of people) {
      let id = p.use;
      // Ajouté entre l'aperçu et le clic : on le reconnaît quand même.
      if (!id && !p.force) { const [m] = matchAll([p.profile], base); if (m.kind === "same") id = m.hits[0].id; }
      const old = id ? base.find((a) => a.id === id) : undefined;
      if (id && !old) throw new Error("Fiche introuvable");
      if (old) {
        if (ids.includes(old.id)) continue;
        out.known++;
        if (old.archived) await q("update authors set archived=false where id=$1", [old.id], t);
        const f = fill(toProfile(old), p.profile);
        if (o.complete && f.labels.length) { await saveProfile(t, old.id, f.next, { source: "admin", verified: false, actor, summary: `Complété par un tableau : ${f.labels.join(", ")}` }); out.completed++; }
        ids.push(old.id);
      } else {
        id = await saveProfile(t, null, p.profile, { source: "admin", verified: false, actor, summary: "Fiche créée depuis un tableau" });
        if (p.note) await q("update authors set note=$2 where id=$1", [id, p.note], t);
        base.push((await q<Author>("select * from authors where id=$1", [id], t))[0]);
        ids.push(id); out.created++;
      }
    }
    if (o.registry) await enroll(o.registry, ids, t);
    if (o.study.kind === "new") {
      const [s] = await q<{ id: string }>("insert into studies (token, title, collective, mail_subject, mail_body) values ($1,$2,$3,$4,$5) returning id", [randomBytes(12).toString("base64url"), o.study.title, o.study.collective, MAIL_SUBJECT, MAIL_BODY], t);
      out.study = s.id;
    } else if (o.study.kind === "old") {
      if (!(await q("select 1 from studies where id=$1 for update", [o.study.id], t)).length) throw new Error("Étude introuvable");
      out.study = o.study.id;
    }
    if (out.study) {
      const had = new Map((await q<{ author_id: string; status: string; via: string }>("select author_id, status, via from study_authors where study_id=$1", [out.study], t)).map((r) => [r.author_id, r]));
      for (const a of ids) {
        const r = had.get(a);
        // Quelqu'un qui a refusé lui-même n'est jamais remis d'office.
        if (r?.status === "declined" && r.via !== "admin") { out.refused++; continue; }
        if (r && r.status !== "declined" && r.status !== "requested") { out.already++; continue; }
        await q(`insert into study_authors (study_id, author_id, position) select $1,$2,coalesce(max(position),-1)+1 from study_authors where study_id=$1
          on conflict (study_id, author_id) do update set position=excluded.position, status='pending', via='', responded_at=null, support='[]', snapshot=null`, [out.study, a], t);
        out.joined++;
      }
      if (o.study.kind === "old" && o.study.first) {
        const now = (await q<{ author_id: string }>("select author_id from study_authors where study_id=$1 order by position", [out.study], t)).map((r) => r.author_id), set = new Set(ids);
        for (const [i, a] of [...ids.filter((x) => now.includes(x)), ...now.filter((x) => !set.has(x))].entries()) await q("update study_authors set position=$3 where study_id=$1 and author_id=$2", [out.study, a, i], t);
      }
      await enrollFromStudy(out.study, ids, t);
    }
    return out;
  });
}
