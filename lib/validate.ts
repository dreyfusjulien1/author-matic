import { z } from "zod";
import { cleanOrcid } from "./orcid.ts";
import type { Profile, Support } from "./types.ts";

const text = (max: number) => z.string().trim().max(max);
const interest = z.object({
  entity: text(200).min(1), category: z.number().int().min(2).max(13),
  recipient: z.enum(["me", "institution", ""]), comment: text(500),
});
const profile = z.object({
  title: text(20), first_name: text(100), last_name: text(100).min(1), degrees: text(100), emails: text(300),
  country: text(100), center: text(200), group_type: z.number().int().min(1).max(7).nullable(),
  affiliations: z.array(text(500)).max(10).transform((a) => a.filter(Boolean)),
  coi: z.enum(["unknown", "none", "some"]), interests: z.array(interest).max(600), coi_statement: text(6000),
  orcid: text(100).refine((s) => cleanOrcid(s) !== null).transform((s) => cleanOrcid(s)!).optional(),
});
const who = profile.pick({ first_name: true, last_name: true, emails: true, country: true, center: true, affiliations: true });
export const cleanWho = (input: unknown) => who.parse(input);
const support = z.array(z.object({ entity: text(200).min(1), comment: text(500) })).max(50);

export function cleanProfile(input: unknown): Profile {
  const p = profile.parse(input);
  if (p.coi !== "some") return { ...p, interests: [], coi_statement: "" };
  if (!p.interests.length) throw new Error("Interests expected");
  return p;
}
export const cleanSupport = (input: unknown): Support[] => support.parse(input);
