import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/supabase/server';
import { Chip, Page, Panel, ScoreRing } from '@/components/ui';

type Cat = Record<string, { matched: number; required: number }>;
const CAT_LABEL: Record<string, string> = {
  language: 'Languages', framework: 'Frameworks', data: 'Data', cloud: 'Cloud', ai: 'AI', practice: 'Practices', soft: 'People skills',
};

export default async function ScanReport({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await db();
  const { data: scan } = await supabase
    .from('scans')
    .select('id, created_at, score, matched_skills, missing_skills, extra_skills, by_category, ai_score, ai_summary, ai_suggestions, ai_model, resume_id, job_id, resumes(candidate_name, headline, body), jobs(title, company, description)')
    .eq('id', id)
    .maybeSingle();
  // Row-level security: someone else's scan id simply comes back empty.
  if (!scan) notFound();

  const resume = scan.resumes as unknown as { candidate_name: string; headline: string | null; body: string };
  const job = scan.jobs as unknown as { title: string; company: string; description: string };
  const { data: board } = await supabase.rpc('job_leaderboard', { p_job_id: scan.job_id });
  const cats = Object.entries((scan.by_category ?? {}) as Cat).sort((a, b) => b[1].required - a[1].required);

  return (
    <Page title={resume.candidate_name} subtitle={<Link href={`/library/resumes/${scan.resume_id}`} className="font-semibold text-pulse underline">Open this candidate’s full resume</Link>} action={<Link href={`/scan?job=${scan.job_id}`} className="text-sm font-semibold text-pulse underline">Scan another candidate for this job</Link>}>
      <p className="-mt-4 mb-6 text-soft">
        vs. <strong className="text-ink">{job.title}</strong> at {job.company} · {new Date(scan.created_at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}
      </p>

      <div className="grid gap-6 lg:grid-cols-[auto_minmax(0,1fr)]">
        <Panel className="flex flex-row items-center justify-center gap-6 lg:flex-col">
          <ScoreRing score={scan.score} label="SQL skill match" />
          {scan.ai_score != null && <ScoreRing score={scan.ai_score} size={100} label="AI opinion" />}
        </Panel>

        <Panel>
          <h2 className="font-display text-xl font-bold">Skills the job asks for</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {scan.matched_skills.map((s: string) => <Chip key={s} tone="hit">✓ {s}</Chip>)}
            {scan.missing_skills.map((s: string) => <Chip key={s} tone="miss">✗ {s}</Chip>)}
            {scan.matched_skills.length + scan.missing_skills.length === 0 && <p className="text-soft">This job post names none of the skills in the dictionary, so it can’t be scored.</p>}
          </div>
          {scan.extra_skills.length > 0 && (
            <>
              <h3 className="mt-5 text-sm font-semibold text-soft">Also on the resume (not asked for)</h3>
              <div className="mt-2 flex flex-wrap gap-2">{scan.extra_skills.map((s: string) => <Chip key={s} tone="plain">{s}</Chip>)}</div>
            </>
          )}
          {cats.length > 0 && (
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              {cats.map(([c, v]) => (
                <div key={c} className="flex items-center gap-3 text-sm">
                  <span className="w-28 shrink-0 text-soft">{CAT_LABEL[c] ?? c}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-line"><span className="block h-full bg-ink" style={{ width: `${(v.matched / v.required) * 100}%` }} /></span>
                  <span className="w-10 text-right tabular-nums">{v.matched}/{v.required}</span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel>
          <h2 className="font-display text-xl font-bold">AI notes</h2>
          {scan.ai_summary ? (
            <>
              <p className="mt-2">{scan.ai_summary}</p>
              {scan.ai_suggestions && scan.ai_suggestions.length > 0 && (
                <ul className="mt-3 list-disc space-y-1 pl-5">{scan.ai_suggestions.map((s: string) => <li key={s}>{s}</li>)}</ul>
              )}
              <p className="mt-3 text-xs text-soft">From the Python analyzer · {scan.ai_model}</p>
            </>
          ) : (
            <p className="mt-2 text-soft">No AI notes on this scan. Start the Python analyzer (see README) to add them to new scans.</p>
          )}
        </Panel>

        <Panel>
          <h2 className="font-display text-xl font-bold">Candidates for this job</h2>
          <ol className="mt-3 space-y-2">
            {(board ?? []).map((b: { candidate_name: string; best_score: number; scans: number }, i: number) => (
              <li key={b.candidate_name} className={`flex items-center justify-between gap-3 ${b.candidate_name === resume.candidate_name ? 'font-semibold' : ''}`}>
                <span className="truncate">{i + 1}. {b.candidate_name}</span>
                <span className="tabular-nums">{b.best_score}%</span>
              </li>
            ))}
          </ol>
        </Panel>
      </div>

      <details className="mt-6 rounded-2xl border border-line p-5">
        <summary className="cursor-pointer font-semibold">Show the resume and the job post</summary>
        <div className="mt-4 grid gap-6 md:grid-cols-2">
          <pre className="whitespace-pre-wrap break-words font-sans text-sm text-soft">{resume.body}</pre>
          <pre className="whitespace-pre-wrap break-words font-sans text-sm text-soft">{job.description}</pre>
        </div>
      </details>
    </Page>
  );
}
