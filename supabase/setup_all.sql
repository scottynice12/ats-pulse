-- ATS Pulse: full database setup (001 + 002 + 003 + 004 in order). For a NEW Supabase project: paste into the SQL Editor and click Run once.
-- Already ran the old 001-003 setup? Run only migrations/004_resume_builder.sql.

-- ===== 001_core_tables.sql =====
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

-- ===== 002_scoring.sql =====
-- 002_scoring.sql
-- The ATS scorer lives in the database. It reads the skills dictionary, finds
-- which skills a job asks for and which a resume shows, and writes the scan.
-- The Python analyzer only adds AI notes on top (save_ai_notes).

-- Skills found in a piece of text.
create or replace function public.detect_skills(txt text)
returns table (name text, category text, weight smallint)
language sql
stable
security invoker
set search_path = public
as $$
  select s.name, s.category, s.weight
  from public.skills s
  where txt ~* s.pattern
  order by s.weight desc, s.name;
$$;

-- Score one resume against one job and save it as a scan for the caller.
-- Security definer because scans has no insert policy; it checks access itself.
create or replace function public.run_scan(p_resume_id uuid, p_job_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid       uuid := auth.uid();
  v_resume    text;
  v_job       text;
  v_required  int;
  v_hit       int;
  v_score     smallint;
  v_matched   text[];
  v_missing   text[];
  v_extra     text[];
  v_by_cat    jsonb;
  v_id        uuid;
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '28000';
  end if;

  select body into v_resume from public.resumes
   where id = p_resume_id and (owner_id is null or owner_id = v_uid);
  select description into v_job from public.jobs
   where id = p_job_id and (owner_id is null or owner_id = v_uid);
  if v_resume is null or v_job is null then
    raise exception 'Resume or job not found' using errcode = 'P0002';
  end if;

  with req as (select * from public.detect_skills(v_job)),
       have as (select * from public.detect_skills(v_resume)),
       joined as (
         select r.name, r.category, r.weight, (h.name is not null) as hit
         from req r left join have h on h.name = r.name
       )
  select
    coalesce(sum(weight), 0),
    coalesce(sum(weight) filter (where hit), 0),
    coalesce(array_agg(name order by weight desc, name) filter (where hit), '{}'),
    coalesce(array_agg(name order by weight desc, name) filter (where not hit), '{}')
  into v_required, v_hit, v_matched, v_missing
  from joined;

  select coalesce(array_agg(h.name order by h.weight desc, h.name), '{}')
    into v_extra
  from public.detect_skills(v_resume) h
  where h.name not in (select name from public.detect_skills(v_job));

  select coalesce(jsonb_object_agg(category, jsonb_build_object('matched', matched, 'required', required)), '{}'::jsonb)
    into v_by_cat
  from (
    select r.category,
           count(*) filter (where h.name is not null) as matched,
           count(*) as required
    from public.detect_skills(v_job) r
    left join public.detect_skills(v_resume) h on h.name = r.name
    group by r.category
  ) c;

  -- A job that names no known skills can't be scored fairly: call it 0.
  v_score := case when v_required = 0 then 0 else round(100.0 * v_hit / v_required) end;

  insert into public.scans (owner_id, resume_id, job_id, score, matched_skills, missing_skills, extra_skills, by_category)
  values (v_uid, p_resume_id, p_job_id, v_score, v_matched, v_missing, v_extra, v_by_cat)
  returning id into v_id;

  return v_id;
end;
$$;

-- The Python analyzer's notes, saved onto the caller's own scan.
create or replace function public.save_ai_notes(
  p_scan_id uuid, p_ai_score smallint, p_summary text, p_suggestions text[], p_model text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.scans
     set ai_score = least(greatest(p_ai_score, 0), 100),
         ai_summary = left(p_summary, 2000),
         ai_suggestions = p_suggestions[1:5],
         ai_model = left(p_model, 60)
   where id = p_scan_id and owner_id = auth.uid();
  if not found then
    raise exception 'Scan not found' using errcode = 'P0002';
  end if;
end;
$$;

-- History with names attached, for the dashboard. security_invoker keeps the
-- scans/resumes/jobs RLS in force for whoever queries it.
create or replace view public.scan_history
with (security_invoker = true)
as
select s.id, s.created_at, s.score, s.ai_score,
       s.matched_skills, s.missing_skills,
       r.id as resume_id, r.candidate_name, r.headline,
       j.id as job_id, j.title as job_title, j.company
from public.scans s
join public.resumes r on r.id = s.resume_id
join public.jobs j on j.id = s.job_id;

-- Dashboard numbers for the caller: totals plus the skills most often missing.
create or replace function public.my_stats()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'scans', (select count(*) from public.scans where owner_id = auth.uid()),
    'avg_score', (select round(avg(score)) from public.scans where owner_id = auth.uid()),
    'best_score', (select max(score) from public.scans where owner_id = auth.uid()),
    'top_missing', coalesce((
      select jsonb_agg(jsonb_build_object('skill', skill, 'times', times) order by times desc, skill)
      from (
        select skill, count(*) as times
        from public.scans, unnest(missing_skills) as skill
        where owner_id = auth.uid()
        group by skill
        order by times desc, skill
        limit 6
      ) t
    ), '[]'::jsonb)
  );
$$;

-- Leaderboard of candidates for one job (the caller's scans only).
create or replace function public.job_leaderboard(p_job_id uuid)
returns table (candidate_name text, best_score smallint, scans bigint, last_scan timestamptz)
language sql
stable
security invoker
set search_path = public
as $$
  select r.candidate_name, max(s.score)::smallint, count(*), max(s.created_at)
  from public.scans s
  join public.resumes r on r.id = s.resume_id
  where s.job_id = p_job_id and s.owner_id = auth.uid()
  group by r.candidate_name
  order by 2 desc, 1;
$$;

revoke all on public.scan_history from anon;
grant select on public.scan_history to authenticated;

revoke all on function public.run_scan(uuid, uuid) from public, anon;
revoke all on function public.save_ai_notes(uuid, smallint, text, text[], text) from public, anon;
grant execute on function public.run_scan(uuid, uuid) to authenticated;
grant execute on function public.save_ai_notes(uuid, smallint, text, text[], text) to authenticated;
grant execute on function public.my_stats() to authenticated;
grant execute on function public.job_leaderboard(uuid) to authenticated;
grant execute on function public.detect_skills(text) to authenticated;

-- ===== 003_seed_fake_library.sql =====
-- 003_seed_fake_library.sql
-- The skills dictionary and a shared library of FAKE resumes and job posts.
-- Every person, company, email and phone number here is invented
-- (emails use example.com, phones use 555-01xx).

insert into public.skills (name, category, pattern, weight) values
  ('Python',            'language',  '\mpython\M', 4),
  ('JavaScript',        'language',  '\mjavascript\M|\mjs\M', 3),
  ('TypeScript',        'language',  '\mtypescript\M', 3),
  ('SQL',               'data',      '\msql\M', 4),
  ('Java',              'language',  '\mjava\M', 3),
  ('C#',                'language',  'c#|\mcsharp\M', 3),
  ('C++',               'language',  'c\+\+', 3),
  ('Go',                'language',  '\mgolang\M|\mgo (developer|language)', 2),
  ('HTML/CSS',          'language',  '\mhtml\M|\mcss\M', 1),
  ('React',             'framework', '\mreact(\.js)?\M', 3),
  ('Next.js',           'framework', '\mnext\.?js\M', 3),
  ('Node.js',           'framework', '\mnode(\.js)?\M', 2),
  ('FastAPI',           'framework', '\mfastapi\M', 2),
  ('Django',            'framework', '\mdjango\M', 2),
  ('Tailwind CSS',      'framework', '\mtailwind\M', 1),
  ('PostgreSQL',        'data',      '\mpostgres(ql)?\M', 3),
  ('Supabase',          'data',      '\msupabase\M', 2),
  ('Data pipelines',    'data',      '\metl\M|data pipelines?', 3),
  ('Excel',             'data',      '\mexcel\M|spreadsheets?', 1),
  ('Tableau / Power BI','data',      '\mtableau\M|power ?bi', 2),
  ('Pandas',            'data',      '\mpandas\M', 2),
  ('AWS',               'cloud',     '\maws\M|amazon web services', 3),
  ('Azure',             'cloud',     '\mazure\M', 2),
  ('Google Cloud',      'cloud',     '\mgcp\M|google cloud', 2),
  ('Docker',            'cloud',     '\mdocker\M|containers?', 2),
  ('Kubernetes',        'cloud',     '\mkubernetes\M|\mk8s\M', 2),
  ('Vercel',            'cloud',     '\mvercel\M', 1),
  ('CI/CD',             'practice',  'ci/cd|continuous integration|github actions', 2),
  ('Git',               'practice',  '\mgit\M|github', 2),
  ('REST APIs',         'practice',  '\mrest(ful)?\M|\mapis?\M', 3),
  ('Testing',           'practice',  'unit tests?|\mtesting\M|\mpytest\M|playwright|\mjest\M', 2),
  ('Agile',             'practice',  '\magile\M|\mscrum\M|sprints?', 1),
  ('Security',          'practice',  '\msecurity\M|\mowasp\M|row.level security|\mrls\M', 2),
  ('LLMs',              'ai',        '\mllms?\M|large language models?', 4),
  ('Prompt engineering','ai',        'prompt engineering|\mprompts?\M', 3),
  ('Gemini',            'ai',        '\mgemini\M', 2),
  ('OpenAI API',        'ai',        '\mopenai\M|\mgpt', 2),
  ('Machine learning',  'ai',        'machine learning|\mml\M|scikit|tensorflow|pytorch', 3),
  ('RAG',               'ai',        '\mrag\M|retrieval.augmented|vector (search|database)', 2),
  ('Communication',     'soft',      'communicat|presentations?|stakeholders?', 1),
  ('Leadership',        'soft',      '\mled\M|\mlead(ing|ership)?\M|mentor', 1),
  ('Customer focus',    'soft',      'customers?|clients?|user research', 1);

-- ── Fake job posts (shared library) ─────────────────────────────────────────
insert into public.jobs (owner_id, title, company, description) values
  (null, 'Junior AI Integration Engineer', 'Mesa Lantern Labs',
   'Mesa Lantern Labs is hiring a Junior AI Integration Engineer. Required: Python, SQL and experience calling LLMs through the Gemini or OpenAI API. You will write prompt engineering experiments, build data pipelines that feed models, and expose results through REST APIs. Nice to have: FastAPI, Docker, Git and GitHub Actions for CI/CD. Clear communication with non-technical stakeholders matters.'),
  (null, 'Full-Stack Developer (Next.js + Supabase)', 'Copperline Outfitters',
   'Copperline Outfitters needs a full-stack developer to own our customer portal. Must have TypeScript, React and Next.js, plus PostgreSQL through Supabase including row-level security. You will design SQL migrations, build REST APIs, deploy on Vercel and write Playwright tests. Tailwind CSS and Git required. You will work in agile sprints and talk to customers about what they need.'),
  (null, 'Data Analyst, Donor Insights', 'Saguaro Valley Foundation',
   'The Saguaro Valley Foundation is looking for a data analyst. You will write SQL against PostgreSQL, clean data in Python with Pandas, and build dashboards in Tableau or Power BI. Strong Excel skills expected. You will present findings to stakeholders and leadership every month and help design ETL data pipelines.'),
  (null, 'Cloud Support Engineer', 'Bluepeak Hosting Co.',
   'Bluepeak Hosting Co. wants a cloud support engineer. Requirements: AWS or Azure, Docker and Kubernetes, Linux scripting in Python, Git, and a working knowledge of security best practices (OWASP). You will automate deployments with CI/CD, troubleshoot customer issues and document fixes clearly.');

-- ── Fake resumes (shared library) ───────────────────────────────────────────
insert into public.resumes (owner_id, candidate_name, headline, body, is_fictional) values
  (null, 'Jordan Vale', 'CS student, AI side projects',
   'Jordan Vale · Phoenix, AZ · jordan.vale@example.com · (602) 555-0142
Computer science junior. Built a resume scoring bot in Python that calls the Gemini API with structured prompts and returns JSON. Wrote prompt engineering tests to compare model answers. Comfortable with Git and GitHub, basic SQL, and REST APIs. Presented the project to a campus club of 40 students.
Skills: Python, Gemini, prompts, SQL, Git, REST APIs, communication.', true),
  (null, 'Priya Castellano', 'Front-end developer, 2 years',
   'Priya Castellano · Tempe, AZ · priya.c@example.com · (480) 555-0177
Front-end developer for two years at a small agency. Built React and Next.js sites in TypeScript with Tailwind. Deployed on Vercel. Wrote Jest unit tests. Worked in agile sprints and met clients weekly to review designs.
Skills: TypeScript, JavaScript, React, Next.js, Tailwind CSS, HTML/CSS, Vercel, Git, testing, customers.', true),
  (null, 'Marcus Oyelaran', 'Back-end and data engineer',
   'Marcus Oyelaran · Mesa, AZ · m.oyelaran@example.org · (623) 555-0119
Three years building ETL data pipelines in Python and SQL on PostgreSQL. Built REST APIs with FastAPI and Django, packaged in Docker, deployed on AWS with GitHub Actions CI/CD. Set up row-level security on Supabase for an internal tool. Mentored two interns.
Skills: Python, SQL, PostgreSQL, Supabase, FastAPI, Django, Docker, AWS, CI/CD, security, leadership.', true),
  (null, 'Avery Kincaid', 'Analytics intern',
   'Avery Kincaid · Glendale, AZ · avery.k@example.net · (602) 555-0108
Analytics intern at a regional nonprofit. Cleaned donor data in Excel and Python with Pandas, wrote SQL queries, and built a Tableau dashboard that leadership reviews monthly. Presented results to stakeholders.
Skills: Excel, Python, Pandas, SQL, Tableau, presentations, stakeholders.', true),
  (null, 'Sam Ritchey', 'IT help desk to cloud',
   'Sam Ritchey · Chandler, AZ · sam.ritchey@example.com · (480) 555-0163
Two years on an IT help desk supporting 300 users. Earned an AWS cloud practitioner certificate. Wrote small Python scripts to automate account setup. Learning Docker containers at home. Known for clear communication with customers.
Skills: AWS, Python, Docker, customers, communication.', true),
  (null, 'Lena Fairbanks', 'ML research assistant',
   'Lena Fairbanks · Flagstaff, AZ · lena.f@example.org · (928) 555-0131
Research assistant in a university machine learning lab. Trained PyTorch models, built a RAG prototype with a vector database and an OpenAI API backend, and wrote pytest tests. Comfortable in Python, SQL and Git. Led a weekly reading group.
Skills: Python, machine learning, PyTorch, RAG, OpenAI API, LLMs, SQL, Git, testing, leadership.', true);

-- ===== 004_resume_builder.sql =====
-- 004_resume_builder.sql
-- Writing fake resumes in the app: where each one came from, editing your own,
-- and a second fake-only rule for phone numbers.

-- Where a resume came from: a shared sample, typed in, the builder, or Gemini.
alter table public.resumes
  add column if not exists source text not null default 'manual'
    check (source in ('sample', 'manual', 'builder', 'ai')),
  add column if not exists updated_at timestamptz not null default now();
update public.resumes set source = 'sample' where owner_id is null;

-- Phone numbers must be fake too: any US-style number needs 555 as its middle
-- three digits, e.g. (602) 555-0142. Lookahead keeps 555 numbers allowed.
create or replace function public.has_real_looking_phone(body text)
returns boolean
language sql
immutable
as $$
  select body ~ '\(?\m\d{3}\)?[ .-]?(?!555)\d{3}[ .-]\d{4}\M';
$$;

alter table public.resumes
  add constraint resumes_no_real_phones check (not public.has_real_looking_phone(body));

-- Edit your own fake resumes (shared samples stay read-only).
create policy "edit own resumes" on public.resumes
  for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());
grant update (candidate_name, headline, body, is_fictional, source, updated_at) on public.resumes to authenticated;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger resumes_touch_updated_at
  before update on public.resumes
  for each row execute function public.touch_updated_at();

-- One candidate's scan record: best and latest score per job (caller's scans only).
create or replace function public.resume_scan_summary(p_resume_id uuid)
returns table (job_id uuid, job_title text, company text, best_score smallint, last_score smallint, scans bigint, last_scan timestamptz, last_scan_id uuid)
language sql
stable
security invoker
set search_path = public
as $$
  select j.id, j.title, j.company,
         max(s.score)::smallint,
         (array_agg(s.score order by s.created_at desc))[1]::smallint,
         count(*),
         max(s.created_at),
         (array_agg(s.id order by s.created_at desc))[1]
  from public.scans s
  join public.jobs j on j.id = s.job_id
  where s.resume_id = p_resume_id and s.owner_id = auth.uid()
  group by j.id, j.title, j.company
  order by 4 desc, 2;
$$;

grant execute on function public.resume_scan_summary(uuid) to authenticated;
grant execute on function public.has_real_looking_phone(text) to authenticated;
grant execute on function public.has_real_looking_email(text) to authenticated;
