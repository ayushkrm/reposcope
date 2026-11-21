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
import { CHART_INK, SCORE_SERIES } from '@/lib/chartTheme';
import { formatDate } from '@/lib/format';

/** Overall and sub-scores over time: one shared 0-100 axis, fixed color per series. */
export function TrendChart({ points }: { points: TrendPoint[] }) {
  const [showTable, setShowTable] = useState(false);

  if (points.length < 2) {
    return (
      <p className="text-sm text-slate-400">
        The trend appears after the second analysis. Watch this repo to get a fresh one every night.
      </p>
    );
  }

  const data = points.map((p) => ({ ...p, date: formatDate(p.takenAt) }));

  return (
    <div>
      <div className="h-64 w-full">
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
            <Tooltip
              cursor={{ stroke: CHART_INK.muted, strokeWidth: 1 }}
              contentStyle={{
                background: CHART_INK.tooltipBg,
                border: '1px solid #334155',
                borderRadius: 6,
                color: CHART_INK.primary,
              }}
              labelStyle={{ color: CHART_INK.secondary }}
              itemStyle={{ color: CHART_INK.primary }}
            />
            <Legend wrapperStyle={{ color: CHART_INK.secondary, fontSize: 12 }} />
            {SCORE_SERIES.map((series) => (
              <Line
                key={series.key}
                type="monotone"
                dataKey={series.key}
                name={series.label}
                stroke={series.color}
                strokeWidth={2}
                dot={{ r: 4, strokeWidth: 2, stroke: '#020617', fill: series.color }}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <button
        type="button"
        onClick={() => setShowTable((v) => !v)}
        className="mt-2 text-xs text-slate-400 underline hover:text-slate-200"
      >
        {showTable ? 'Hide' : 'Show'} data table
      </button>
      {showTable && (
        <table className="mt-2 w-full text-left text-xs tabular-nums">
          <thead className="text-slate-500">
            <tr>
              <th className="py-1 font-medium">Date</th>
              {SCORE_SERIES.map((s) => (
                <th key={s.key} className="py-1 font-medium">
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="text-slate-300">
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
