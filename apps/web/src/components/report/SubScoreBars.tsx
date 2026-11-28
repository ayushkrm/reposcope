import type { SubScores } from '@reposcope/shared';
import { scoreColor } from '@/lib/scoreColor';

const ROWS: { key: keyof SubScores; label: string }[] = [
  { key: 'activity', label: 'Activity' },
  { key: 'responsiveness', label: 'Responsiveness' },
  { key: 'newcomerFriendliness', label: 'Newcomer-friendly' },
];

// Same 0-100 scale for all three. Low scores turn orange/red; the number is always printed.
export function SubScoreBars({ subScores }: { subScores: SubScores }) {
  return (
    <ul className="space-y-3.5">
      {ROWS.map(({ key, label }) => {
        const value = subScores[key];
        return (
          <li key={key}>
            <div className="mb-1.5 flex justify-between text-sm">
              <span className="text-ink">{label}</span>
              <span className="font-mono text-ink">{value}</span>
            </div>
            <div
              className="h-2 overflow-hidden rounded bg-track"
              role="meter"
              aria-label={label}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={value}
            >
              <div
                className="h-full rounded"
                style={{ width: `${value}%`, background: scoreColor(value) }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
