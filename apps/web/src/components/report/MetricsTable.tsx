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
        <thead className="text-xs uppercase text-slate-500">
          <tr>
            <th scope="col" className="py-2 pr-4 font-medium">
              Metric
            </th>
            <th scope="col" className="py-2 font-medium">
              Value
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800">
          {metricRows(facts).map((row) => (
            <tr
              key={row.key}
              id={`metric-${row.key}`}
              className="scroll-mt-20 target:bg-slate-800/60"
            >
              <th scope="row" className="py-2 pr-4 font-normal text-slate-300">
                {row.label}
                {citedSet.has(row.key) && (
                  <span className="ml-2 rounded bg-sky-950 px-1 text-[10px] uppercase text-sky-300">
                    cited
                  </span>
                )}
                {row.hint && <span className="block text-xs text-slate-500">{row.hint}</span>}
              </th>
              <td className="py-2 tabular-nums text-slate-100">{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {(facts.sampling.prsTruncated ||
        facts.sampling.issuesTruncated ||
        facts.sampling.commitsTruncated) && (
        <p className="mt-3 text-xs text-slate-500">
          Large repository: some metrics are based on the most recent items only.
        </p>
      )}
    </div>
  );
}
