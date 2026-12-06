// Invented identities for test resumes. Last names are deliberately unusual
// combinations so a generated person is unlikely to match anyone real, and
// every contact detail is unreachable: example.com email, 555-01xx phone.

const FIRST = [
  'Avery', 'Blake', 'Casey', 'Dakota', 'Emerson', 'Finley', 'Harper', 'Jules', 'Kendall', 'Lane',
  'Marlow', 'Noel', 'Oakley', 'Parker', 'Quinn', 'Reese', 'Rowan', 'Sage', 'Tatum', 'Wren',
  'Amara', 'Bodhi', 'Cielo', 'Dario', 'Elif', 'Farid', 'Gianna', 'Hiro', 'Ines', 'Kofi',
  'Leilani', 'Mateo', 'Nadia', 'Omar', 'Priya', 'Ravi', 'Sofia', 'Tomas', 'Yara', 'Zane',
];
const LAST_A = ['Ash', 'Brook', 'Cinder', 'Dove', 'Ember', 'Fern', 'Glen', 'Hollow', 'Ivy', 'Juniper', 'Kettle', 'Lark', 'Mesa', 'North', 'Quill', 'Rook', 'Sorrel', 'Thistle', 'Vale', 'Wick'];
const LAST_B = ['wright', 'field', 'more', 'worth', 'ridge', 'stone', 'ford', 'well', 'brook', 'hart', 'shaw', 'wood', 'by', 'ton', 'gate', 'mere'];
const CITIES = ['Phoenix, AZ', 'Tempe, AZ', 'Mesa, AZ', 'Chandler, AZ', 'Glendale, AZ', 'Scottsdale, AZ', 'Gilbert, AZ', 'Flagstaff, AZ', 'Tucson, AZ', 'Peoria, AZ'];
const AREA = ['602', '480', '623', '520', '928'];

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

export type FakePerson = { name: string; email: string; phone: string; city: string };

export function fakePerson(): FakePerson {
  const first = pick(FIRST);
  const last = pick(LAST_A) + pick(LAST_B);
  const domain = pick(['example.com', 'example.org', 'example.net']);
  return {
    name: `${first} ${last}`,
    email: `${first}.${last}`.toLowerCase() + `@${domain}`,
    phone: `(${pick(AREA)}) 555-01${String(Math.floor(Math.random() * 100)).padStart(2, '0')}`,
    city: pick(CITIES),
  };
}

export const LEVELS = [
  { id: 'student', label: 'Student / intern' },
  { id: 'entry', label: 'Entry level (0–2 yrs)' },
  { id: 'mid', label: 'Mid level (3–6 yrs)' },
  { id: 'senior', label: 'Senior (7+ yrs)' },
] as const;
export type Level = (typeof LEVELS)[number]['id'];

export const STRENGTHS = [
  { id: 'strong', label: 'Strong match' },
  { id: 'mixed', label: 'Partial match' },
  { id: 'weak', label: 'Weak match' },
] as const;
export type Strength = (typeof STRENGTHS)[number]['id'];

/** A plain resume written from the builder's fields, no AI needed. */
export function composeResume(p: FakePerson & { role: string; level: Level; skills: string[]; summary: string; experience: string[] }) {
  const years = { student: 'Student', entry: '1–2 years', mid: '4 years', senior: '8+ years' }[p.level];
  const lines = [
    `${p.name} · ${p.city} · ${p.email} · ${p.phone}`,
    p.summary.trim() || `${years} working toward a ${p.role} role.`,
    ...p.experience.map((e) => e.trim()).filter(Boolean).map((e) => `• ${e}`),
    p.skills.length ? `Skills: ${p.skills.join(', ')}.` : '',
  ];
  return lines.filter(Boolean).join('\n');
}
