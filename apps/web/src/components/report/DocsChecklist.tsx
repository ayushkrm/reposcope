import type { Docs } from '@reposcope/shared';
import { METRIC_LABELS } from '@/lib/format';

const KEYS: (keyof Docs)[] = [
  'hasReadme',
  'hasContributing',
  'hasCodeOfConduct',
  'hasLicense',
  'hasIssueTemplate',
  'hasPrTemplate',
];

/** Icon + word + color, so presence never depends on color alone. */
export function DocsChecklist({ docs }: { docs: Docs }) {
  const present = KEYS.filter((key) => docs[key]).length;
  return (
    <div>
      <p className="mb-3 text-sm text-ink-soft">
        <span className="font-semibold text-ink">
          {present} of {KEYS.length}
        </span>{' '}
        community files found
      </p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {KEYS.map((key) => {
          const has = docs[key];
          return (
            <li
              key={key}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm ${
                has ? 'border-mint-200 bg-mint-50' : 'border-rose-200 bg-rose-50'
              }`}
            >
              <span className="text-ink">{METRIC_LABELS[key]}</span>
              <span
                className={`inline-flex items-center gap-1 text-xs font-semibold ${
                  has ? 'text-mint-700' : 'text-rose-700'
                }`}
              >
                <span aria-hidden>{has ? '✓' : '✕'}</span>
                {has ? 'Present' : 'Missing'}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
