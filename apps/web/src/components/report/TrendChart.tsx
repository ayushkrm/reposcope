'use client';

import { useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TrendPoint } from '@reposcope/shared';
import { CHART_INK, SCORE_SERIES, TOOLTIP_STYLE } from '@/lib/chartTheme';
import { TableToggle } from './ActivityCharts';
import { formatDate } from '@/lib/format';

/** Overall and sub-scores over time: one shared 0-100 axis, fixed color per series. */
export function TrendChart({ points }: { points: TrendPoint[] }) {
  const [showTable, setShowTable] = useState(false);

  if (points.length < 2) {
    return (
      <p className="rounded-xl bg-peach-50 p-4 text-sm text-ink-soft">
        The trend appears after the second analysis. Watch this repo to get a fresh one every night.
      </p>
    );
  }

  const data = points.map((p) => ({ ...p, date: formatDate(p.takenAt) }));

  return (
    <div>
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -16 }}>
            <CartesianGrid stroke={CHART_INK.grid} vertical={false} />
            <XAxis
              dataKey="date"
              stroke={CHART_INK.axis}
              tick={{ fill: CHART_INK.muted, fontSize: 12 }}
              tickLine={false}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              stroke={CHART_INK.axis}
              tick={{ fill: CHART_INK.muted, fontSize: 12 }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip {...TOOLTIP_STYLE} cursor={{ stroke: CHART_INK.muted, strokeWidth: 1 }} />
            <Legend
              iconType="circle"
              itemSorter={null}
              formatter={(value: string) => (
                <span style={{ color: CHART_INK.secondary }}>{value}</span>
              )}
              iconSize={8}
              wrapperStyle={{ color: CHART_INK.secondary, fontSize: 12, paddingTop: 8 }}
            />
            {SCORE_SERIES.map((series) => (
              <Line
                key={series.key}
                type="monotone"
                dataKey={series.key}
                name={series.label}
                stroke={series.color}
                strokeWidth={2}
                dot={{ r: 4, strokeWidth: 2, stroke: CHART_INK.surface, fill: series.color }}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <TableToggle open={showTable} onToggle={() => setShowTable((v) => !v)} />
      {showTable && (
        <table className="mt-2 w-full text-left text-xs tabular-nums">
          <thead className="text-ink-muted">
            <tr>
              <th className="py-1 font-medium">Date</th>
              {SCORE_SERIES.map((s) => (
                <th key={s.key} className="py-1 font-medium">
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="text-ink-soft">
            {data.map((row) => (
              <tr key={row.snapshotId}>
                <td className="py-1">{row.date}</td>
                {SCORE_SERIES.map((s) => (
                  <td key={s.key} className="py-1">
                    {row[s.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
