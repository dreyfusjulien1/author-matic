import { withCardiology } from "./companies.ts";
import type { Entry } from "@/components/Directory.tsx";
import { byLastName, countries, fold, freshness, issuesOf, kindsOf, norm, validEmails } from "./names.ts";
import type { Center } from "./types.ts";
import { getAllStudyAuthors, getAuthors, getStudies } from "./repo.ts";

export async function loadDirectory() {
  const [authors, links, studies] = await Promise.all([getAuthors(), getAllStudyAuthors(), getStudies()]);
  const by = new Map<string, string[]>();
  for (const l of links) if (l.status !== "declined") by.set(l.author_id, [...(by.get(l.author_id) ?? []), l.study_id]);
  const entries: Entry[] = authors.sort(byLastName).map((a) => ({
    id: a.id, registries: a.registries, first: a.first_name, last: a.last_name, degrees: a.degrees, title: a.title, emails: validEmails(a.emails), countries: countries(a.country),
    center: a.center, kinds: kindsOf(a.group_type), coi: a.coi, companies: [...new Set(a.interests.map((i) => i.entity))], fresh: freshness(a.verified_at),
    verified_at: a.verified_at, studies: by.get(a.id) ?? [], affiliations: a.affiliations.join(" "),
    orcid: a.orcid ? (a.orcid_auto ? "auto" : "yes") : a.orcid_hints.length ? "hint" : "no",
    issues: issuesOf(a).map((i) => (i.code === "note" ? "Donnée à vérifier" : i.label)),
  }));
  return { entries, studies: Object.fromEntries(studies.map((s) => [s.id, s.title])) };
}
export const companyList = async () => withCardiology((await getAuthors()).flatMap((a) => a.interests.map((i) => i.entity)));

const most = <T,>(xs: T[]) => [...xs].sort((a, b) => xs.filter((x) => x === b).length - xs.filter((x) => x === a).length)[0];
/** Centres déjà connus, avec leur pays, leur type et les affiliations déjà utilisées. */
export async function centerList(): Promise<Center[]> {
  const by = new Map<string, Awaited<ReturnType<typeof getAuthors>>>();
  for (const a of await getAuthors()) if (a.center && !a.archived && !a.needs_review) by.set(norm(a.center), [...(by.get(norm(a.center)) ?? []), a]);
  return [...by.values()].map((list) => {
    const country = most(list.map((a) => a.country).filter(Boolean)) ?? "", affs = list.flatMap((a) => a.affiliations);
    // Une affiliation étrangère propre à un seul collègue n'est pas une affiliation du centre.
    const local = (x: string) => countries(country).some((c) => fold(x).includes(fold(c).replace(/^the /, ""))) || affs.filter((y) => norm(y) === norm(x)).length > 1;
    const first = new Map(affs.filter(local).map((x) => [norm(x), x]));
    return {
      name: most(list.map((a) => a.center)), country,
      group_type: most(list.map((a) => a.group_type).filter((g) => g != null)) ?? null,
      affiliations: [...first.values()].sort((a, b) => affs.filter((x) => norm(x) === norm(b)).length - affs.filter((x) => norm(x) === norm(a)).length).slice(0, 6),
    };
  }).sort((a, b) => fold(a.name).localeCompare(fold(b.name)));
}
