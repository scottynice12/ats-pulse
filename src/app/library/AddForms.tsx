'use client';

import { useActionState } from 'react';
import { addJob, addResume, type LibState } from './actions';

export function AddForms() {
  const [rState, rAction, rPending] = useActionState<LibState, FormData>(addResume, {});
  const [jState, jAction, jPending] = useActionState<LibState, FormData>(addJob, {});

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      <form action={rAction} className="space-y-3 rounded-2xl border border-line p-5">
        <h2 className="font-display text-xl font-bold">Add a fake candidate</h2>
        <div>
          <label htmlFor="candidate_name" className="mb-1 block text-sm font-semibold">Invented name</label>
          <input id="candidate_name" name="candidate_name" required maxLength={80} placeholder="Riley Quarrington" />
        </div>
        <div>
          <label htmlFor="headline" className="mb-1 block text-sm font-semibold">Headline (optional)</label>
          <input id="headline" name="headline" maxLength={120} placeholder="Junior developer, bootcamp grad" />
        </div>
        <div>
          <label htmlFor="body" className="mb-1 block text-sm font-semibold">Resume text</label>
          <textarea id="body" name="body" required rows={7} minLength={80} placeholder={'Riley Quarrington · riley@example.com · (602) 555-0150\nBuilt a React and TypeScript to-do app…'} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="is_fictional" className="h-5 w-5" style={{ width: 20 }} required />
          This candidate is made up, not a real person
        </label>
        <Msg state={rState} />
        <button disabled={rPending} className="min-h-11 cursor-pointer rounded-xl bg-pulse px-4 font-semibold text-white disabled:opacity-60">
          {rPending ? 'Saving…' : 'Add candidate'}
        </button>
      </form>

      <form action={jAction} className="space-y-3 rounded-2xl border border-line p-5">
        <h2 className="font-display text-xl font-bold">Add a job post</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="title" className="mb-1 block text-sm font-semibold">Job title</label>
            <input id="title" name="title" required maxLength={120} placeholder="Backend Engineer" />
          </div>
          <div>
            <label htmlFor="company" className="mb-1 block text-sm font-semibold">Company</label>
            <input id="company" name="company" required maxLength={80} placeholder="Dustdevil Software" />
          </div>
        </div>
        <div>
          <label htmlFor="description" className="mb-1 block text-sm font-semibold">Description</label>
          <textarea id="description" name="description" required rows={7} minLength={80} placeholder="Required: Python, PostgreSQL, Docker…" />
        </div>
        <Msg state={jState} />
        <button disabled={jPending} className="min-h-11 cursor-pointer rounded-xl bg-pulse px-4 font-semibold text-white disabled:opacity-60">
          {jPending ? 'Saving…' : 'Add job'}
        </button>
      </form>
    </div>
  );
}

function Msg({ state }: { state: LibState }) {
  if (state.error) return <p role="alert" className="text-sm font-medium text-pulse">{state.error}</p>;
  if (state.ok) return <p role="status" className="text-sm font-medium text-hit">{state.ok}</p>;
  return null;
}
