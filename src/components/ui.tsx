import Link from 'next/link';
import type { ReactNode } from 'react';

// Shared building blocks, so every page looks the same.

export function Page({ title, action, subtitle, children }: { title: string; action?: ReactNode; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
        {action}
      </div>
      {subtitle && <div className="-mt-4 mb-4 text-sm">{subtitle}</div>}
      {children}
    </main>
  );
}

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-panel p-5 ${className}`}>{children}</section>;
}

export function Button({ children, variant = 'primary', ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' }) {
  const look =
    variant === 'primary'
      ? 'bg-pulse text-white hover:brightness-95'
      : 'border border-line bg-transparent text-ink hover:bg-panel';
  return (
    <button {...rest} className={`min-h-11 cursor-pointer rounded-xl px-4 font-semibold disabled:opacity-60 ${look} ${rest.className ?? ''}`}>
      {children}
    </button>
  );
}

export function LinkButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center rounded-xl bg-pulse px-4 font-semibold text-white hover:brightness-95">
      {children}
    </Link>
  );
}

export function Chip({ children, tone }: { children: ReactNode; tone: 'hit' | 'miss' | 'plain' }) {
  const look =
    tone === 'hit'
      ? 'bg-hit/12 text-hit'
      : tone === 'miss'
        ? 'bg-miss/12 text-miss'
        : 'bg-line/60 text-soft';
  return <span className={`inline-block rounded-full px-3 py-1 text-sm font-medium ${look}`}>{children}</span>;
}

/** Score as a ring, the app's one signature graphic. */
export function ScoreRing({ score, size = 140, label = 'ATS match' }: { score: number; size?: number; label?: string }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const tone = score >= 70 ? 'var(--hit)' : score >= 45 ? 'var(--pulse)' : 'var(--miss)';
  return (
    <figure className="m-0 flex flex-col items-center" style={{ width: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={`${label}: ${score}%`}>
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--line)" strokeWidth="9" />
        <circle
          cx="50" cy="50" r={r} fill="none" stroke={tone} strokeWidth="9" strokeLinecap="round"
          strokeDasharray={`${(score / 100) * c} ${c}`} transform="rotate(-90 50 50)"
        />
        <text x="50" y="56" textAnchor="middle" fontSize="22" fontWeight="700" fill="var(--ink)" fontFamily="Space Grotesk, Inter, sans-serif">
          {score}%
        </text>
      </svg>
      <figcaption className="text-sm text-soft">{label}</figcaption>
    </figure>
  );
}

export function FakeNotice() {
  return (
    <p className="mt-2 text-sm text-soft">
      Fake resumes only. Every candidate here is invented; emails must use example.com.
    </p>
  );
}
