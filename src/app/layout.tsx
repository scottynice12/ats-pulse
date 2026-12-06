import type { Metadata } from 'next';
import Link from 'next/link';
import { currentUser, isConfigured } from '@/lib/supabase/server';
import { signOut } from './login/actions';
import './globals.css';

export const metadata: Metadata = {
  title: 'ATS Pulse',
  description: 'A fun ATS match checker for recruiters, using fake resumes only.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = isConfigured() ? await currentUser() : null;
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Space+Grotesk:wght@500;700&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <header className="border-b border-line">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <Link href="/" className="flex items-center gap-2 font-display text-lg font-bold">
              <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
                <rect width="26" height="26" rx="7" fill="var(--pulse)" />
                <path d="M4 14h4l2-5 3 9 2.5-6 1.5 2H22" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              ATS Pulse
            </Link>
            {user && (
              <nav className="flex flex-wrap items-center gap-1 text-sm">
                <Link className="rounded-lg px-3 py-2 hover:bg-panel" href="/">Dashboard</Link>
                <Link className="rounded-lg px-3 py-2 hover:bg-panel" href="/scan">New scan</Link>
                <Link className="rounded-lg px-3 py-2 hover:bg-panel" href="/library">Fake library</Link>
                <Link className="rounded-lg px-3 py-2 hover:bg-panel" href="/library/new">Write a resume</Link>
                <span className="px-2 text-soft">@{user.username}</span>
                <form action={signOut}>
                  <button className="cursor-pointer rounded-lg px-3 py-2 text-soft hover:bg-panel">Sign out</button>
                </form>
              </nav>
            )}
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
