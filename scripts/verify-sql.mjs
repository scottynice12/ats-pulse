// Runs every migration in supabase/migrations against a throwaway Postgres
// (PGlite, in memory) with a stand-in for Supabase's auth schema, then checks
// the rules that matter: fake-only resumes, per-user privacy, and the scorer.
//   npm run verify:sql
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { citext } from '@electric-sql/pglite/contrib/citext';

const db = new PGlite({ extensions: { citext } });
let failures = 0;
const check = (ok, label) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`);
  if (!ok) failures++;
};
const rejects = async (sql, params, label) => {
  try { await db.query(sql, params); check(false, label); }
  catch { check(true, label); }
};

// Stand-in for what Supabase provides: roles, auth.users and auth.uid().
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public, auth to authenticated;
  grant execute on function auth.uid() to authenticated;
`);

const dir = 'supabase/migrations';
for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) {
  await db.exec(readFileSync(join(dir, f), 'utf8'));
  console.log(`applied ${f}`);
}
// No blanket grants here on purpose: the migrations must grant what the app
// needs themselves (new Supabase projects don't auto-grant new tables).

// Two recruiters.
const mk = async (username) =>
  (await db.query(`insert into auth.users (raw_user_meta_data) values ($1) returning id`, [{ username }])).rows[0].id;
const ana = await mk('ana_recruits');
const ben = await mk('ben_hr');
const as = async (uid, fn) => {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`);
  try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};

check((await db.query(`select count(*)::int n from profiles`)).rows[0].n === 2, 'signup trigger made two profiles');
await rejects(`insert into auth.users (raw_user_meta_data) values ('{"username":"ana_recruits"}')`, [], 'duplicate username is refused');
await rejects(`insert into auth.users (raw_user_meta_data) values ('{"username":"Bad Name!"}')`, [], 'username with spaces/symbols is refused');

const counts = (await db.query(`select (select count(*) from resumes)::int r, (select count(*) from jobs)::int j, (select count(*) from skills)::int s`)).rows[0];
check(counts.r === 6 && counts.j === 4 && counts.s >= 40, `fake library seeded (${counts.r} resumes, ${counts.j} jobs, ${counts.s} skills)`);

const body = 'Test Person · test@example.com · (602) 555-0100. Python, SQL, React and Docker experience building REST APIs on AWS for two years.';
await as(ana, async () => {
  await rejects(`insert into resumes (owner_id, candidate_name, body, is_fictional) values ($1,'Real Person',$2,false)`, [ana, body], 'resume not marked fictional is refused');
  await rejects(`insert into resumes (owner_id, candidate_name, body, is_fictional) values ($1,'Real Person',$2,true)`, [ana, body.replace('test@example.com', 'someone@gmail.com')], 'resume with a real-looking email is refused');
  await rejects(`insert into resumes (owner_id, candidate_name, body, is_fictional) values ($1,'Sneaky',$2,true)`, [ben, body], 'cannot add a resume as someone else');
  await db.query(`insert into resumes (owner_id, candidate_name, body, is_fictional) values ($1,'Ana Fake',$2,true)`, [ana, body]);
  check(true, 'fictional resume with example.com email is accepted');
});

const job = (await db.query(`select id from jobs where title like 'Junior AI%'`)).rows[0].id;
const jordan = (await db.query(`select id from resumes where candidate_name = 'Jordan Vale'`)).rows[0].id;
const sam = (await db.query(`select id from resumes where candidate_name = 'Sam Ritchey'`)).rows[0].id;

let scanId;
await as(ana, async () => {
  scanId = (await db.query(`select run_scan($1,$2) id`, [jordan, job])).rows[0].id;
  await db.query(`select run_scan($1,$2)`, [sam, job]);
  const s = (await db.query(`select score, matched_skills, missing_skills, by_category from scans where id = $1`, [scanId])).rows[0];
  console.log(`     Jordan vs Junior AI: ${s.score}% · matched ${s.matched_skills.join(', ')} · missing ${s.missing_skills.join(', ')}`);
  check(s.score > 50 && s.matched_skills.includes('Python') && s.matched_skills.includes('Gemini'), 'scorer matches the obvious skills');
  const samScore = (await db.query(`select score from scans where resume_id = $1`, [sam])).rows[0].score;
  check(samScore < s.score, `weaker resume scores lower (${samScore}% < ${s.score}%)`);
  await rejects(`insert into scans (owner_id, resume_id, job_id, score) values ($1,$2,$3,100)`, [ana, jordan, job], 'browser cannot insert a made-up score');
  await rejects(`update scans set score = 100 where id = $1`, [scanId], 'browser cannot edit a score directly');
  await db.query(`select save_ai_notes($1, 72::smallint, 'Solid AI basics.', array['Add a FastAPI project','Mention Docker'], 'test-model')`, [scanId]);
  const n = (await db.query(`select ai_score, ai_suggestions from scans where id = $1`, [scanId])).rows[0];
  check(n.ai_score === 72 && n.ai_suggestions.length === 2, 'AI notes save through save_ai_notes');
  const stats = (await db.query(`select my_stats() s`)).rows[0].s;
  check(stats.scans === 2 && Array.isArray(stats.top_missing), `my_stats works (${stats.scans} scans, avg ${stats.avg_score}%)`);
  const board = (await db.query(`select * from job_leaderboard($1)`, [job])).rows;
  check(board.length === 2 && board[0].candidate_name === 'Jordan Vale', 'leaderboard ranks candidates');
  check((await db.query(`select count(*)::int n from scan_history`)).rows[0].n === 2, 'scan_history view shows own scans');
});

await as(ben, async () => {
  check((await db.query(`select count(*)::int n from scans`)).rows[0].n === 0, "Ben can't see Ana's scans");
  check((await db.query(`select count(*)::int n from scan_history`)).rows[0].n === 0, "Ben can't see Ana's history through the view");
  check((await db.query(`select count(*)::int n from resumes where candidate_name = 'Ana Fake'`)).rows[0].n === 0, "Ben can't see Ana's own resumes");
  check((await db.query(`select count(*)::int n from resumes`)).rows[0].n === 6, 'Ben still sees the shared fake library');
  check((await db.query(`select count(*)::int n from profiles`)).rows[0].n === 1, 'Ben sees only his own profile');
  await rejects(`select save_ai_notes($1, 1::smallint, 'x', array['x'], 'x')`, [scanId], "Ben can't write notes on Ana's scan");
  const anaResume = (await db.query(`select id from resumes where candidate_name = 'Ana Fake'`)).rows[0]?.id;
  check(anaResume === undefined, "Ben can't even look up Ana's resume id");
});

// 004: resume builder rules.
check((await db.query(`select count(*)::int n from resumes where owner_id is null and source = 'sample'`)).rows[0].n === 6, 'shared samples are marked source=sample');
await as(ana, async () => {
  await rejects(`insert into resumes (owner_id, candidate_name, body, is_fictional) values ($1,'Phone Test',$2,true)`, [ana, body.replace('(602) 555-0100', '(602) 867-5309')], 'resume with a real-looking phone number is refused');
  await db.query(`insert into resumes (owner_id, candidate_name, body, is_fictional, source) values ($1,'Built Fake',$2,true,'ai')`, [ana, body.replace('(602) 555-0100', '602.555.0199')]);
  check(true, 'AI-built resume with a 555 number is accepted');
  const own = (await db.query(`select id, updated_at from resumes where candidate_name = 'Built Fake'`)).rows[0];
  await db.query(`update resumes set headline = 'Edited headline' where id = $1`, [own.id]);
  const after = (await db.query(`select headline, updated_at from resumes where id = $1`, [own.id])).rows[0];
  check(after.headline === 'Edited headline' && after.updated_at >= own.updated_at, 'you can edit your own fake resume');
  await rejects(`update resumes set body = replace(body, 'example.com', 'gmail.com') where id = $1`, [own.id], 'an edit cannot sneak in a real email');
  const sample = await db.query(`update resumes set headline = 'hacked' where id = $1`, [jordan]);
  check(sample.affectedRows === 0, 'shared sample resumes cannot be edited');
  await rejects(`update resumes set owner_id = null where id = $1`, [own.id], 'cannot turn your resume into a shared sample');
  const sum = (await db.query(`select * from resume_scan_summary($1)`, [jordan])).rows;
  check(sum.length === 1 && sum[0].best_score >= 50 && Number(sum[0].scans) === 1, `resume_scan_summary lists Jordan's scans (${sum.length} job)`);
});
await as(ben, async () => {
  check((await db.query(`select * from resume_scan_summary($1)`, [jordan])).rows.length === 0, "Ben's summary of Jordan doesn't include Ana's scans");
  const r = await db.query(`update resumes set headline = 'x' where candidate_name = 'Built Fake'`);
  check(r.affectedRows === 0, "Ben can't edit Ana's resume");
});

await rejects(`select set_config('request.jwt.claim.sub', '', false); set role authenticated; select run_scan('${jordan}','${job}')`, [], 'signed-out caller cannot run a scan');
await db.exec('reset role');

console.log(failures ? `\n${failures} check(s) failed` : '\nAll SQL checks passed');
process.exit(failures ? 1 : 0);
