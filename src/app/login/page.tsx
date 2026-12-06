import { isConfigured } from '@/lib/supabase/server';
import { AuthForms } from './AuthForms';

export default function LoginPage() {
  return (
    <main className="mx-auto grid max-w-5xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:items-center">
      <div>
        <h1 className="font-display text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
          How well does a resume match the job?
        </h1>
        <p className="mt-4 max-w-prose text-lg text-soft">
          ATS Pulse scores a resume against a job post the way an applicant tracking system would:
          which required skills it shows, which it misses, and a match score. Your scans are private to your account.
        </p>
        <ul className="mt-6 space-y-2 text-soft">
          <li>• Pick a fake candidate and a job, get a score in a second</li>
          <li>• See matched and missing skills, plus optional AI notes</li>
          <li>• Rank candidates for the same job</li>
        </ul>
        <p className="mt-6 rounded-xl border border-line bg-panel p-3 text-sm text-soft">
          This is a demo tool. It only accepts invented resumes; real people’s resumes don’t belong here.
        </p>
      </div>
      {isConfigured() ? (
        <AuthForms />
      ) : (
        <section className="rounded-2xl border border-line bg-panel p-6">
          <h2 className="font-display text-xl font-bold">Almost ready</h2>
          <p className="mt-2 text-soft">
            Supabase isn’t connected yet. Copy <code>.env.example</code> to <code>.env.local</code>, add your project’s URL and keys,
            run the three SQL files in <code>supabase/migrations</code>, then restart <code>npm run dev</code>.
          </p>
        </section>
      )}
    </main>
  );
}
