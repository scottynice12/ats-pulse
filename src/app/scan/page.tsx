import { db } from '@/lib/supabase/server';
import { analyzerConfigured } from '@/lib/analyzer';
import { FakeNotice, Page } from '@/components/ui';
import { ScanForm } from './ScanForm';

export default async function NewScan({ searchParams }: { searchParams: Promise<{ resume?: string; job?: string }> }) {
  const supabase = await db();
  const [{ data: resumes }, { data: jobs }, params] = await Promise.all([
    supabase.from('resumes').select('id, candidate_name, headline, owner_id').order('candidate_name'),
    supabase.from('jobs').select('id, title, company, owner_id').order('title'),
    searchParams,
  ]);

  return (
    <Page title="New scan">
      <p className="-mt-3 mb-6 max-w-prose text-soft">
        Choose a fake candidate and a job post. The database finds the skills the job asks for, checks which ones the resume shows, and scores the match.
        {analyzerConfigured() ? ' The Python analyzer then adds AI notes.' : ' (AI notes are off: the Python analyzer isn’t connected.)'}
      </p>
      <ScanForm resumes={resumes ?? []} jobs={jobs ?? []} defaultResume={params.resume} defaultJob={params.job} />
      <FakeNotice />
    </Page>
  );
}
