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
