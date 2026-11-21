import type { Claim } from '@reposcope/shared';
import { METRIC_LABELS } from '@/lib/format';

const TONES = {
  strengths: { icon: '+', title: 'Strengths', ring: 'text-emerald-300' },
  risks: { icon: '!', title: 'Risks', ring: 'text-amber-300' },
  suggestions: { icon: '→', title: 'Suggestions', ring: 'text-sky-300' },
} as const;

export function InsightList({ kind, claims }: { kind: keyof typeof TONES; claims: Claim[] }) {
  const tone = TONES[kind];
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-400">
        {tone.title}
      </h3>
      {claims.length === 0 ? (
        <p className="text-sm text-slate-500">None noted.</p>
      ) : (
        <ul className="space-y-3">
          {claims.map((claim, i) => (
            <li key={i} className="flex gap-2 text-sm">
              <span className={`mt-0.5 font-bold ${tone.ring}`} aria-hidden>
                {tone.icon}
              </span>
              <div>
                <p className="text-slate-200">{claim.text}</p>
                {/* Citations: every claim links back to the measured facts it relies on. */}
                <p className="mt-1 flex flex-wrap gap-1">
                  {claim.metrics.map((metric) => (
                    <a
                      key={metric}
                      href={`#metric-${metric}`}
                      className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-slate-400 hover:text-slate-200"
                    >
                      {METRIC_LABELS[metric]}
                    </a>
                  ))}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
