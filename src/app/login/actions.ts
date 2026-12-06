'use server';

import { redirect } from 'next/navigation';
import { adminDb, db, USERNAME_RE, usernameToEmail } from '@/lib/supabase/server';

export type AuthState = { error?: string };

function readForm(form: FormData) {
  const username = String(form.get('username') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  return { username, password };
}

export async function signIn(_prev: AuthState, form: FormData): Promise<AuthState> {
  const { username, password } = readForm(form);
  if (!USERNAME_RE.test(username) || !password) return { error: 'Enter your username and password.' };
  const supabase = await db();
  const { error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(username), password });
  // Same message either way, so nobody can probe which usernames exist.
  if (error) return { error: 'That username and password don’t match.' };
  redirect('/');
}

export async function signUp(_prev: AuthState, form: FormData): Promise<AuthState> {
  const { username, password } = readForm(form);
  const displayName = String(form.get('display_name') ?? '').trim().slice(0, 60);
  if (!USERNAME_RE.test(username)) return { error: 'Usernames are 3–24 characters: lowercase letters, numbers and _.' };
  if (password.length < 10) return { error: 'Use a password of at least 10 characters.' };

  // The trigger in 001_core_tables.sql makes the profile row from this metadata;
  // the unique index on profiles.username is what really stops duplicates.
  const { error } = await adminDb().auth.admin.createUser({
    email: usernameToEmail(username),
    password,
    email_confirm: true,
    user_metadata: { username, display_name: displayName || username },
  });
  if (error) {
    const taken = /already|registered|exists|duplicate|unique/i.test(error.message);
    return { error: taken ? 'That username is taken. Try another.' : `Couldn’t create the account: ${error.message}` };
  }

  const supabase = await db();
  const { error: signInError } = await supabase.auth.signInWithPassword({ email: usernameToEmail(username), password });
  if (signInError) return { error: 'Account created. Sign in to continue.' };
  redirect('/');
}

export async function signOut() {
  const supabase = await db();
  await supabase.auth.signOut();
  redirect('/login');
}
