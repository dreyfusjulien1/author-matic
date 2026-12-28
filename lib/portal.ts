import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { q } from "./db.ts";
import { ensureSetting, getSetting } from "./repo.ts";
import type { Study } from "./types.ts";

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
