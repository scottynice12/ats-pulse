'use client';

import { useActionState, useState, useTransition } from 'react';
import { composeResume, fakePerson, LEVELS, STRENGTHS, type FakePerson, type Level, type Strength } from '@/lib/fake-people';
import { saveBuiltResume, writeWithAi, type SaveState } from './actions';

type Skill = { name: string; category: string };
type Job = { id: string; title: string; company: string };

const CAT_LABEL: Record<string, string> = {
  language: 'Languages', framework: 'Frameworks', data: 'Data', cloud: 'Cloud', ai: 'AI', practice: 'Practices', soft: 'People skills',
};

export function Builder({ skills, jobs, aiReady, initialPerson }: { skills: Skill[]; jobs: Job[]; aiReady: boolean; initialPerson: FakePerson }) {
  // Picked on the server so the first render matches (random names would differ).
  const [person, setPerson] = useState<FakePerson>(initialPerson);
  const [role, setRole] = useState('Junior Software Developer');
  const [level, setLevel] = useState<Level>('entry');
  const [picked, setPicked] = useState<string[]>(['Python', 'SQL', 'Git']);
  const [summary, setSummary] = useState('');
  const [experience, setExperience] = useState(['', '', '']);
  const [jobId, setJobId] = useState('');
  const [strength, setStrength] = useState<Strength>('mixed');
  const [headline, setHeadline] = useState('');
  const [body, setBody] = useState('');
  const [source, setSource] = useState<'builder' | 'ai'>('builder');
  const [aiError, setAiError] = useState('');
  const [aiPending, startAi] = useTransition();
  const [saveState, saveAction, saving] = useActionState<SaveState, FormData>(saveBuiltResume, {});

  const byCat = skills.reduce<Record<string, string[]>>((acc, s) => ((acc[s.category] ??= []).push(s.name), acc), {});
  const toggle = (name: string) => setPicked((p) => (p.includes(name) ? p.filter((x) => x !== name) : p.length >= 15 ? p : [...p, name]));

  function buildFromAnswers() {
    setBody(composeResume({ ...person, role, level, skills: picked, summary, experience }));
    setHeadline(`${LEVELS.find((l) => l.id === level)?.label.split(' (')[0]} · ${role}`);
    setSource('builder');
    setAiError('');
  }

  function writeAi() {
    setAiError('');
    startAi(async () => {
      const r = await writeWithAi({ ...person, role, level, skills: picked, jobId: jobId || null, strength });
      if ('error' in r) return setAiError(r.error);
      setHeadline(r.headline);
      setBody(r.body);
      setSource('ai');
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {/* Left: who they are and what they've done */}
      <section className="space-y-5 rounded-2xl border border-line bg-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold">1. The fake person</h2>
          <button type="button" onClick={() => setPerson(fakePerson())} className="min-h-10 cursor-pointer rounded-xl border border-line px-3 text-sm font-semibold hover:bg-bg">
            New fake person
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="p_name" label="Invented name">
            <input id="p_name" value={person.name} maxLength={80} onChange={(e) => setPerson({ ...person, name: e.target.value })} />
          </Field>
          <Field id="p_city" label="City">
            <input id="p_city" value={person.city} maxLength={60} onChange={(e) => setPerson({ ...person, city: e.target.value })} />
          </Field>
          <Field id="p_email" label="Email (always example.com)">
            <input id="p_email" value={person.email} readOnly className="opacity-80" />
          </Field>
          <Field id="p_phone" label="Phone (always 555)">
            <input id="p_phone" value={person.phone} readOnly className="opacity-80" />
          </Field>
        </div>

        <h2 className="font-display text-xl font-bold">2. Their background</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="p_role" label="Target role">
            <input id="p_role" value={role} maxLength={80} onChange={(e) => setRole(e.target.value)} />
          </Field>
          <Field id="p_level" label="Career level">
            <select id="p_level" value={level} onChange={(e) => setLevel(e.target.value as Level)}>
              {LEVELS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </select>
          </Field>
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Skills ({picked.length}/15)</legend>
          <div className="space-y-2">
            {Object.entries(byCat).map(([cat, names]) => (
              <div key={cat} className="flex flex-wrap items-center gap-1.5">
                <span className="w-24 shrink-0 text-xs text-soft">{CAT_LABEL[cat] ?? cat}</span>
                {names.map((n) => (
                  <button
                    key={n} type="button" onClick={() => toggle(n)} aria-pressed={picked.includes(n)}
                    className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium ${picked.includes(n) ? 'border-hit bg-hit/12 text-hit' : 'border-line text-soft hover:text-ink'}`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </fieldset>

        <Field id="p_summary" label="Summary (optional, for “Build from my answers”)">
          <textarea id="p_summary" rows={2} value={summary} maxLength={400} onChange={(e) => setSummary(e.target.value)} placeholder="Bootcamp grad who builds small web apps and loves data." />
        </Field>
        <div>
          <span className="mb-1 block text-sm font-semibold">Experience lines (optional)</span>
          <div className="space-y-2">
            {experience.map((x, i) => (
              <input
                key={i} aria-label={`Experience line ${i + 1}`} value={x} maxLength={200}
                onChange={(e) => setExperience(experience.map((y, j) => (j === i ? e.target.value : y)))}
                placeholder={['Built a React dashboard at Juniper Kettle Co. (fictional)', 'Wrote SQL reports for a campus club', 'Automated spreadsheets with Python'][i]}
              />
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-line bg-bg p-4">
          <h3 className="font-semibold">Let Gemini write it</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field id="p_job" label="Aim it at a job (optional)">
              <select id="p_job" value={jobId} onChange={(e) => setJobId(e.target.value)}>
                <option value="">No specific job</option>
                {jobs.map((j) => <option key={j.id} value={j.id}>{j.title} · {j.company}</option>)}
              </select>
            </Field>
            <Field id="p_strength" label="How good a match?">
              <select id="p_strength" value={strength} onChange={(e) => setStrength(e.target.value as Strength)} disabled={!jobId}>
                {STRENGTHS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </Field>
          </div>
          {!aiReady && <p className="mt-2 text-sm text-soft">AI writing needs the Python analyzer running (see README).</p>}
          {aiError && <p role="alert" className="mt-2 text-sm font-medium text-pulse">{aiError}</p>}
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={buildFromAnswers} className="min-h-11 cursor-pointer rounded-xl border border-line px-4 font-semibold hover:bg-bg">
            Build from my answers
          </button>
          <button type="button" onClick={writeAi} disabled={!aiReady || aiPending} className="min-h-11 cursor-pointer rounded-xl bg-ink px-4 font-semibold text-bg disabled:opacity-50">
            {aiPending ? 'Gemini is writing…' : 'Write it with AI'}
          </button>
        </div>
      </section>

      {/* Right: the resume, editable, then save */}
      <form action={saveAction} className="space-y-3 rounded-2xl border border-line p-5 lg:sticky lg:top-4 lg:self-start">
        <h2 className="font-display text-xl font-bold">3. Review and save</h2>
        <input type="hidden" name="candidate_name" value={person.name} />
        <input type="hidden" name="source" value={source} />
        <Field id="headline" label="Headline">
          <input id="headline" name="headline" value={headline} maxLength={120} onChange={(e) => setHeadline(e.target.value)} placeholder="Entry level · Junior Software Developer" />
        </Field>
        <Field id="body" label={`Resume text${source === 'ai' ? ' (written by Gemini, edit freely)' : ''}`}>
          <textarea
            id="body" name="body" rows={16} value={body} onChange={(e) => setBody(e.target.value)}
            placeholder="Click “Build from my answers” or “Write it with AI”, or type here."
            className="font-mono text-sm"
          />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="is_fictional" required style={{ width: 20, height: 20 }} />
          {person.name || 'This person'} is made up, not a real person
        </label>
        {saveState.error && <p role="alert" className="text-sm font-medium text-pulse">{saveState.error}</p>}
        <button disabled={saving || body.trim().length < 80} className="min-h-12 w-full cursor-pointer rounded-xl bg-pulse font-semibold text-white disabled:opacity-50">
          {saving ? 'Saving…' : 'Save fake candidate'}
        </button>
        <p className="text-xs text-soft">The database refuses real-looking emails and phone numbers, even if you edit them in.</p>
      </form>
    </div>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">{label}</label>
      {children}
    </div>
  );
}
