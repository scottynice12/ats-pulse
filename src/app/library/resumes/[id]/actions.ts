'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/supabase/server';
import { friendlyResumeError } from '@/lib/resume-errors';

export type EditState = { error?: string; ok?: string };

/** Edit your own fake resume. RLS blocks samples and other people's; the
 *  fake-only constraints re-check the new text. */
export async function updateResume(_prev: EditState, form: FormData): Promise<EditState> {
  const id = String(form.get('id') ?? '');
  const candidate_name = String(form.get('candidate_name') ?? '').trim();
  const headline = String(form.get('headline') ?? '').trim().slice(0, 120) || null;
  const body = String(form.get('body') ?? '').trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: 'Unknown resume.' };
  if (candidate_name.length < 2 || body.length < 80) return { error: 'Keep a name and at least 80 characters of resume text.' };

  const supabase = await db();
  const { data, error } = await supabase.from('resumes').update({ candidate_name, headline, body }).eq('id', id).select('id');
  if (error) return { error: friendlyResumeError(error.message) };
  if (!data?.length) return { error: 'You can only edit fake candidates you made.' };
  revalidatePath(`/library/resumes/${id}`);
  revalidatePath('/library');
  return { ok: 'Saved.' };
}
