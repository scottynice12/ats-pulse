import { db } from '@/lib/supabase/server';
import { analyzerConfigured } from '@/lib/analyzer';
import { Page } from '@/components/ui';
import { fakePerson } from '@/lib/fake-people';
import { Builder } from './Builder';

export default async function NewFakeResume() {
  const supabase = await db();
  const [{ data: skills }, { data: jobs }] = await Promise.all([
    supabase.from('skills').select('name, category').order('category').order('name'),
    supabase.from('jobs').select('id, title, company').order('title'),
  ]);

  return (
    <Page title="Write a fake resume">
      <p className="-mt-3 mb-6 max-w-prose text-soft">
        Make up a test candidate. Every person gets an invented name, an example.com email and a 555 phone number.
        Build the resume from your answers, or let Gemini write it, then edit it before saving.
      </p>
      <Builder skills={skills ?? []} jobs={jobs ?? []} aiReady={analyzerConfigured()} initialPerson={fakePerson()} />
    </Page>
  );
}
