import type { SufficientFacts } from '@reposcope/shared';
import { formatHours, formatPercent } from '@/lib/format';
import { TONE_CLASSES, type Tone } from '../ui/States';

interface Tile {
  label: string;
  value: string;
  detail: string;
  tone: Tone;
  icon: string;
}

/** Headline facts as numbers, not charts: one value each, read at a glance. */
export function StatTiles({ facts }: { facts: SufficientFacts }) {
  const { counts, metrics, windowDays } = facts;
  const tiles: Tile[] = [
    {
      label: 'PRs merged',
      value: String(counts.prsMerged),
      detail: `of ${counts.prsOpened} opened in ${windowDays} days`,
      tone: 'brand',
      icon: '⇄',
    },
    {
      label: 'Median merge time',
      value: formatHours(metrics.medianPrMergeHours),
      detail: 'from PR opened to merged',
      tone: 'powder',
      icon: '⏱',
    },
    {
      label: 'First response',
      value: formatHours(metrics.medianFirstResponseHours),
      detail: 'median maintainer reply',
      tone: 'mint',
      icon: '💬',
    },
    {
      label: 'Issues closed',
      value: formatPercent(metrics.issueCloseRatio),
      detail: `${counts.issuesClosed} of ${counts.issuesOpened} opened`,
      tone: 'peach',
      icon: '✓',
    },
  ];

  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {tiles.map((tile) => {
        const tone = TONE_CLASSES[tile.tone];
        return (
          <li key={tile.label} className={`rounded-2xl border p-4 ${tone.soft} ${tone.ring}`}>
            <p className={`flex items-center gap-1.5 text-xs font-semibold ${tone.ink}`}>
              <span aria-hidden>{tile.icon}</span>
              {tile.label}
            </p>
            <p className="mt-2 font-display text-[28px] leading-tight font-bold tabular-nums tracking-tight text-ink">
              {tile.value}
            </p>
            <p className="mt-0.5 text-xs text-ink-soft">{tile.detail}</p>
          </li>
        );
      })}
    </ul>
  );
}
