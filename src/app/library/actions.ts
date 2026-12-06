'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/supabase/server';
import { friendlyResumeError } from '@/lib/resume-errors';

export type LibState = { error?: string; ok?: string };

// The database has the final say (001_core_tables.sql): is_fictional must be
// true and any email must be @example.com. These checks just give a friendlier
// message first.
export async function addResume(_prev: LibState, form: FormData): Promise<LibState> {
  const candidate_name = String(form.get('candidate_name') ?? '').trim();
  const headline = String(form.get('headline') ?? '').trim() || null;
  const body = String(form.get('body') ?? '').trim();
  const fictional = form.get('is_fictional') === 'on';
  if (!fictional) return { error: 'Tick the box to confirm this candidate is made up.' };
  if (candidate_name.length < 2 || body.length < 80) return { error: 'Add a name and at least a few lines of resume text (80+ characters).' };

  const supabase = await db();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: 'Sign in again.' };
  const { error } = await supabase.from('resumes').insert({ owner_id: auth.user.id, candidate_name, headline, body, is_fictional: true });
  if (error) {
    return { error: friendlyResumeError(error.message) };
  }
  revalidatePath('/library');
  return { ok: `Added ${candidate_name}.` };
}

export async function addJob(_prev: LibState, form: FormData): Promise<LibState> {
  const title = String(form.get('title') ?? '').trim();
  const company = String(form.get('company') ?? '').trim();
  const description = String(form.get('description') ?? '').trim();
  if (title.length < 2 || !company || description.length < 80) return { error: 'Add a title, a company and a job description (80+ characters).' };

  const supabase = await db();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: 'Sign in again.' };
  const { error } = await supabase.from('jobs').insert({ owner_id: auth.user.id, title, company, description });
  if (error) return { error: error.message };
  revalidatePath('/library');
  return { ok: `Added ${title}.` };
}

export async function deleteItem(form: FormData) {
  const kind = form.get('kind') === 'job' ? 'jobs' : 'resumes';
  const id = String(form.get('id') ?? '');
  const supabase = await db();
  // RLS only lets you delete your own; shared samples are untouchable.
  await supabase.from(kind).delete().eq('id', id);
  revalidatePath('/library');
}
