# ATS Pulse

**Live demo: https://ats-pulse.devs.li**

A fun ATS match checker for recruiters. Pick a **fake** candidate and a job post: the database finds the skills the job asks for, checks which ones the resume shows, and scores the match. You can also write your own fake candidates (by hand, with a guided builder, or with Gemini) and open any candidate to see their full resume and every scan you've run on them. An optional Python + Gemini service adds a second opinion to each scan.

> **Fake resumes only.** Every candidate is invented. The database itself refuses any resume that isn't marked fictional, has an email outside `example.com/.org/.net`, or has a phone number that isn't a `555` number.

## What you can do

| Screen | What it does |
|---|---|
| **Log in** (`/login`) | Each recruiter picks a unique username (3–24 lowercase letters, numbers, `_`) and a password. Only you can sign in as you. |
| **Dashboard** (`/`) | Your scan count, average and best score, recent scans, and the skills your candidates miss most. |
| **New scan** (`/scan`) | Pick a fake candidate and a job; get a score in about a second. |
| **Scan report** (`/scans/[id]`) | SQL skill match (and AI opinion if the analyzer is on), matched and missing skills, a breakdown by category, AI notes, a leaderboard of every candidate you've scanned for that job, and a link to the candidate's full resume. |
| **Fake library** (`/library`) | The shared sample candidates and jobs, plus your own. Add a resume or job by pasting text, or delete your own. |
| **Write a resume** (`/library/new`) | The fake resume builder (below). |
| **Candidate page** (`/library/resumes/[id]`) | One candidate's full resume, where it came from (sample, typed in, built, or written by Gemini), the skills the scanner detects in it, a quick-scan box, and a scan record: best score, latest score and scan count for each job. Your own candidates can be edited here. |

### The fake resume builder

1. **Fake person:** an invented name, an `example.com`-style email, a `(area) 555-01xx` phone and a city are filled in for you. Change any of them or click "New fake person".
2. **Role and level:** student, entry, mid or senior.
3. **Skills:** tap up to 15 from the dictionary the scanner uses.
4. **Optional:** a short summary and experience lines in your own words, a target job, and how strong a match to make (strong, mixed or weak).
5. Click **Build from my answers** (no AI, instant) or **Write it with AI** (Gemini writes the experience with invented employers).
6. Review and edit the text, then **Save**. You land on the new candidate's page, ready to scan.

Use it to test edge cases: a candidate who's a weak match on purpose, one who lists every skill, a career changer, and so on.

## How it's built

Like the GCU Development Portal, the database does most of the work and the app is a thin layer on top.

| Layer | Tech | Where |
|---|---|---|
| Screens | Next.js 16 (App Router, server actions), React 19, TypeScript, Tailwind v4 | `src/app`, `src/components` |
| Login and sessions | Supabase Auth (username → private placeholder email), `src/proxy.ts` refreshes the session | `src/app/login`, `src/lib/supabase` |
| Data, rules and scoring | Postgres on Supabase: SQL migrations, row-level security, functions, a view | `supabase/migrations` |
| AI notes and AI writer (optional) | Python, FastAPI, Google Gemini (`gemini-2.5-flash`) | `analyzer/` |

### The SQL

- **`001_core_tables.sql`**: profiles (unique usernames), resumes, jobs, the skills dictionary and scans. Row-level security on every table: each recruiter sees the shared fake library plus only their own rows. The fake-only rules are `CHECK` constraints, so no screen or script can get around them.
- **`002_scoring.sql`**: `detect_skills()`, `run_scan()` (the scorer: weighted match of the job's skills against the resume's), `save_ai_notes()`, the `scan_history` view, `my_stats()` and `job_leaderboard()`.
- **`003_seed_fake_library.sql`**: 42 skills, 6 fake candidates and 4 fake job posts at made-up companies.
- **`004_resume_builder.sql`**: where a resume came from (`source`), `updated_at`, the 555-only phone rule, editing your own resumes (only the text columns), and `resume_scan_summary()` for the candidate page.
- **`setup_all.sql`**: 001–004 in one file, for setting up a new project in one paste.

Scores can only be written by `run_scan()` and `save_ai_notes()`: the browser can't insert or change a score. Shared samples are read-only.

### The Python analyzer

`analyzer/main.py` is a small FastAPI service. The web app calls it from the server with a shared secret header (`x-analyzer-secret`), so nobody else can spend your Gemini quota.

| Endpoint | Does |
|---|---|
| `GET /health` | Says whether it's up and has a Gemini key. |
| `POST /analyze` | Gets the resume, the job and the SQL result; returns an AI score, a two-sentence summary and up to 3 suggestions. |
| `POST /generate` | Writes a fake resume for the builder. The web app picks the name, email and phone; the analyzer forces every email and phone in Gemini's answer back to the fake ones, and the database checks again on save. |

Everything works without it: scans get the SQL score only, and the builder's "Build from my answers" button needs no AI.

## Run it locally

You need Node 20+, a free Supabase account, and (for AI) Python 3.11+ and a Gemini key.

1. **Install:** `npm install`
2. **Create a Supabase project** at https://supabase.com on your own account.
3. **Set up the database:** Supabase → SQL Editor → paste all of `supabase/setup_all.sql` → Run. (Upgrading a project that already ran 001–003? Run only `migrations/004_resume_builder.sql`.)
4. **Keys:** copy `.env.example` to `.env.local` and fill it in from Supabase → Project settings → API keys. The secret (service-role) key stays on the server and is only used to create accounts.
5. **Start the app:** `npm run dev` → http://localhost:3000 → Create account.

### Turn on AI (optional)

```bash
pip install -r analyzer/requirements.txt
cp analyzer/.env.example analyzer/.env      # add your Gemini key from https://aistudio.google.com/
python -m uvicorn analyzer.main:app --host 127.0.0.1 --port 8000
```

Put the same `ANALYZER_SECRET` in `.env.local` and `analyzer/.env`, and set `ANALYZER_URL=http://127.0.0.1:8000` in `.env.local`. Keep both servers running: new scans get AI notes, and "Write it with AI" works in the builder. Try the analyzer alone with `python -m analyzer.main --demo`.

Keys go only in `.env.local` and `analyzer/.env`, which git ignores. Don't paste them into a command (that saves them in your shell history) or a chat.

## Checks

- `npm run verify:sql`: runs every migration in an in-memory Postgres (PGlite) and checks 35 rules: username format, fake-only emails and phones, the scorer, privacy between two users, that scores can't be tampered with, that you can edit your own resumes but not samples or other people's, and the candidate scan summary.
- `npm run typecheck` and `npm run build`.

## Project layout

```
src/
  app/
    login/              sign in, create account
    page.tsx            dashboard
    scan/               new scan + runScan action
    scans/[id]/         scan report
    library/            fake library, add/delete
      new/              fake resume builder
      resumes/[id]/     candidate page: resume, edit, quick scan, scan record
  components/ui.tsx     shared UI pieces
  lib/
    supabase/server.ts  Supabase clients (user session; admin for signup only)
    analyzer.ts         calls to the Python analyzer
    fake-people.ts      invented names, emails, 555 phones; builder text
    resume-errors.ts    turns database rule names into plain messages
  proxy.ts              session refresh and login redirects
supabase/migrations/    001–004
analyzer/main.py        FastAPI + Gemini
scripts/verify-sql.mjs  the 35 SQL checks
```

## Deploying (later)

Vercel for the Next.js app, Render or Railway for the analyzer (set `ANALYZER_URL` to its address), and a free `yourname.devs.li` subdomain pointed at Vercel with a CNAME to `cname.vercel-dns.com`. Add the same environment variables in each host's settings, never in the code.

## If the site gets buggy

If https://ats-pulse.devs.li stops loading or shows an SSL or "domain not found" error, the link
between devs.li and Vercel usually needs to be redone. Go to Vercel directly and get the two keys
it wants added to the devs.li domain:

1. In Vercel, open the project → **Settings → Domains**. If `ats-pulse.devs.li` isn't listed, add it.
   Vercel then shows the two values it needs.
2. On the [devs.li dashboard](https://devs.li/dashboard), add them to `ats-pulse`:

   | Key | Type | Name | Value |
   |---|---|---|---|
   | Routing | `CNAME` | `ats-pulse` (the main record) | `cname.vercel-dns.com`, or the address Vercel shows |
   | Ownership | `TXT` | `_vercel` (use **+ Add Record**) | the `vc-domain-verify=...` value from Vercel |

3. Back in Vercel, click **Verify**. HTTPS sets itself up within a few minutes.

Tips:
- Keep the main record as `CNAME`. Don't change it to `TXT` for verification.
- Don't put `https://` or slashes in a target.
- `404 DEPLOYMENT_NOT_FOUND` means the domain works but has no live build yet: check the domain is
  assigned to **Production** and the latest deploy finished.
