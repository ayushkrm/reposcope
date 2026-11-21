import type { SubScores } from '@reposcope/shared';

const ROWS: { key: keyof SubScores; label: string }[] = [
  { key: 'activity', label: 'Activity' },
  { key: 'responsiveness', label: 'Responsiveness' },
  { key: 'newcomerFriendliness', label: 'Newcomer-friendliness' },
];

// One hue for all three: they're magnitudes on the same 0-100 scale, not different categories.
export function SubScoreBars({ subScores }: { subScores: SubScores }) {
  return (
    <ul className="space-y-4">
      {ROWS.map(({ key, label }) => {
        const value = subScores[key];
        return (
          <li key={key}>
            <div className="mb-1 flex justify-between text-sm">
              <span className="text-slate-300">{label}</span>
              <span className="font-medium tabular-nums text-slate-100">{value}</span>
            </div>
            <div
              className="h-2 overflow-hidden rounded-full bg-slate-800"
              role="meter"
              aria-label={label}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={value}
            >
              <div className="h-full rounded-full bg-[#3987e5]" style={{ width: `${value}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
