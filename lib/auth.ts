import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { online, q } from "./db.ts";
import { ensureSetting, getSetting } from "./repo.ts";

export type Admin = { id: string; name: string; email: string; password: string; invite_until: string | null; last_login: string | null };

const COOKIE = "am_session";
const DAYS = 30;
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

// --- Mots de passe
export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}
export function matches(password: string, stored: string) {
  // Même durée de calcul quand le compte n'existe pas, pour ne pas révéler les emails connus.
  const [salt, hash] = (stored || "0:").split(":");
  return same(scryptSync(password, salt, 64).toString("hex"), hash);
}

// --- Session : liée au compte et à son mot de passe. Changer le mot de passe déconnecte les autres appareils.
const secret = () => ensureSetting("session_secret", () => randomBytes(32).toString("hex"));
const mac = async (a: Pick<Admin, "id" | "password">, until: string) =>
  createHmac("sha256", await secret()).update(`${a.id}.${until}.${a.password}`).digest("hex");

export async function openSession(a: Pick<Admin, "id" | "password">) {
  const until = String(Date.now() + DAYS * 864e5);
  (await cookies()).set(COOKIE, `${a.id}.${until}.${await mac(a, until)}`, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: DAYS * 86400, secure: !!process.env.VERCEL,
  });
}
export const closeSession = async () => (await cookies()).delete(COOKIE);

export const currentAdmin = cache(async (): Promise<Admin | null> => {
  const [id, until, sig] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
  if (!sig || !/^[0-9a-f-]{36}$/.test(id) || !(Number(until) > Date.now())) return null;
  const [a] = await q<Admin>("select * from admins where id=$1 and password<>''", [id]);
  return a && same(sig, await mac(a, until)) ? a : null;
});
export const isAdmin = async () => !!(await currentAdmin());
export async function requireAdmin(): Promise<Admin> {
  return (await currentAdmin()) ?? redirect("/connexion");
}

// --- Comptes
export const listAdmins = () => q<Admin>("select * from admins order by created_at");
/** Le premier compte se crée uniquement sur l'ordinateur : en ligne, un inconnu pourrait arriver avant vous. */
export async function setupState(): Promise<"ready" | "first" | "legacy" | "closed"> {
  if ((await q("select 1 from admins where password<>'' limit 1")).length) return "ready";
  return online() ? "closed" : (await getSetting("password")) ? "legacy" : "first";
}

// --- Invitations : le lien n'est affiché qu'une fois, seule son empreinte est gardée.
export const INVITE_DAYS = 7;
export async function newInvite(id: string) {
  const token = randomBytes(24).toString("base64url");
  await q(`update admins set invite=$2, invite_until=now() + interval '${INVITE_DAYS} days' where id=$1`, [id, sha(token)]);
  return token;
}
export const findInvite = async (token: string) =>
  token.length < 20 ? undefined : (await q<Admin>("select * from admins where invite=$1 and invite_until>now()", [sha(token)]))[0];
export const redeemInvite = async (token: string, password: string) =>
  token.length < 20 ? undefined : (await q<Admin>("update admins set password=$2, invite='', invite_until=null, last_login=now() where invite=$1 and invite_until>now() returning *", [sha(token), hashPassword(password)]))[0];

// --- Essais de connexion : au-delà de la limite, 15 minutes d'attente.
export async function tooMany(email: string): Promise<{ blocked: boolean; clear: () => Promise<unknown> }> {
  const h = await headers(), ip = (h.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  const keys = [[sha(`ip ${ip}`), 20], [sha(`ip+email ${ip} ${email}`), 8]] as const;
  let blocked = false;
  for (const [key, max] of keys) {
    const [{ count }] = await q<{ count: number }>(
      `insert into attempts as a (key, count, until) values ($1, 1, now() + interval '15 minutes')
       on conflict (key) do update set count=case when a.until<now() then 1 else a.count+1 end,
         until=case when a.until<now() then excluded.until else a.until end returning count`, [key]);
    if (count > max) blocked = true;
  }
  return { blocked, clear: () => q("delete from attempts where key=any($1::text[]) or until<now()", [keys.map(([k]) => k)]) };
}
