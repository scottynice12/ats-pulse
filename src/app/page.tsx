import Link from 'next/link';
import { db } from '@/lib/supabase/server';
import { Chip, LinkButton, Page, Panel } from '@/components/ui';

type Stats = { scans: number; avg_score: number | null; best_score: number | null; top_missing: { skill: string; times: number }[] };
type Row = { id: string; created_at: string; score: number; ai_score: number | null; candidate_name: string; job_title: string; company: string };

export default async function Dashboard() {
  const supabase = await db();
  const [{ data: stats }, { data: history }] = await Promise.all([
    supabase.rpc('my_stats'),
    supabase.from('scan_history').select('id, created_at, score, ai_score, candidate_name, job_title, company').order('created_at', { ascending: false }).limit(25),
  ]);
  const s = (stats ?? { scans: 0, avg_score: null, best_score: null, top_missing: [] }) as Stats;
  const rows = (history ?? []) as Row[];

  return (
    <Page title="Your scans" action={<LinkButton href="/scan">New scan</LinkButton>}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Figure label="Scans run" value={String(s.scans)} />
        <Figure label="Average match" value={s.avg_score == null ? '—' : `${s.avg_score}%`} />
        <Figure label="Best match" value={s.best_score == null ? '—' : `${s.best_score}%`} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel>
          <h2 className="font-display text-xl font-bold">History</h2>
          {rows.length === 0 ? (
            <p className="mt-3 text-soft">
              No scans yet. <Link className="font-semibold text-pulse underline" href="/scan">Run your first one</Link> with a fake candidate from the library.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {rows.map((r) => (
                <li key={r.id}>
                  <Link href={`/scans/${r.id}`} className="flex items-center justify-between gap-4 py-3 hover:opacity-80">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{r.candidate_name}</span>
                      <span className="block truncate text-sm text-soft">{r.job_title} · {r.company}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-3">
                      <span className="hidden text-sm text-soft sm:inline">{new Date(r.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                      <Bar score={r.score} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <h2 className="font-display text-xl font-bold">Skills most often missing</h2>
          <p className="mt-1 text-sm text-soft">Across all your scans. Counted in SQL by <code>my_stats()</code>.</p>
          {s.top_missing.length === 0 ? (
            <p className="mt-3 text-soft">Shows up after your first scan.</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {s.top_missing.map((m) => (
                <li key={m.skill} className="flex items-center justify-between gap-3">
                  <Chip tone="miss">{m.skill}</Chip>
                  <span className="text-sm text-soft tabular-nums">{m.times}×</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </Page>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line p-4">
      <div className="font-display text-3xl font-bold">{value}</div>
      <div className="text-sm text-soft">{label}</div>
    </div>
  );
}

function Bar({ score }: { score: number }) {
  const tone = score >= 70 ? 'bg-hit' : score >= 45 ? 'bg-pulse' : 'bg-miss';
  return (
    <span className="flex w-28 items-center gap-2">
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-line">
        <span className={`block h-full ${tone}`} style={{ width: `${score}%` }} />
      </span>
      <span className="w-10 text-right font-semibold tabular-nums">{score}%</span>
    </span>
  );
}
