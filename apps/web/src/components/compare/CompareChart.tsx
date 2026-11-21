'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CHART_INK, SERIES_COLORS } from '@/lib/chartTheme';

export interface CompareSeries {
  label: string;
  overall: number;
  activity: number;
  responsiveness: number;
  newcomerFriendliness: number;
}

const DIMENSIONS = [
  { key: 'overall', label: 'Overall' },
  { key: 'activity', label: 'Activity' },
  { key: 'responsiveness', label: 'Responsiveness' },
  { key: 'newcomerFriendliness', label: 'Newcomer' },
] as const;

/**
 * Grouped bars: one group per score dimension, one bar per repo. Repos take the first three
 * palette slots (the ones validated for being shown together), in the order they were entered.
 */
export function CompareChart({ repos }: { repos: CompareSeries[] }) {
  const data = DIMENSIONS.map((dim) => {
    const row: Record<string, string | number> = { dimension: dim.label };
    for (const repo of repos) row[repo.label] = repo[dim.key];
    return row;
  });

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }} barGap={2}>
          <CartesianGrid stroke={CHART_INK.grid} vertical={false} />
          <XAxis
            dataKey="dimension"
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
            cursor={{ fill: 'rgba(148,163,184,0.08)' }}
            contentStyle={{
              background: CHART_INK.tooltipBg,
              border: '1px solid #334155',
              borderRadius: 6,
            }}
            labelStyle={{ color: CHART_INK.secondary }}
            itemStyle={{ color: CHART_INK.primary }}
          />
          <Legend wrapperStyle={{ color: CHART_INK.secondary, fontSize: 12 }} />
          {repos.map((repo, i) => (
            <Bar
              key={repo.label}
              dataKey={repo.label}
              fill={SERIES_COLORS[i] ?? CHART_INK.muted}
              radius={[4, 4, 0, 0]}
              maxBarSize={36}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
