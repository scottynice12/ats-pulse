import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';

export const isConfigured = () =>
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

/**
 * The signed-in user's client. Every query runs as that user, so the database's
 * row-level security decides what they can see. Use this for everything except
 * creating accounts.
 */
export async function db() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Called from a Server Component: the proxy refreshes the cookie instead.
        }
      },
    },
  });
}

/**
 * Service-role client: bypasses row-level security. Only signup uses it, to
 * create an account with a username (no email inbox needed). Never import this
 * into anything that runs in the browser.
 */
export function adminDb() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set');
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/** Signed-in user plus their profile, or null. */
export async function currentUser() {
  const supabase = await db();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await supabase.from('profiles').select('username, display_name').eq('id', data.user.id).maybeSingle();
  return { id: data.user.id, username: profile?.username ?? 'unknown', displayName: profile?.display_name ?? profile?.username ?? '' };
}

/**
 * Supabase Auth needs an email behind every account. People here only pick a
 * username, so each gets a placeholder address on a reserved domain that can
 * never receive mail.
 */
export const usernameToEmail = (username: string) => `${username.toLowerCase()}@users.ats-pulse.example.com`;
export const USERNAME_RE = /^[a-z0-9_]{3,24}$/;
