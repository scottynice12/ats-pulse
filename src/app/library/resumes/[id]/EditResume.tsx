'use client';

import { useActionState, useState } from 'react';
import { updateResume, type EditState } from './actions';

export function EditResume({ id, name, headline, body }: { id: string; name: string; headline: string; body: string }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState<EditState, FormData>(updateResume, {});

  if (!editing) {
    return (
      <>
        <pre className="mt-3 whitespace-pre-wrap break-words font-sans leading-relaxed">{body}</pre>
        {state.ok && <p role="status" className="mt-2 text-sm font-medium text-hit">{state.ok}</p>}
        <button type="button" onClick={() => setEditing(true)} className="mt-4 min-h-10 cursor-pointer rounded-xl border border-line px-4 font-semibold hover:bg-bg">
          Edit this fake resume
        </button>
      </>
    );
  }

  return (
    <form action={action} className="mt-3 space-y-3">
      <input type="hidden" name="id" value={id} />
      <div>
        <label htmlFor="e_name" className="mb-1 block text-sm font-semibold">Invented name</label>
        <input id="e_name" name="candidate_name" defaultValue={name} required maxLength={80} />
      </div>
      <div>
        <label htmlFor="e_headline" className="mb-1 block text-sm font-semibold">Headline</label>
        <input id="e_headline" name="headline" defaultValue={headline} maxLength={120} />
      </div>
      <div>
        <label htmlFor="e_body" className="mb-1 block text-sm font-semibold">Resume text</label>
        <textarea id="e_body" name="body" defaultValue={body} rows={14} required minLength={80} className="font-mono text-sm" />
      </div>
      {state.error && <p role="alert" className="text-sm font-medium text-pulse">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm font-medium text-hit">{state.ok}</p>}
      <div className="flex flex-wrap gap-2">
        <button disabled={pending} className="min-h-11 cursor-pointer rounded-xl bg-pulse px-4 font-semibold text-white disabled:opacity-60">
          {pending ? 'Saving…' : 'Save changes'}
        </button>
        <button type="button" onClick={() => setEditing(false)} className="min-h-11 cursor-pointer rounded-xl border border-line px-4 font-semibold hover:bg-bg">
          Done
        </button>
      </div>
      <p className="text-xs text-soft">Emails must stay on example.com and phones on 555; the database checks every save.</p>
    </form>
  );
}
