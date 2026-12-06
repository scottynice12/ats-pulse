import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/supabase/server';
import { Chip, Page, Panel } from '@/components/ui';
import { EditResume } from './EditResume';
import { QuickScan } from './QuickScan';

const SOURCE_LABEL: Record<string, string> = {
  sample: 'Shared sample', manual: 'Typed in by you', builder: 'Built by you', ai: 'Written by Gemini',
};

type Summary = { job_id: string; job_title: string; company: string; best_score: number; last_score: number; scans: number; last_scan: string; last_scan_id: string };

export default async function CandidatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await db();
  const { data: resume } = await supabase
    .from('resumes')
    .select('id, candidate_name, headline, body, owner_id, source, created_at, updated_at')
    .eq('id', id)
    .maybeSingle();
  // RLS: someone else's private resume comes back empty, same as a bad id.
  if (!resume) notFound();

  const [{ data: auth }, { data: seen }, { data: summary }, { data: jobs }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.rpc('detect_skills', { txt: resume.body }),
    supabase.rpc('resume_scan_summary', { p_resume_id: id }),
    supabase.from('jobs').select('id, title, company').order('title'),
  ]);
  const mine = resume.owner_id !== null && resume.owner_id === auth.user?.id;
  const rows = (summary ?? []) as Summary[];
  const skills = (seen ?? []) as { name: string; category: string }[];

  return (
    <Page title={resume.candidate_name} action={<Link href="/library" className="text-sm font-semibold text-pulse underline">Back to the fake library</Link>}>
      <div className="-mt-4 mb-6 flex flex-wrap items-center gap-2 text-soft">
        {resume.headline && <span>{resume.headline}</span>}
        <Chip tone="plain">{SOURCE_LABEL[resume.source] ?? resume.source}</Chip>
        <Chip tone="plain">Fictional</Chip>
        {mine && <span className="text-sm">Updated {new Date(resume.updated_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Panel>
          <h2 className="font-display text-xl font-bold">Resume</h2>
          {mine ? (
            <EditResume id={resume.id} name={resume.candidate_name} headline={resume.headline ?? ''} body={resume.body} />
          ) : (
            <>
              <pre className="mt-3 whitespace-pre-wrap break-words font-sans leading-relaxed">{resume.body}</pre>
              <p className="mt-3 text-sm text-soft">Shared samples are read-only. Write your own in the builder to edit one.</p>
            </>
          )}
        </Panel>

        <div className="space-y-6">
          <Panel>
            <h2 className="font-display text-xl font-bold">Scan this candidate</h2>
            <QuickScan resumeId={resume.id} jobs={jobs ?? []} />
          </Panel>

          <Panel>
            <h2 className="font-display text-xl font-bold">What the scanner sees</h2>
            <p className="mt-1 text-sm text-soft">{skills.length} skill{skills.length === 1 ? '' : 's'} from the dictionary found in this resume.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {skills.map((s) => <Chip key={s.name} tone="hit">{s.name}</Chip>)}
              {skills.length === 0 && <span className="text-soft">None yet. Add skills like Python, SQL or React to the text.</span>}
            </div>
          </Panel>

          <Panel>
            <h2 className="font-display text-xl font-bold">Scan record</h2>
            {rows.length === 0 ? (
              <p className="mt-2 text-soft">You haven’t scanned this candidate yet.</p>
            ) : (
              <div className="scroll mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-soft">
                      <th className="py-2 font-semibold">Job</th>
                      <th className="py-2 text-right font-semibold">Best</th>
                      <th className="py-2 text-right font-semibold">Latest</th>
                      <th className="py-2 text-right font-semibold">Scans</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.job_id} className="border-b border-line">
                        <td className="py-2">
                          <Link href={`/scans/${r.last_scan_id}`} className="font-semibold hover:underline">{r.job_title}</Link>
                          <span className="block text-soft">{r.company}</span>
                        </td>
                        <td className="py-2 text-right font-semibold tabular-nums">{r.best_score}%</td>
                        <td className="py-2 text-right tabular-nums">{r.last_score}%</td>
                        <td className="py-2 text-right tabular-nums">{r.scans}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      </div>
    </Page>
  );
}
