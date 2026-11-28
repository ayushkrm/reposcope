import type { Metrics } from '@reposcope/shared';
import { formatPercent } from '@/lib/format';

type RatioKey =
  | 'maintainerResponseRate'
  | 'issueCloseRatio'
  | 'newContributorPrMergeRate'
  | 'topContributorCommitShare'
  | 'stalePrRatio'
  | 'staleIssueRatio';

const ROWS: { key: RatioKey; label: string; better: 'higher' | 'lower' }[] = [
  { key: 'maintainerResponseRate', label: 'Got a maintainer reply', better: 'higher' },
  { key: 'issueCloseRatio', label: 'Issues closed', better: 'higher' },
  { key: 'newContributorPrMergeRate', label: 'First-time PRs merged', better: 'higher' },
  { key: 'topContributorCommitShare', label: 'Top contributor share', better: 'lower' },
  { key: 'stalePrRatio', label: 'Stale open PRs', better: 'lower' },
  { key: 'staleIssueRatio', label: 'Stale open issues', better: 'lower' },
];

/**
 * Percent magnitudes on one shared 0-100% scale, so one hue for all; the value is printed on
 * every row and "higher/lower is better" is spelled out rather than implied by color.
 */
export function RatioBars({ metrics }: { metrics: Metrics }) {
  return (
    <ul className="space-y-4">
      {ROWS.map(({ key, label, better }) => {
        const ratio = metrics[key];
        const pct = ratio === null ? null : Math.round(ratio * 100);
        return (
          <li key={key}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="text-ink">
                {label}
                <span className="ml-2 rounded-full bg-canvas px-2 py-0.5 text-[11px] text-ink-muted">
                  {better === 'higher' ? '↑ higher is better' : '↓ lower is better'}
                </span>
              </span>
              <span className="font-semibold tabular-nums text-ink">{formatPercent(ratio)}</span>
            </div>
            <div
              className="h-2.5 overflow-hidden rounded-full bg-track"
              role="meter"
              aria-label={label}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct ?? undefined}
              aria-valuetext={pct === null ? 'Not measurable' : `${pct}%`}
            >
              {pct !== null && (
                <div
                  className="h-full rounded-full bg-brand-600"
                  style={{ width: `${Math.max(pct, 1)}%` }}
                />
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
