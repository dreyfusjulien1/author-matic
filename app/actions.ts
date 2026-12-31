"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { q, tx } from "@/lib/db.ts";
import { closeSession, hashPassword, matches, newInvite, openSession, redeemInvite, requireAdmin, setupState, tooMany, type Admin } from "@/lib/auth.ts";
import { baseUrl, studyAuthor } from "@/lib/portal.ts";
import { newLink } from "@/lib/access.ts";
import { mailState, sendMail } from "@/lib/send.ts";
import { getAuthor, getSetting, setSetting } from "@/lib/repo.ts";
import { isRegistry } from "@/lib/registries.ts";
import { enroll, enrollFromStudy } from "@/lib/enroll.ts";
import { cleanProfile, cleanWho } from "@/lib/validate.ts";
import { lookup, type Answer } from "@/lib/orcid-search.ts";
import { saveProfile, Stale } from "@/lib/save.ts";
import { findOrcidQuietly, findOrcidsQuietly } from "@/lib/orcid-fill.ts";
import { BadBackup, mailCopy, makeBackup, restoreBackup } from "@/lib/backup.ts";
import { MAIL_BODY, MAIL_SUBJECT } from "@/lib/mail.ts";
import type { Change, Profile, ResponseStatus } from "@/lib/types.ts";
import type { Layout } from "@/lib/import/columns.ts";
import { importPeople, preview, recheck, type Checked, type Order, type Outcome, type Preview } from "@/lib/import/run.ts";

const refresh = () => revalidatePath("/", "layout");
const newToken = () => randomBytes(12).toString("base64url");
const MIN = 10;

const text = (form: FormData, key: string) => String(form.get(key) ?? "");
const mail = (form: FormData) => text(form, "email").trim().toLowerCase();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const weak = (password: string, again: string) =>
  password.length < MIN ? `Choisissez au moins ${MIN} caractères.` : password.length > 200 ? "Mot de passe trop long." : password !== again ? "Les deux mots de passe sont différents." : "";

export async function login(_: string, form: FormData): Promise<string> {
  const email = mail(form), password = text(form, "password").slice(0, 500);
  const { blocked, clear } = await tooMany(email);
  if (blocked) return "Trop d’essais. Réessayez dans 15 minutes.";
  const [a] = await q<Admin>("select * from admins where email=$1", [email]);
  if (!matches(password, a?.password ?? "") || !a) return "Email ou mot de passe incorrect.";
  await clear();
  await q("update admins set last_login=now() where id=$1", [a.id]);
  await openSession(a);
  redirect("/");
}
/** Premier compte, uniquement sur l'ordinateur. L'ancien mot de passe unique devient celui de ce compte. */
export async function createFirstAdmin(_: string, form: FormData): Promise<string> {
  const state = await setupState();
  if (state !== "first" && state !== "legacy") return "Un compte existe déjà. Rechargez la page.";
  const name = text(form, "name").trim().slice(0, 100), email = mail(form), password = text(form, "password");
  if (!name || !EMAIL.test(email)) return "Indiquez votre nom et votre email.";
  if (state === "legacy") {
    if (!matches(password, (await getSetting("password")) ?? "")) return "Mot de passe actuel incorrect.";
  } else {
    const problem = weak(password, text(form, "again"));
    if (problem) return problem;
  }
  const [a] = await q<Admin>("insert into admins (name, email, password, last_login) values ($1,$2,$3,now()) on conflict (email) do nothing returning *", [name, email, hashPassword(password)]);
  if (!a) return "Cet email est déjà utilisé.";
  await q("delete from settings where key='password'");
  await openSession(a);
  redirect("/");
}
export async function acceptInvite(token: string, _: string, form: FormData): Promise<string> {
  const password = text(form, "password"), problem = weak(password, text(form, "again"));
  if (problem) return problem;
  const a = await redeemInvite(token, password);
  if (!a) return "Ce lien a expiré ou a déjà servi. Demandez-en un nouveau.";
  await openSession(a);
  redirect("/");
}
export async function logout() {
  await closeSession();
  redirect("/connexion");
}
export async function changePassword(_: string, form: FormData): Promise<string> {
  const me = await requireAdmin(), next = text(form, "next");
  const { blocked, clear } = await tooMany(me.email);
  if (blocked) return "Trop d’essais. Réessayez dans 15 minutes.";
  if (!matches(text(form, "current"), me.password)) return "Mot de passe actuel incorrect.";
  await clear();
  const problem = weak(next, text(form, "again"));
  if (problem) return problem;
  const [a] = await q<Admin>("update admins set password=$2 where id=$1 returning *", [me.id, hashPassword(next)]);
  await openSession(a);
  return "ok";
}

// --- Administrateurs
const inviteUrl = async (id: string) => `${await baseUrl()}/invitation/${await newInvite(id)}`;
export async function inviteAdmin(input: { name: string; email: string }): Promise<{ link?: string; error?: string }> {
  await requireAdmin();
  const name = String(input.name).trim().slice(0, 100), email = String(input.email).trim().toLowerCase();
  if (!name || !EMAIL.test(email)) return { error: "Indiquez un nom et un email valide." };
  const [a] = await q<{ id: string }>("insert into admins (name, email) values ($1,$2) on conflict (email) do nothing returning id", [name, email]);
  if (!a) return { error: "Cet email a déjà un accès. Utilisez « Nouveau lien »." };
  const link = await inviteUrl(a.id);
  refresh();
  return { link };
}
/** Sert aussi quand l'autre a oublié son mot de passe. */
export async function renewInvite(id: string): Promise<{ link?: string; error?: string }> {
  const me = await requireAdmin();
  if (id === me.id) return { error: "Changez votre propre mot de passe plus bas." };
  const link = await inviteUrl(id);
  refresh();
  return { link };
}
export async function removeAdmin(id: string) {
  const me = await requireAdmin();
  if (id !== me.id) await q("delete from admins where id=$1", [id]);
  refresh();
}

// --- Collaborateurs
export async function saveAuthor(id: string | null, input: unknown, verified: boolean, seen?: string, registries: string[] = []): Promise<{ id?: string; error?: string }> {
  const me = await requireAdmin();
  try {
    const profile = cleanProfile(input);
    const key = await tx((t) => saveProfile(t, id, profile, { source: "admin", verified, actor: me.name, seen, registries: registries.filter(isRegistry) }));
    after(() => findOrcidQuietly(key));
    refresh();
    return { id: key };
  } catch (e) {
    if (e instanceof Stale) return { error: "Cette fiche a été modifiée entre-temps. Notez vos changements, puis rechargez la page pour partir de la dernière version." };
    console.error(e);
    return { error: "Enregistrement impossible. Vérifiez le nom et les liens d'intérêt." };
  }
}
/** Import d'un tableau : d'abord un aperçu, qui n'enregistre rien. */
export async function previewTable(rows: string[][], layout: Layout | null): Promise<Preview | null> {
  await requireAdmin();
  try { return await preview(rows, layout); } catch (e) { console.error("Aperçu du tableau :", e); return null; }
}
export async function recheckPeople(people: Profile[]): Promise<Checked[]> {
  await requireAdmin();
  return recheck(people);
}
export async function importTable(input: Order): Promise<Outcome | { error: string }> {
  const me = await requireAdmin();
  try {
    const out = await importPeople(input, me.name);
    if (out.created) after(() => findOrcidsQuietly());
    refresh();
    return out;
  } catch (e) {
    console.error("Import du tableau :", e);
    return { error: "L’import n’a pas marché. Rien n’a été ajouté ni modifié." };
  }
}
export async function setRegistry(ids: string[], registry: string, on: boolean) {
  await requireAdmin();
  if (!isRegistry(registry)) return;
  if (on) await enroll(registry, ids);
  else await q("update authors set registries = registries - $1::text where id=any($2::uuid[])", [registry, ids]);
  refresh();
}
/** Bouton « Chercher l'ORCID » : répond tout de suite, sans rien enregistrer. */
export async function searchOrcidNow(input: unknown): Promise<Answer | null> {
  await requireAdmin();
  try { return await lookup(cleanWho(input)); } catch (e) { console.error("Recherche ORCID :", e); return null; }
}
/** L'administrateur a vérifié que l'ORCID trouvé automatiquement est bien celui de cette personne. */
export async function confirmOrcid(id: string) {
  await requireAdmin();
  await q("update authors set orcid_auto=false where id=$1", [id]);
  refresh();
}
export async function clearFlag(id: string) {
  await requireAdmin();
  await q("update authors set note='', needs_review=false where id=$1", [id]);
  refresh();
}
export async function archiveAuthor(id: string, archived: boolean) {
  await requireAdmin();
  await q("update authors set archived=$2 where id=$1", [id, archived]);
  refresh();
}
export async function restoreVersion(changeId: string) {
  const me = await requireAdmin();
  const [c] = await q<Change>("select * from changes where id=$1", [changeId]);
  if (!c?.before) return;
  await tx((t) => saveProfile(t, c.author_id, c.before!, { source: "admin", verified: false, actor: me.name, summary: "Version précédente rétablie" }));
  refresh();
}

// --- Études
export async function createStudy(title: string, collective: string, ids: string[]): Promise<string> {
  await requireAdmin();
  if (!title.trim()) throw new Error("Titre manquant");
  const id = await tx(async (t) => {
    const [s] = await q<{ id: string }>(
      "insert into studies (token, title, collective, mail_subject, mail_body) values ($1,$2,$3,$4,$5) returning id",
      [newToken(), title.trim(), collective.trim(), MAIL_SUBJECT, MAIL_BODY], t);
    for (const [i, a] of ids.entries()) await q("insert into study_authors (study_id, author_id, position) values ($1,$2,$3)", [s.id, a, i], t);
    await enrollFromStudy(s.id, null, t);
    return s.id;
  });
  refresh();
  return id;
}
const FIELDS = ["title", "collective", "journal", "manuscript_number", "state", "mail_subject", "mail_body"] as const;
export async function updateStudy(id: string, patch: Partial<Record<(typeof FIELDS)[number], string>>) {
  await requireAdmin();
  await tx(async (t) => {
    const [s] = await q<{ collective: string }>("select collective from studies where id=$1 for update", [id], t);
    for (const k of FIELDS) {
      const v = patch[k];
      if (v === undefined || (k === "title" && !v.trim())) continue;
      await q(`update studies set ${k}=$2, updated_at=now() where id=$1`, [id, k === "mail_body" ? v : v.trim()], t);
    }
    if (s && patch.collective !== undefined && patch.collective.trim() !== s.collective) await enrollFromStudy(id, null, t);
  });
  refresh();
}
export async function deleteStudy(id: string) {
  await requireAdmin();
  await q("delete from studies where id=$1", [id]);
  refresh();
  redirect("/etudes");
}
/** Applique seulement les ajouts et retraits faits à l'écran : ce qu'une autre personne a ajouté entre-temps est gardé. */
export async function setStudyAuthors(id: string, before: string[], ids: string[]) {
  await requireAdmin();
  const keep = new Set(ids), had = new Set(before);
  await tx(async (t) => {
    await q("select 1 from studies where id=$1 for update", [id], t);
    for (const a of before) if (!keep.has(a)) await q("delete from study_authors where study_id=$1 and author_id=$2", [id, a], t);
    for (const a of ids) if (!had.has(a)) await q(
      `insert into study_authors (study_id, author_id, position) select $1,$2,coalesce(max(position),-1)+1 from study_authors where study_id=$1
       on conflict (study_id, author_id) do update set position=excluded.position, status='pending', via='', responded_at=null, support='[]', snapshot=null
         where study_authors.status='declined' and study_authors.via='admin'`, [id, a], t);
    await enrollFromStudy(id, ids.filter((a) => !had.has(a)), t);
  });
  refresh();
}
export async function reorderAuthors(id: string, ids: string[]) {
  await requireAdmin();
  await tx(async (t) => {
    for (const [i, a] of ids.entries()) await q("update study_authors set position=$3 where study_id=$1 and author_id=$2", [id, a, i], t);
  });
  refresh();
}
/** Réponse reçue par mail et saisie par l'administrateur : elle ne vaut pas certification ICMJE. */
export async function setResponse(id: string, authorId: string, status: ResponseStatus) {
  await requireAdmin();
  await q(
    `update study_authors set status=$3, via=case when via='author' and $3='confirmed' then via else 'admin' end,
     responded_at=case when $3='pending' then null when via='author' and $3='confirmed' then responded_at else now() end
     where study_id=$1 and author_id=$2`, [id, authorId, status]);
  if (status === "confirmed") await q("update authors set needs_review=false where id=$1", [authorId]);
  await enrollFromStudy(id, [authorId]);
  refresh();
}
export async function markSent(id: string) {
  await requireAdmin();
  await q("update studies set sent_at=now() where id=$1", [id]);
  refresh();
}

/** Lien personnel transmis à la main par l'administrateur. */
export async function createPersonalLink(authorId: string, studyId: string | null): Promise<string | null> {
  await requireAdmin();
  const a = await getAuthor(authorId);
  if (!a || a.archived || (studyId && !(await studyAuthor(studyId, a.id)))) return null;
  return `${await baseUrl()}/a/${await newLink(a.id, studyId)}`;
}

// --- Sauvegardes
const attempt = async (run: () => Promise<unknown>): Promise<string> => {
  try { await run(); } catch (e) {
    if (e instanceof BadBackup) return e.message;
    console.error("Sauvegarde :", e);
    return "Ça n’a pas marché. Rien n’a été modifié.";
  }
  refresh();
  return "ok";
};
export async function backupNow(): Promise<string> {
  const me = await requireAdmin();
  return attempt(() => makeBackup("manual", me.name));
}
export async function restoreFrom(id: string): Promise<string> {
  const me = await requireAdmin();
  return attempt(() => restoreBackup(String(id), me.name));
}
/** Une première copie part tout de suite, pour vérifier que l'envoi marche. */
export async function setBackupMail(on: boolean): Promise<string> {
  const me = await requireAdmin();
  return attempt(async () => {
    if (on) {
      if (!(await mailCopy(await makeBackup("manual", me.name)))) throw new BadBackup("L’email n’est pas parti. La copie hebdomadaire n’est pas activée.");
      await setSetting("backup_mailed", new Date().toISOString());
    }
    await setSetting("backup_mail", on ? "on" : "off");
  });
}

// --- Réglages
export async function sendTestMail(): Promise<string> {
  const me = await requireAdmin();
  const ok = await sendMail({ to: [me.email], subject: "Author-matic : essai réussi", text: "L’envoi des emails fonctionne.", html: "<p>L’envoi des emails fonctionne.</p>" });
  return !ok ? "L’email n’est pas parti. Vérifiez l’adresse Gmail et son mot de passe d’application dans Vercel." : mailState() === "essai" ? "ok-essai" : "ok";
}
export async function savePublicUrl(_: string, form: FormData): Promise<string> {
  await requireAdmin();
  const url = String(form.get("url") ?? "").trim().replace(/\/+$/, "");
  if (url && !/^https?:\/\/[^\s/]+/.test(url)) return "Adresse invalide.";
  await setSetting("public_url", url);
  refresh();
  return "ok";
}
export async function renewToken(studyId: string | null) {
  await requireAdmin();
  if (studyId) await q("update studies set token=$2 where id=$1", [studyId, newToken()]);
  else await setSetting("portal_token", newToken());
  refresh();
}
