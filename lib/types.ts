export type Interest = { entity: string; category: number; recipient: "me" | "institution" | ""; comment: string };
export type Support = { entity: string; comment: string };
export type Coi = "unknown" | "none" | "some";

export type Profile = {
  title: string;
  first_name: string;
  last_name: string;
  degrees: string;
  emails: string;
  country: string;
  center: string;
  group_type: number | null;
  affiliations: string[];
  coi: Coi;
  interests: Interest[];
  coi_statement: string;
  /** Absent des versions enregistrées avant son ajout. */
  orcid?: string;
};
/** Personne du même nom trouvée dans le répertoire public ORCID. */
export type OrcidHint = { orcid: string; name: string; places: string[] };

export type Center = { name: string; country: string; group_type: number | null; affiliations: string[] };

export type Author = Profile & {
  id: string;
  registries: string[];
  orcid: string;
  /** Trouvé tout seul, et confirmé par personne pour l'instant. */
  orcid_auto: boolean;
  orcid_checked: string | null;
  orcid_hints: OrcidHint[];
  center_raw: string;
  note: string;
  needs_review: boolean;
  archived: boolean;
  verified_at: string | null;
  verified_by: string;
  updated_at: string;
  created_at: string;
};

export type ResponseStatus = "pending" | "confirmed" | "declined" | "requested";

export type Study = {
  id: string;
  token: string;
  title: string;
  collective: string;
  journal: string;
  manuscript_number: string;
  state: "active" | "done";
  mail_subject: string;
  mail_body: string;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
};

export type StudyAuthor = {
  study_id: string;
  author_id: string;
  position: number;
  status: ResponseStatus;
  responded_at: string | null;
  via: "" | "author" | "admin";
  support: Support[];
  /** Fiche telle que certifiée par l'auteur : c'est elle qui alimente l'ICMJE. */
  snapshot: Profile | null;
};

export type Change = {
  id: string;
  author_id: string;
  at: string;
  source: "author" | "admin" | "import";
  summary: string;
  actor: string;
  before: Profile | null;
  after: Profile;
};

export const PROFILE_KEYS = [
  "title", "first_name", "last_name", "degrees", "emails", "country", "center",
  "group_type", "affiliations", "coi", "interests", "coi_statement", "orcid",
] as const;

export function toProfile(a: Profile): Profile {
  return Object.fromEntries(PROFILE_KEYS.map((k) => [k, a[k]])) as unknown as Profile;
}
