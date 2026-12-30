export const SCHEMA = /* sql */ `
create table if not exists authors (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  first_name text not null default '',
  last_name text not null,
  degrees text not null default '',
  emails text not null default '',
  country text not null default '',
  center text not null default '',
  center_raw text not null default '',
  group_type smallint check (group_type between 1 and 7),
  affiliations jsonb not null default '[]',
  coi text not null default 'unknown' check (coi in ('unknown','none','some')),
  interests jsonb not null default '[]',
  coi_statement text not null default '',
  note text not null default '',
  needs_review boolean not null default false,
  archived boolean not null default false,
  verified_at timestamptz,
  verified_by text not null default '',
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create table if not exists studies (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  title text not null,
  collective text not null default '',
  journal text not null default '',
  manuscript_number text not null default '',
  state text not null default 'active' check (state in ('active','done')),
  mail_subject text not null default '',
  mail_body text not null default '',
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists study_authors (
  study_id uuid not null references studies(id) on delete cascade,
  author_id uuid not null references authors(id) on delete cascade,
  position integer not null,
  status text not null default 'pending' check (status in ('pending','confirmed','declined','requested')),
  responded_at timestamptz,
  via text not null default '',
  support jsonb not null default '[]',
  snapshot jsonb,
  primary key (study_id, author_id)
);
create index if not exists study_authors_author on study_authors(author_id);
create table if not exists changes (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references authors(id) on delete cascade,
  at timestamptz not null default now(),
  source text not null check (source in ('author','admin','import')),
  summary text not null,
  before jsonb,
  after jsonb not null
);
create index if not exists changes_author on changes(author_id, at desc);
create index if not exists changes_at on changes(at desc);
create table if not exists settings (key text primary key, value text not null);
create table if not exists admins (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique check (email = lower(email)),
  password text not null default '',
  invite text not null default '',
  invite_until timestamptz,
  last_login timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists attempts (key text primary key, count integer not null, until timestamptz not null);
create table if not exists author_links (
  token text primary key,
  author_id uuid not null references authors(id) on delete cascade,
  study_id uuid references studies(id) on delete cascade,
  until timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists author_links_author on author_links(author_id);
-- Toutes les fiches présentes au moment de cet ajout sont celles de TRIGISTRY ; les suivantes choisissent.
alter table authors add column if not exists registries jsonb not null default '["TRIGISTRY"]';
alter table authors alter column registries set default '[]';
create table if not exists backups (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  checked_at timestamptz not null default now(),
  reason text not null check (reason in ('auto','manual','before','file')),
  actor text not null default '',
  authors integer not null,
  studies integer not null,
  size integer not null,
  hash text not null,
  data bytea not null
);
create index if not exists backups_at on backups(at desc);
alter table changes add column if not exists actor text not null default '';
alter table authors add column if not exists orcid text not null default '';
alter table authors add column if not exists orcid_auto boolean not null default false;
alter table authors add column if not exists orcid_checked timestamptz;
alter table authors add column if not exists orcid_hints jsonb not null default '[]';
alter table authors add column if not exists orcid_level smallint not null default 0;
`;
