'use client';

import { useActionState } from 'react';
import { runScan, type ScanState } from '@/app/scan/actions';

export function QuickScan({ resumeId, jobs }: { resumeId: string; jobs: { id: string; title: string; company: string }[] }) {
  const [state, action, pending] = useActionState<ScanState, FormData>(runScan, {});
  return (
    <form action={action} className="mt-3 space-y-3">
      <input type="hidden" name="resume_id" value={resumeId} />
      <label htmlFor="q_job" className="sr-only">Job post</label>
      <select id="q_job" name="job_id" required defaultValue="">
        <option value="" disabled>Choose a job…</option>
        {jobs.map((j) => <option key={j.id} value={j.id}>{j.title} · {j.company}</option>)}
      </select>
      {state.error && <p role="alert" className="text-sm font-medium text-pulse">{state.error}</p>}
      <button disabled={pending} className="min-h-11 w-full cursor-pointer rounded-xl bg-pulse font-semibold text-white disabled:opacity-60">
        {pending ? 'Scoring…' : 'Run scan'}
      </button>
    </form>
  );
}
