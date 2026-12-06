// Runs supabase/setup_all.sql against your Supabase database in one transaction.
//   node --env-file=.env.local scripts/apply-sql.mjs
import { readFileSync } from 'node:fs';
import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url || url.includes('[YOUR-PASSWORD]')) {
  console.error('DATABASE_URL is missing in .env.local (or still has [YOUR-PASSWORD] in it).');
  process.exit(1);
}
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await client.connect();
const exists = await client.query(`select to_regclass('public.scans') is not null as done`);
if (exists.rows[0].done) {
  console.log('Already set up: public.scans exists. Nothing to do.');
  await client.end();
  process.exit(0);
}
try {
  await client.query('begin');
  await client.query(readFileSync('supabase/setup_all.sql', 'utf8'));
  await client.query(`notify pgrst, 'reload schema'`);
  await client.query('commit');
  const c = await client.query(`select (select count(*) from public.skills)::int s, (select count(*) from public.resumes)::int r, (select count(*) from public.jobs)::int j`);
  console.log(`Done: ${c.rows[0].s} skills, ${c.rows[0].r} fake resumes, ${c.rows[0].j} fake jobs.`);
} catch (err) {
  await client.query('rollback');
  console.error('Failed, nothing was changed:', err.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
