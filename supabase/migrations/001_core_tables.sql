-- 001_core_tables.sql
-- Accounts, the fake-resume library, job posts, the skills dictionary and scans.
-- Every table has row-level security: a recruiter only ever sees their own rows
-- plus the shared sample library (owner_id is null).

create extension if not exists citext;

-- ── Profiles: one per login, holds the unique username ──────────────────────
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  username    citext not null unique
              check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text check (char_length(display_name) <= 60),
  created_at  timestamptz not null default now()
);

-- New auth user → profile row, username taken from the signup metadata.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    lower(new.raw_user_meta_data ->> 'username'),
    coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'username')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── The fake-resume rule, enforced by the database ──────────────────────────
-- A resume must be marked fictional, and any email address in it must use a
-- reserved example domain (example.com / .org / .net or *.test). Phone numbers
-- are the app's job (it asks for 555 numbers); emails are the easy tell.
create or replace function public.has_real_looking_email(body text)
returns boolean
language sql
immutable
as $$
  select exists (
    select 1
    from regexp_matches(body, '[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})', 'g') as m
    where lower(m[1]) !~ '(^|\.)example\.(com|org|net)$'
      and lower(m[1]) !~ '\.test$'
  );
$$;

create table public.resumes (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid references public.profiles (id) on delete cascade, -- null = shared sample
  candidate_name text not null check (char_length(candidate_name) between 2 and 80),
  headline      text check (char_length(headline) <= 120),
  body          text not null check (char_length(body) between 80 and 20000),
  is_fictional  boolean not null default false,
  created_at    timestamptz not null default now(),
  constraint resumes_must_be_fictional check (is_fictional),
  constraint resumes_no_real_emails check (not public.has_real_looking_email(body))
);
create index resumes_owner_idx on public.resumes (owner_id);

create table public.jobs (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid references public.profiles (id) on delete cascade, -- null = shared sample
  title       text not null check (char_length(title) between 2 and 120),
  company     text not null check (char_length(company) between 1 and 80),
  description text not null check (char_length(description) between 80 and 20000),
  created_at  timestamptz not null default now()
);
create index jobs_owner_idx on public.jobs (owner_id);

-- ── Skills dictionary: what the SQL scorer looks for ────────────────────────
-- pattern is a case-insensitive Postgres regex; \m and \M are word boundaries.
create table public.skills (
  id        serial primary key,
  name      text not null unique,
  category  text not null check (category in ('language', 'framework', 'data', 'cloud', 'ai', 'practice', 'soft')),
  pattern   text not null,
  weight    smallint not null default 2 check (weight between 1 and 5)
);

-- ── Scans: one resume checked against one job ───────────────────────────────
create table public.scans (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references public.profiles (id) on delete cascade,
  resume_id       uuid not null references public.resumes (id) on delete cascade,
  job_id          uuid not null references public.jobs (id) on delete cascade,
  score           smallint not null check (score between 0 and 100),
  matched_skills  text[] not null default '{}',
  missing_skills  text[] not null default '{}',
  extra_skills    text[] not null default '{}',
  by_category     jsonb not null default '{}'::jsonb,
  -- Filled in afterwards by the Python analyzer, when it is configured.
  ai_score        smallint check (ai_score between 0 and 100),
  ai_summary      text,
  ai_suggestions  text[],
  ai_model        text,
  created_at      timestamptz not null default now()
);
create index scans_owner_created_idx on public.scans (owner_id, created_at desc);
create index scans_job_idx on public.scans (job_id);

-- ── Row-level security ──────────────────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.resumes  enable row level security;
alter table public.jobs     enable row level security;
alter table public.skills   enable row level security;
alter table public.scans    enable row level security;

create policy "own profile" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "update own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "read samples and own resumes" on public.resumes
  for select to authenticated using (owner_id is null or owner_id = auth.uid());
create policy "add own resumes" on public.resumes
  for insert to authenticated with check (owner_id = auth.uid());
create policy "delete own resumes" on public.resumes
  for delete to authenticated using (owner_id = auth.uid());

create policy "read samples and own jobs" on public.jobs
  for select to authenticated using (owner_id is null or owner_id = auth.uid());
create policy "add own jobs" on public.jobs
  for insert to authenticated with check (owner_id = auth.uid());
create policy "delete own jobs" on public.jobs
  for delete to authenticated using (owner_id = auth.uid());

create policy "anyone signed in reads skills" on public.skills
  for select to authenticated using (true);

create policy "read own scans" on public.scans
  for select to authenticated using (owner_id = auth.uid());
create policy "delete own scans" on public.scans
  for delete to authenticated using (owner_id = auth.uid());
-- No insert or update policy on scans: rows are only written by public.run_scan
-- and public.save_ai_notes (002), so a score always comes from the scorer.

-- ── Table access for the Data API ───────────────────────────────────────────
-- Granted explicitly (newer Supabase projects don't auto-grant new tables).
-- Signed-out visitors (anon) get nothing; RLS above narrows what signed-in
-- users can reach.
revoke all on public.profiles, public.resumes, public.jobs, public.skills, public.scans from anon;
grant usage on schema public to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, delete on public.resumes to authenticated;
grant select, insert, delete on public.jobs to authenticated;
grant select on public.skills to authenticated;
grant select, delete on public.scans to authenticated;
