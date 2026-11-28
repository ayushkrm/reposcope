import type { Claim } from '@reposcope/shared';
import { METRIC_LABELS } from '@/lib/format';
import { TONE_CLASSES, type Tone } from '../ui/States';

const KINDS: Record<
  'strengths' | 'risks' | 'suggestions',
  { icon: string; title: string; tone: Tone }
> = {
  strengths: { icon: '+', title: 'Strengths', tone: 'mint' },
  risks: { icon: '!', title: 'Risks', tone: 'peach' },
  suggestions: { icon: '→', title: 'Suggestions', tone: 'powder' },
};

export function InsightList({ kind, claims }: { kind: keyof typeof KINDS; claims: Claim[] }) {
  const { icon, title, tone: toneName } = KINDS[kind];
  const tone = TONE_CLASSES[toneName];
  return (
    <section className={`rounded-2xl border p-5 ${tone.soft} ${tone.ring}`}>
      <h3 className={`mb-4 flex items-center gap-2 text-sm font-semibold ${tone.ink}`}>
        <span
          className={`flex h-6 w-6 items-center justify-center rounded-full ${tone.chip} font-bold`}
          aria-hidden
        >
          {icon}
        </span>
        {title}
        <span className="ml-auto text-xs font-medium text-ink-muted">{claims.length}</span>
      </h3>
      {claims.length === 0 ? (
        <p className="text-sm text-ink-muted">None noted.</p>
      ) : (
        <ul className="space-y-3">
          {claims.map((claim, i) => (
            <li
              key={i}
              className="rounded-xl bg-surface/80 p-3 text-sm shadow-[0_1px_2px_rgba(36,33,47,0.04)]"
            >
              <p className="leading-relaxed text-ink">{claim.text}</p>
              {/* Citations: every claim links back to the measured facts it relies on. */}
              <p className="mt-2 flex flex-wrap gap-1">
                {claim.metrics.map((metric) => (
                  <a
                    key={metric}
                    href={`#metric-${metric}`}
                    className="rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[11px] text-ink-soft transition hover:border-brand-200 hover:text-brand-700"
                  >
                    {METRIC_LABELS[metric]}
                  </a>
                ))}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
