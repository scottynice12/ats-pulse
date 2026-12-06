'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/supabase/server';
import { askGenerator } from '@/lib/analyzer';
import { friendlyResumeError } from '@/lib/resume-errors';

export type Draft = { headline: string; body: string };
export type DraftResult = Draft | { error: string };

const EMAIL_OK = /^[a-z0-9._-]+@example\.(com|org|net)$/;
const PHONE_OK = /^\(\d{3}\) 555-01\d{2}$/;

/** Gemini writes the resume text for an invented person (the Python /generate route). */
export async function writeWithAi(input: {
  name: string; email: string; phone: string; city: string;
  role: string; level: string; skills: string[]; jobId: string | null; strength: string;
}): Promise<DraftResult> {
  if (!EMAIL_OK.test(input.email) || !PHONE_OK.test(input.phone)) return { error: 'Use a fake contact: an example.com email and a 555-01xx phone. Hit “New fake person”.' };
  if (input.name.trim().length < 2 || input.role.trim().length < 2) return { error: 'Give the person a name and a target role.' };

  let target: string | null = null;
  if (input.jobId) {
    const supabase = await db();
    const { data } = await supabase.from('jobs').select('description').eq('id', input.jobId).maybeSingle();
    target = data?.description ?? null;
  }
  return askGenerator({
    name: input.name.trim(), email: input.email, phone: input.phone, city: input.city.trim(),
    role: input.role.trim(), level: input.level, skills: input.skills.slice(0, 15), target_job: target, strength: input.strength,
  });
}

export type SaveState = { error?: string };

/** Saves a built resume. The database re-checks the fake-only rules. */
export async function saveBuiltResume(_prev: SaveState, form: FormData): Promise<SaveState> {
  const candidate_name = String(form.get('candidate_name') ?? '').trim();
  const headline = String(form.get('headline') ?? '').trim().slice(0, 120) || null;
  const body = String(form.get('body') ?? '').trim();
  const source = form.get('source') === 'ai' ? 'ai' : 'builder';
  if (form.get('is_fictional') !== 'on') return { error: 'Tick the box to confirm this person is made up.' };
  if (candidate_name.length < 2) return { error: 'Give the fake person a name.' };
  if (body.length < 80) return { error: 'The resume needs at least a few lines (80+ characters). Build or write it first.' };

  const supabase = await db();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: 'Sign in again.' };
  const { data, error } = await supabase
    .from('resumes')
    .insert({ owner_id: auth.user.id, candidate_name, headline, body, is_fictional: true, source })
    .select('id')
    .single();
  if (error) return { error: friendlyResumeError(error.message) };
  revalidatePath('/library');
  redirect(`/library/resumes/${data.id}`);
}

