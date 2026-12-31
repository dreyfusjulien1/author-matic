import { cleanOrcid } from "../orcid.ts";
import { emailList, fold, fullName, groupOf, KINDS, norm, validEmails } from "../names.ts";
import type { Center, Profile } from "../types.ts";
import { layoutOf, type Layout } from "./columns.ts";
import { readLinks } from "./coi.ts";
import { several, canonCountry, cleanDegrees, countryOf, isDegrees, mergeNames, orderOf, peel, PLACE, splitAffiliations, splitName, tidy, titleOf, type Named } from "./people.ts";

export type Context = { centers: Center[]; companies: string[]; firstNames: string[] };
/** Une ligne lue. `doubts` : ce qui mérite un coup d'œil ; `links` : texte d'origine des liens d'intérêt. */
export type Row = { line: number; profile: Profile; doubts: string[]; links: string; companies: string[] };
export type Reading = { layout: Layout; people: Row[]; skipped: { line: number; text: string }[] };
export const MAX_PEOPLE = 500;

const COMMON = "adam alain albert alessandro alexander alexandre alexandra alice amelie andrea andreas andrew anna anne antoine antonio arnaud audrey benjamin benoit bernard bertrand bruno camille carlo carlos caroline catherine charles charlotte chiara christian christine christophe claire claude clement cristina daniel david denis diana dominique edward elena elisabeth emily emma emmanuel eric erwan etienne eva fabien fabio florence florian francesco francis francois francoise frank franck frederic gabriel george georges gerard gilles giovanni giuseppe guillaume helene henri herve hugo isabelle jacques james jan jane jean jennifer jerome jessica joao johan john jonathan jose joseph juan julia julie julien karim karl kevin laura laurence laurent lea linda lionel lisa louis luca lucas lucie luis marc marco maria marie marina mario mark markus martin martina mary mathieu matthew matthias maurice max michael michel michele mohamed monica nadia nathalie nicolas nicole nina olivier paolo pascal patrick paul pedro peter philip philipp philippe pierre rachel ralph raphael rebecca remi richard robert roberto sabine samuel sandra sara sarah sebastian sebastien simon sophie stefan stefano stephan stephane stephanie stephen steven susan sylvain sylvie thierry thomas tim tobias ulrich valerie victor vincent virginie walter william xavier yann yves cedric flavie eloise manon mathilde pauline clemence aurelie aurelien ophelie edouard romain maxime quentin clement jules arthur leo hugo theo baptiste corentin damien fabrice gregory guy jeremie joel ludovic marion martial morgane muriel myriam noemie patrice patricia regis rene roland sebastian serge solene tanguy tristan veronique yannick yoann yoan yohann hans jurgen wolfgang dieter holger jorg volker uwe matteo lorenzo davide federico filippo giulia ilaria marta mauro massimo nicola riccardo silvia simone tommaso alberto alejandro alfonso angel eduardo enrique felipe fernando ignacio javier jorge manuel miguel pablo rafael raul ricardo sergio aaron alex amy ashley brian christopher colin craig deborah donald douglas emily gary graham gregory heather ian jason jeffrey jeremy justin kenneth keith kathleen kimberly lauren lisa malcolm megan melissa michelle nancy neil nicholas pamela patricia raymond roger ronald russell ryan sean scott sheila stuart teresa timothy tracy wendy zachary ahmed ali amir hassan ibrahim karim khaled mehdi mohammad mohammed muhammad mustafa omar rachid samir yasmine youssef".split(" ");
export const firstNamesOf = (people: Pick<Profile, "first_name">[]) => [...new Set(people.map((p) => fold(p.first_name).split(/[\s-]/)[0]).filter((x) => x.length > 2))];

function groupIn(s: string): number | null {
  if (/^[1-7]$/.test(s)) return Number(s);
  const f = fold(s), has = { medical: /medic/.test(f), surgical: /surg|chirurg/.test(f), transcatheter: /cathet/.test(f) };
  return groupOf(KINDS.filter((k) => has[k]));
}
function centre(raw: string, known: Center[]): string {
  const s = raw.replace(/\s+/g, " ").replace(/\s*,$/, "").trim(), hit = known.find((c) => norm(c.name) === norm(s));
  if (hit) return hit.name;
  // Tout en majuscules : les sigles courants restent, le reste reprend une casse normale.
  return s === s.toUpperCase() ? s.split(" ").map((w) => (/^(CHU|CHRU|CHR|CH|CCN|USA|UK|NHS|AP-HP|APHP|UCLA|UZ|AZ|MC|II|III)$/.test(w) ? w : tidy(w))).join(" ") : s;
}
/** Prénom et nom dans deux colonnes : le découpage est déjà fait, il reste à retirer titres et diplômes. */
function twoColumns(first: string, last: string): Named {
  const f = peel(first.replace(/^((dr|dre|pr|prof)\.?\s+)+/i, "")), l = peel(last);
  return { title: titleOf(first) || f.title || l.title, first_name: tidy(f.name), last_name: tidy(l.name.split(",")[0]), degrees: l.degrees || f.degrees, doubt: !first || !last, proof: true };
}

/** Transforme un tableau en fiches, dans l'ordre des lignes. Rien n'est inventé : un champ incertain est signalé ou laissé vide. */
export function readRows(rows: string[][], ctx: Context, given?: Layout | null): Reading {
  const firsts = new Set([...COMMON, ...ctx.firstNames]), layout = given ?? layoutOf(rows, firsts);
  const cols = (f: string) => layout.fields.map((x, i) => (x === f ? i : -1)).filter((i) => i >= 0);
  const at = { name: cols("name"), aff: cols("affiliation"), mail: cols("email"), coi: cols("coi") };
  const one = (r: string[], f: string) => (r[cols(f)[0]] ?? "").replace(/\s+/g, " ").trim();
  const body = rows.map((r, i) => ({ r, line: i + 1 })).slice(layout.header + 1).filter(({ r }) => r.some((c) => c.trim()));
  // Un titre comme « First name, Last name » dit le sens ; sinon c'est la majorité des noms de la colonne.
  const order = new Map(at.name.map((i) => {
    const o = orderOf(body.map(({ r }) => r[i] ?? "").filter(Boolean), firsts), h = fold(layout.heads[i] ?? ""), f = h.search(/first|given|prenom/), l = h.search(/last|family|surname|\bnom\b/);
    return [i, f >= 0 && l >= 0 ? { ...o, order: f < l ? ("first" as const) : ("last" as const) } : o];
  }));
  const people: Row[] = [], skipped: Reading["skipped"] = [];
  let country = "", center = "";
  for (const { r, line } of body) {
    const full = r.filter((c) => c.trim()), only = new Set(full).size === 1 && r.length > 1 ? full[0] : "";
    // Ligne de séparation : « FRANCE », ou le nom d'un centre, au-dessus de ses investigateurs.
    if (only && canonCountry(only)) { country = canonCountry(only); center = ""; continue; }
    if (only && PLACE.test(fold(only))) { center = centre(only, ctx.centers); continue; }
    const doubts: string[] = [], first = one(r, "first"), last = one(r, "last");
    const mails = [...new Set(at.mail.flatMap((i) => emailList((r[i] ?? "").replace(/mailto:/gi, " ").replace(/[<>()|]/g, " "))).filter((e) => e.includes("@")).map((e) => e.replace(/[.:]+$/, "")))];
    let who = first || last ? twoColumns(first, last) : undefined;
    for (const i of at.name) {
      const c = (r[i] ?? "").replace(/\n+/g, " ").trim();
      if (c) { const o = order.get(i)!, n = splitName(c, o.order, firsts, mails.join(" ")); if (o.mixed && !n.proof) n.doubt = true; who = who ? mergeNames(who, n) : n; }
    }
    if (!who?.last_name || /^(total|n ?=)/i.test(full[0])) { skipped.push({ line, text: full.join(" · ").slice(0, 120) }); continue; }
    if (at.name.some((i) => several(r[i] ?? "", firsts))) doubts.push("plusieurs personnes dans la même case ?"); else if (!who.first_name) doubts.push("prénom manquant"); else if (who.doubt) doubts.push("prénom et nom à vérifier");
    if (mails.some((e) => !validEmails(e).length)) doubts.push("email à vérifier");

    const affiliations = [...new Map(at.aff.flatMap((i) => splitAffiliations(r[i] ?? "")).map((a) => [norm(a), a.slice(0, 500)])).values()].slice(0, 10);
    const said = one(r, "center"), cell = one(r, "country"), dept = one(r, "department"), city = one(r, "city");
    let place = said ? centre(said, ctx.centers) : ctx.centers.find((c) => c.affiliations.some((a) => affiliations.some((b) => norm(a) === norm(b))))?.name ?? "";
    let land = canonCountry(cell) || cell || affiliations.map(countryOf).find(Boolean) || ctx.centers.find((c) => norm(c.name) === norm(place))?.country || "";
    // Cellules laissées vides sous la première ligne d'un groupe.
    if (!land && country) { land = country; if (at.name.length && cols("country").length) doubts.push("pays repris de la ligne du dessus"); }
    if (!place && center && !cell && land === country) { place = center; if (cols("center").length) doubts.push("centre repris de la ligne du dessus"); }
    if (said || land !== country) center = said ? place : "";
    if (land) country = land;
    if (cell && !canonCountry(cell)) doubts.push("pays à vérifier");
    if (!affiliations.length && place && (dept || city)) affiliations.push([dept, place, city, land].filter(Boolean).join(", "));

    const mention = one(r, "title"), degrees = [cleanDegrees(one(r, "degrees")), who.degrees, isDegrees(mention) ? cleanDegrees(mention) : ""].join(", ").split(", ").filter(Boolean);
    const links = at.coi.map((i) => (r[i] ?? "").trim()).filter(Boolean).join("\n"), read = readLinks(links, ctx.companies, fullName(who));
    // Texte incompris : il reste sur la fiche, à saisir à la main, plutôt que d'être perdu ou deviné.
    if (read.coi === "unknown" && read.doubts.length) doubts.push(`liens d’intérêt à saisir : « ${links.replace(/\s+/g, " ").slice(0, 200)} »`); else doubts.push(...read.doubts);
    const aside = at.name.map((i) => (r[i] ?? "").match(/\s[-–]\s+(.+)$/)?.[1]).find(Boolean);
    if (aside) doubts.push(`note du tableau : « ${aside.slice(0, 120)} »`);
    const id = one(r, "orcid"), orcid = id ? cleanOrcid(id) : "";
    if (orcid === null) doubts.push("ORCID à vérifier");
    people.push({ line, links, doubts, companies: read.unknown, profile: {
      title: titleOf(mention) || who.title || (degrees.some((d) => /^(MD|MBBS|MBChB|FRCPC|FRCSC?)$/.test(d)) ? "Dr" : ""), first_name: who.first_name.slice(0, 100), last_name: who.last_name.slice(0, 100), degrees: [...new Set(degrees)].join(", ").slice(0, 100), emails: mails.join("; ").slice(0, 300),
      country: land.slice(0, 100), center: place.slice(0, 200), group_type: groupIn(one(r, "group")), affiliations,
      coi: read.coi, interests: read.interests.map((i) => ({ ...i, entity: i.entity.slice(0, 200) })).slice(0, 600), coi_statement: "", orcid: orcid ?? "",
    } });
  }
  return { layout, people, skipped };
}
/** Feuille où se trouvent les personnes : c'est elle qui s'ouvre en premier. */
export function bestSheet(sheets: { rows: string[][] }[], ctx: Context): number {
  const n = sheets.map((s) => readRows(s.rows.slice(0, 200), ctx).people.filter(({ profile: p }) => p.first_name && (p.emails || p.affiliations.length || p.center)).length);
  return Math.max(0, n.indexOf(Math.max(...n)));
}
