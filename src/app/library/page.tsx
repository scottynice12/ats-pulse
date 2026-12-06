import Link from 'next/link';
import { db } from '@/lib/supabase/server';
import { LinkButton, Page, Panel } from '@/components/ui';
import { AddForms } from './AddForms';
import { deleteItem } from './actions';

export default async function Library() {
  const supabase = await db();
  const [{ data: resumes }, { data: jobs }] = await Promise.all([
    supabase.from('resumes').select('id, candidate_name, headline, owner_id, source').order('owner_id', { nullsFirst: true }).order('candidate_name'),
    supabase.from('jobs').select('id, title, company, owner_id').order('owner_id', { nullsFirst: true }).order('title'),
  ]);

  return (
    <Page title="Fake library" action={<LinkButton href="/library/new">Write a fake resume</LinkButton>}>
      <p className="-mt-3 mb-6 max-w-prose text-soft">
        Every candidate here is invented. Click a name to read the full resume and its scan record. The shared samples are for everyone; the ones you add are visible only to you.
        The database refuses any resume not marked fictional or with an email outside example.com.
      </p>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel>
          <h2 className="font-display text-xl font-bold">Fake candidates</h2>
          <ul className="mt-3 divide-y divide-line">
            {(resumes ?? []).map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <Link href={`/library/resumes/${r.id}`} className="block truncate font-semibold hover:underline">{r.candidate_name}</Link>
                  <span className="block truncate text-sm text-soft">{r.headline ?? '—'} · {r.owner_id ? (r.source === 'ai' ? 'yours, written by Gemini' : 'yours') : 'shared sample'}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <Link href={`/scan?resume=${r.id}`} className="rounded-lg px-2 py-1 text-sm font-semibold text-pulse hover:bg-bg">Scan</Link>
                  {r.owner_id && <DeleteButton id={r.id} kind="resume" />}
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel>
          <h2 className="font-display text-xl font-bold">Job posts</h2>
          <ul className="mt-3 divide-y divide-line">
            {(jobs ?? []).map((j) => (
              <li key={j.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{j.title}</span>
                  <span className="block truncate text-sm text-soft">{j.company} · {j.owner_id ? 'yours' : 'shared sample'}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <Link href={`/scan?job=${j.id}`} className="rounded-lg px-2 py-1 text-sm font-semibold text-pulse hover:bg-bg">Scan</Link>
                  {j.owner_id && <DeleteButton id={j.id} kind="job" />}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <AddForms />
    </Page>
  );
}

function DeleteButton({ id, kind }: { id: string; kind: 'resume' | 'job' }) {
  return (
    <form action={deleteItem}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="kind" value={kind} />
      <button className="cursor-pointer rounded-lg px-2 py-1 text-sm text-soft hover:bg-bg" aria-label={`Delete this ${kind}`}>Delete</button>
    </form>
  );
}
