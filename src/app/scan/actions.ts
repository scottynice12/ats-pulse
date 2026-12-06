'use server';

import { redirect } from 'next/navigation';
import { db } from '@/lib/supabase/server';
import { askAnalyzer } from '@/lib/analyzer';

export type ScanState = { error?: string };

const UUID_RE = /^[0-9a-f-]{36}$/i;

export async function runScan(_prev: ScanState, form: FormData): Promise<ScanState> {
  const resumeId = String(form.get('resume_id') ?? '');
  const jobId = String(form.get('job_id') ?? '');
  if (!UUID_RE.test(resumeId) || !UUID_RE.test(jobId)) return { error: 'Pick a candidate and a job.' };

  const supabase = await db();

  // 1. The database scores it (public.run_scan in 002_scoring.sql).
  const { data: scanId, error } = await supabase.rpc('run_scan', { p_resume_id: resumeId, p_job_id: jobId });
  if (error || !scanId) return { error: error?.message ?? 'The scan didn’t run.' };

  // 2. Optional: the Python analyzer adds AI notes on top of the SQL result.
  const [{ data: scan }, { data: resume }, { data: job }] = await Promise.all([
    supabase.from('scans').select('matched_skills, missing_skills').eq('id', scanId).single(),
    supabase.from('resumes').select('body').eq('id', resumeId).single(),
    supabase.from('jobs').select('description').eq('id', jobId).single(),
  ]);
  if (scan && resume && job) {
    const notes = await askAnalyzer({ resume: resume.body, job: job.description, matched: scan.matched_skills, missing: scan.missing_skills });
    if (notes) {
      await supabase.rpc('save_ai_notes', {
        p_scan_id: scanId, p_ai_score: notes.score, p_summary: notes.summary, p_suggestions: notes.suggestions, p_model: notes.model,
      });
    }
  }

  redirect(`/scans/${scanId}`);
}
