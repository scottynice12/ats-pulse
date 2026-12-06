'use client';

import { useActionState } from 'react';
import { runScan, type ScanState } from './actions';

type Resume = { id: string; candidate_name: string; headline: string | null; owner_id: string | null };
type Job = { id: string; title: string; company: string; owner_id: string | null };

export function ScanForm({ resumes, jobs, defaultResume, defaultJob }: { resumes: Resume[]; jobs: Job[]; defaultResume?: string; defaultJob?: string }) {
  const [state, action, pending] = useActionState<ScanState, FormData>(runScan, {});

  return (
    <form action={action} className="grid gap-5 rounded-2xl border border-line bg-panel p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end">
      <div>
        <label htmlFor="resume_id" className="mb-1 block text-sm font-semibold">Fake candidate</label>
        <select id="resume_id" name="resume_id" required defaultValue={defaultResume ?? ''}>
          <option value="" disabled>Choose a resume…</option>
          {resumes.map((r) => (
            <option key={r.id} value={r.id}>
              {r.candidate_name}{r.headline ? ` · ${r.headline}` : ''}{r.owner_id ? ' (yours)' : ''}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="job_id" className="mb-1 block text-sm font-semibold">Job post</label>
        <select id="job_id" name="job_id" required defaultValue={defaultJob ?? ''}>
          <option value="" disabled>Choose a job…</option>
          {jobs.map((j) => (
            <option key={j.id} value={j.id}>
              {j.title} · {j.company}{j.owner_id ? ' (yours)' : ''}
            </option>
          ))}
        </select>
      </div>
      <button disabled={pending} className="min-h-11 cursor-pointer rounded-xl bg-pulse px-6 font-semibold text-white disabled:opacity-60">
        {pending ? 'Scoring…' : 'Run scan'}
      </button>
      {state.error && <p role="alert" className="text-sm font-medium text-pulse md:col-span-3">{state.error}</p>}
    </form>
  );
}
