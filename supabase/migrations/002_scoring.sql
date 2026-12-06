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
