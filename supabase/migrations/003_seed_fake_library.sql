-- 003_seed_fake_library.sql
-- The skills dictionary and a shared library of FAKE resumes and job posts.
-- Every person, company, email and phone number here is invented
-- (emails use example.com, phones use 555-01xx).

insert into public.skills (name, category, pattern, weight) values
  ('Python',            'language',  '\mpython\M', 4),
  ('JavaScript',        'language',  '\mjavascript\M|\mjs\M', 3),
  ('TypeScript',        'language',  '\mtypescript\M', 3),
  ('SQL',               'data',      '\msql\M', 4),
  ('Java',              'language',  '\mjava\M', 3),
  ('C#',                'language',  'c#|\mcsharp\M', 3),
  ('C++',               'language',  'c\+\+', 3),
  ('Go',                'language',  '\mgolang\M|\mgo (developer|language)', 2),
  ('HTML/CSS',          'language',  '\mhtml\M|\mcss\M', 1),
  ('React',             'framework', '\mreact(\.js)?\M', 3),
  ('Next.js',           'framework', '\mnext\.?js\M', 3),
  ('Node.js',           'framework', '\mnode(\.js)?\M', 2),
  ('FastAPI',           'framework', '\mfastapi\M', 2),
  ('Django',            'framework', '\mdjango\M', 2),
  ('Tailwind CSS',      'framework', '\mtailwind\M', 1),
  ('PostgreSQL',        'data',      '\mpostgres(ql)?\M', 3),
  ('Supabase',          'data',      '\msupabase\M', 2),
  ('Data pipelines',    'data',      '\metl\M|data pipelines?', 3),
  ('Excel',             'data',      '\mexcel\M|spreadsheets?', 1),
  ('Tableau / Power BI','data',      '\mtableau\M|power ?bi', 2),
  ('Pandas',            'data',      '\mpandas\M', 2),
  ('AWS',               'cloud',     '\maws\M|amazon web services', 3),
  ('Azure',             'cloud',     '\mazure\M', 2),
  ('Google Cloud',      'cloud',     '\mgcp\M|google cloud', 2),
  ('Docker',            'cloud',     '\mdocker\M|containers?', 2),
  ('Kubernetes',        'cloud',     '\mkubernetes\M|\mk8s\M', 2),
  ('Vercel',            'cloud',     '\mvercel\M', 1),
  ('CI/CD',             'practice',  'ci/cd|continuous integration|github actions', 2),
  ('Git',               'practice',  '\mgit\M|github', 2),
  ('REST APIs',         'practice',  '\mrest(ful)?\M|\mapis?\M', 3),
  ('Testing',           'practice',  'unit tests?|\mtesting\M|\mpytest\M|playwright|\mjest\M', 2),
  ('Agile',             'practice',  '\magile\M|\mscrum\M|sprints?', 1),
  ('Security',          'practice',  '\msecurity\M|\mowasp\M|row.level security|\mrls\M', 2),
  ('LLMs',              'ai',        '\mllms?\M|large language models?', 4),
  ('Prompt engineering','ai',        'prompt engineering|\mprompts?\M', 3),
  ('Gemini',            'ai',        '\mgemini\M', 2),
  ('OpenAI API',        'ai',        '\mopenai\M|\mgpt', 2),
  ('Machine learning',  'ai',        'machine learning|\mml\M|scikit|tensorflow|pytorch', 3),
  ('RAG',               'ai',        '\mrag\M|retrieval.augmented|vector (search|database)', 2),
  ('Communication',     'soft',      'communicat|presentations?|stakeholders?', 1),
  ('Leadership',        'soft',      '\mled\M|\mlead(ing|ership)?\M|mentor', 1),
  ('Customer focus',    'soft',      'customers?|clients?|user research', 1);

-- ── Fake job posts (shared library) ─────────────────────────────────────────
insert into public.jobs (owner_id, title, company, description) values
  (null, 'Junior AI Integration Engineer', 'Mesa Lantern Labs',
   'Mesa Lantern Labs is hiring a Junior AI Integration Engineer. Required: Python, SQL and experience calling LLMs through the Gemini or OpenAI API. You will write prompt engineering experiments, build data pipelines that feed models, and expose results through REST APIs. Nice to have: FastAPI, Docker, Git and GitHub Actions for CI/CD. Clear communication with non-technical stakeholders matters.'),
  (null, 'Full-Stack Developer (Next.js + Supabase)', 'Copperline Outfitters',
   'Copperline Outfitters needs a full-stack developer to own our customer portal. Must have TypeScript, React and Next.js, plus PostgreSQL through Supabase including row-level security. You will design SQL migrations, build REST APIs, deploy on Vercel and write Playwright tests. Tailwind CSS and Git required. You will work in agile sprints and talk to customers about what they need.'),
  (null, 'Data Analyst, Donor Insights', 'Saguaro Valley Foundation',
   'The Saguaro Valley Foundation is looking for a data analyst. You will write SQL against PostgreSQL, clean data in Python with Pandas, and build dashboards in Tableau or Power BI. Strong Excel skills expected. You will present findings to stakeholders and leadership every month and help design ETL data pipelines.'),
  (null, 'Cloud Support Engineer', 'Bluepeak Hosting Co.',
   'Bluepeak Hosting Co. wants a cloud support engineer. Requirements: AWS or Azure, Docker and Kubernetes, Linux scripting in Python, Git, and a working knowledge of security best practices (OWASP). You will automate deployments with CI/CD, troubleshoot customer issues and document fixes clearly.');

-- ── Fake resumes (shared library) ───────────────────────────────────────────
insert into public.resumes (owner_id, candidate_name, headline, body, is_fictional) values
  (null, 'Jordan Vale', 'CS student, AI side projects',
   'Jordan Vale · Phoenix, AZ · jordan.vale@example.com · (602) 555-0142
Computer science junior. Built a resume scoring bot in Python that calls the Gemini API with structured prompts and returns JSON. Wrote prompt engineering tests to compare model answers. Comfortable with Git and GitHub, basic SQL, and REST APIs. Presented the project to a campus club of 40 students.
Skills: Python, Gemini, prompts, SQL, Git, REST APIs, communication.', true),
  (null, 'Priya Castellano', 'Front-end developer, 2 years',
   'Priya Castellano · Tempe, AZ · priya.c@example.com · (480) 555-0177
Front-end developer for two years at a small agency. Built React and Next.js sites in TypeScript with Tailwind. Deployed on Vercel. Wrote Jest unit tests. Worked in agile sprints and met clients weekly to review designs.
Skills: TypeScript, JavaScript, React, Next.js, Tailwind CSS, HTML/CSS, Vercel, Git, testing, customers.', true),
  (null, 'Marcus Oyelaran', 'Back-end and data engineer',
   'Marcus Oyelaran · Mesa, AZ · m.oyelaran@example.org · (623) 555-0119
Three years building ETL data pipelines in Python and SQL on PostgreSQL. Built REST APIs with FastAPI and Django, packaged in Docker, deployed on AWS with GitHub Actions CI/CD. Set up row-level security on Supabase for an internal tool. Mentored two interns.
Skills: Python, SQL, PostgreSQL, Supabase, FastAPI, Django, Docker, AWS, CI/CD, security, leadership.', true),
  (null, 'Avery Kincaid', 'Analytics intern',
   'Avery Kincaid · Glendale, AZ · avery.k@example.net · (602) 555-0108
Analytics intern at a regional nonprofit. Cleaned donor data in Excel and Python with Pandas, wrote SQL queries, and built a Tableau dashboard that leadership reviews monthly. Presented results to stakeholders.
Skills: Excel, Python, Pandas, SQL, Tableau, presentations, stakeholders.', true),
  (null, 'Sam Ritchey', 'IT help desk to cloud',
   'Sam Ritchey · Chandler, AZ · sam.ritchey@example.com · (480) 555-0163
Two years on an IT help desk supporting 300 users. Earned an AWS cloud practitioner certificate. Wrote small Python scripts to automate account setup. Learning Docker containers at home. Known for clear communication with customers.
Skills: AWS, Python, Docker, customers, communication.', true),
  (null, 'Lena Fairbanks', 'ML research assistant',
   'Lena Fairbanks · Flagstaff, AZ · lena.f@example.org · (928) 555-0131
Research assistant in a university machine learning lab. Trained PyTorch models, built a RAG prototype with a vector database and an OpenAI API backend, and wrote pytest tests. Comfortable in Python, SQL and Git. Led a weekly reading group.
Skills: Python, machine learning, PyTorch, RAG, OpenAI API, LLMs, SQL, Git, testing, leadership.', true);
