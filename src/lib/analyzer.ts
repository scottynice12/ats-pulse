import 'server-only';

export type AiNotes = { score: number; summary: string; suggestions: string[]; model: string };

/**
 * Asks the Python analyzer (analyzer/main.py) for AI notes on a scan. The SQL
 * scorer has already produced the real score; this only adds commentary.
 * Returns null when the analyzer isn't configured or doesn't answer, and the
 * scan simply shows without AI notes.
 */
export async function askAnalyzer(input: {
  resume: string;
  job: string;
  matched: string[];
  missing: string[];
}): Promise<AiNotes | null> {
  const url = process.env.ANALYZER_URL;
  if (!url) return null;
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-analyzer-secret': process.env.ANALYZER_SECRET ?? '' },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      console.error('[analyzer]', res.status, await res.text().catch(() => ''));
      return null;
    }
    const j = (await res.json()) as Partial<AiNotes>;
    if (typeof j.score !== 'number' || typeof j.summary !== 'string') return null;
    return {
      score: Math.round(j.score),
      summary: j.summary,
      suggestions: Array.isArray(j.suggestions) ? j.suggestions.filter((s) => typeof s === 'string').slice(0, 5) : [],
      model: typeof j.model === 'string' ? j.model : 'unknown',
    };
  } catch (err) {
    console.error('[analyzer] unreachable:', err);
    return null;
  }
}

export const analyzerConfigured = () => Boolean(process.env.ANALYZER_URL);

export type GenerateInput = {
  name: string; email: string; phone: string; city: string;
  role: string; level: string; skills: string[]; target_job?: string | null; strength: string;
};

/** Asks the Python analyzer to write a fake resume (POST /generate). */
export async function askGenerator(input: GenerateInput): Promise<{ headline: string; body: string } | { error: string }> {
  const url = process.env.ANALYZER_URL;
  if (!url) return { error: 'The Python analyzer isn’t running, so AI writing is off. Use “Build from my answers” instead.' };
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-analyzer-secret': process.env.ANALYZER_SECRET ?? '' },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) {
      console.error('[generator]', res.status, await res.text().catch(() => ''));
      return { error: 'Gemini couldn’t write it this time. Try again, or use “Build from my answers”.' };
    }
    const j = (await res.json()) as { headline?: unknown; body?: unknown };
    if (typeof j.headline !== 'string' || typeof j.body !== 'string') return { error: 'The AI answer came back in the wrong shape.' };
    return { headline: j.headline, body: j.body };
  } catch (err) {
    console.error('[generator] unreachable:', err);
    return { error: 'Couldn’t reach the Python analyzer. Is it running on port 8000?' };
  }
}
