'use client';

import { useActionState, useState } from 'react';
import { signIn, signUp, type AuthState } from './actions';

export function AuthForms() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [inState, inAction, inPending] = useActionState<AuthState, FormData>(signIn, {});
  const [upState, upAction, upPending] = useActionState<AuthState, FormData>(signUp, {});
  const state = mode === 'in' ? inState : upState;
  const pending = mode === 'in' ? inPending : upPending;

  return (
    <section className="rounded-2xl border border-line bg-panel p-6">
      <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-line/60 p-1" role="tablist">
        {(['in', 'up'] as const).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`min-h-10 cursor-pointer rounded-lg font-semibold ${mode === m ? 'bg-bg shadow-sm' : 'text-soft'}`}
          >
            {m === 'in' ? 'Sign in' : 'Create account'}
          </button>
        ))}
      </div>

      <form action={mode === 'in' ? inAction : upAction} className="space-y-4" key={mode}>
        <div>
          <label htmlFor="username" className="mb-1 block text-sm font-semibold">Username</label>
          <input id="username" name="username" autoComplete="username" required pattern="[a-z0-9_]{3,24}" placeholder="e.g. jamie_recruits" />
          {mode === 'up' && <p className="mt-1 text-sm text-soft">Lowercase letters, numbers and _. It’s yours alone.</p>}
        </div>
        {mode === 'up' && (
          <div>
            <label htmlFor="display_name" className="mb-1 block text-sm font-semibold">Display name (optional)</label>
            <input id="display_name" name="display_name" maxLength={60} placeholder="Jamie" />
          </div>
        )}
        <div>
          <label htmlFor="password" className="mb-1 block text-sm font-semibold">Password</label>
          <input
            id="password" name="password" type="password" required
            minLength={mode === 'up' ? 10 : 1}
            autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
          />
          {mode === 'up' && <p className="mt-1 text-sm text-soft">At least 10 characters. There’s no email reset, so keep it somewhere safe.</p>}
        </div>
        {state.error && <p role="alert" className="rounded-lg bg-pulse/10 px-3 py-2 text-sm font-medium text-pulse">{state.error}</p>}
        <button disabled={pending} className="min-h-12 w-full cursor-pointer rounded-xl bg-pulse font-semibold text-white disabled:opacity-60">
          {pending ? 'One moment…' : mode === 'in' ? 'Sign in' : 'Create account'}
        </button>
      </form>
    </section>
  );
}
