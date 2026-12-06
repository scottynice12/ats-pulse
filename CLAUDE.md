# CLAUDE.md

## Commands
```bash
npm run dev          # http://localhost:3000
npm run build
npm run typecheck
npm run verify:sql   # all migrations + 35 rule checks in PGlite
python -m uvicorn analyzer.main:app --host 127.0.0.1 --port 8000   # optional Python analyzer
```

## Stack
Next.js 16 App Router · React 19 · TypeScript (strict) · Tailwind v4 · Supabase (Postgres + Auth) · Python FastAPI + Gemini for optional AI notes and the AI resume writer.
Next 16 uses `src/proxy.ts` (the old `middleware.ts`).

## Non-negotiable rules
1. **Fake resumes only.** Never seed or accept a real person's resume. Sample emails use example.com, phones 555-01xx. The DB enforces `resumes_must_be_fictional`, `resumes_no_real_emails` and `resumes_no_real_phones` (004); never loosen them. The builder and `/generate` also force fake contacts, but the DB is the real guard.
2. **The database decides who sees what.** Every table has RLS. Server code queries with the signed-in user's client (`db()` in `src/lib/supabase/server.ts`). `adminDb()` (service role) is for signup only.
3. **Scores come from SQL.** Scans have no insert or update policy: only `run_scan()` and `save_ai_notes()` write them. Resume edits are limited to own rows (RLS) and the text columns (column grant).
4. **Migrations are files.** New schema → new `supabase/migrations/NNN_name.sql`, never edit an applied one; then regenerate `supabase/setup_all.sql` (all migrations concatenated in order). Run `npm run verify:sql` after any SQL change and add a check for new rules.
5. **Python is optional.** The app must work with `ANALYZER_URL` unset (SQL score only).
6. **Colours come from tokens** in `globals.css` (`bg`, `panel`, `ink`, `soft`, `line`, `pulse`, `hit`, `miss`). No hardcoded greys.
7. **Keys live in `.env.local` / `analyzer/.env`** (git-ignored). Never commit or print them.

## Where things are
- Scoring logic: `supabase/migrations/002_scoring.sql`
- Skills dictionary: `003_seed_fake_library.sql` (add a skill = new migration inserting into `skills`)
- Login: `src/app/login/actions.ts` (username → placeholder email on `users.ats-pulse.example.com`)
- Analyzer contract: `src/lib/analyzer.ts` ↔ `analyzer/main.py` (`POST /analyze`, `POST /generate`, header `x-analyzer-secret`)
- Fake resume builder: `src/app/library/new/` + `src/lib/fake-people.ts` (generate the starting person on the server, not in client state, to avoid hydration mismatches)
- Candidate page: `src/app/library/resumes/[id]/` (edit, quick scan, `resume_scan_summary()` from `004_resume_builder.sql`)
- Constraint name → plain message: `src/lib/resume-errors.ts` (not in a `'use server'` file: those may only export async functions)
