import type { MetricName, SufficientFacts } from '@reposcope/shared';
import { metricRows } from '@/lib/format';

export function MetricsTable({
  facts,
  cited = [],
}: {
  facts: SufficientFacts;
  cited?: MetricName[];
}) {
  const citedSet = new Set(cited);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">
          Facts measured from GitHub over the last {facts.windowDays} days
        </caption>
        <thead className="text-xs text-ink-muted">
          <tr>
            <th scope="col" className="py-2 pr-4 font-medium">
              Metric
            </th>
            <th scope="col" className="py-2 font-medium">
              Value
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {metricRows(facts).map((row) => (
            <tr
              key={row.key}
              id={`metric-${row.key}`}
              className="scroll-mt-24 transition-colors target:bg-brand-50"
            >
              <th scope="row" className="py-2.5 pr-4 font-normal text-ink">
                {row.label}
                {citedSet.has(row.key) && (
                  <span className="ml-2 rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-brand-700">
                    cited
                  </span>
                )}
                {row.hint && <span className="block text-xs text-ink-muted">{row.hint}</span>}
              </th>
              <td className="py-2.5 tabular-nums font-medium text-ink">{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {(facts.sampling.prsTruncated ||
        facts.sampling.issuesTruncated ||
        facts.sampling.commitsTruncated) && (
        <p className="mt-3 rounded-xl bg-butter-50 px-3 py-2 text-xs text-butter-700">
          Large repository: some metrics are based on the most recent items only.
        </p>
      )}
    </div>
  );
}
