'use client';

import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SufficientFacts } from '@reposcope/shared';
import { BRAND, CHART_INK, CURSOR_FILL, SERIES_COLORS, TOOLTIP_STYLE } from '@/lib/chartTheme';

const AXIS_TICK = { fill: CHART_INK.muted, fontSize: 12 };

function weekLabel(index: number, total: number): string {
  const weeksAgo = total - 1 - index;
  return weeksAgo === 0 ? 'This wk' : `${weeksAgo}w ago`;
}

/** One series (commits per week), so no legend: the card title names it. */
export function CommitsChart({ facts }: { facts: SufficientFacts }) {
  const weeks = facts.metrics.commitsPerWeek;
  const data = weeks.map((commits, i) => ({ week: weekLabel(i, weeks.length), commits }));
  const median = facts.metrics.medianCommitsPerWeek;

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 16, right: 8, bottom: 0, left: -20 }}>
          <CartesianGrid stroke={CHART_INK.grid} vertical={false} />
          <XAxis
            dataKey="week"
            stroke={CHART_INK.axis}
            tick={AXIS_TICK}
            tickLine={false}
            interval="preserveStartEnd"
            minTickGap={16}
          />
          <YAxis
            allowDecimals={false}
            stroke={CHART_INK.axis}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            {...TOOLTIP_STYLE}
            cursor={{ fill: CURSOR_FILL }}
            formatter={(value) => [value, 'Commits']}
          />
          <ReferenceLine
            y={median}
            stroke={CHART_INK.muted}
            strokeDasharray="4 4"
            label={{
              value: `median ${median}`,
              position: 'insideTopRight',
              fill: CHART_INK.secondary,
              fontSize: 11,
            }}
          />
          <Bar
            dataKey="commits"
            fill={BRAND}
            radius={[4, 4, 0, 0]}
            maxBarSize={28}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Opened vs merged/closed for PRs and issues. Values are labeled on the bars (contrast relief). */
export function FlowChart({ facts }: { facts: SufficientFacts }) {
  const [showTable, setShowTable] = useState(false);
  const { counts } = facts;
  const data = [
    { group: 'Pull requests', opened: counts.prsOpened, resolved: counts.prsMerged },
    { group: 'Issues', opened: counts.issuesOpened, resolved: counts.issuesClosed },
  ];
  const series = [
    { key: 'opened', label: 'Opened', color: SERIES_COLORS[0] },
    { key: 'resolved', label: 'Merged / closed', color: SERIES_COLORS[1] },
  ] as const;

  return (
    <div>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 20, right: 8, bottom: 0, left: -20 }}
            barGap={2}
            barCategoryGap="28%"
          >
            <CartesianGrid stroke={CHART_INK.grid} vertical={false} />
            <XAxis dataKey="group" stroke={CHART_INK.axis} tick={AXIS_TICK} tickLine={false} />
            <YAxis
              allowDecimals={false}
              stroke={CHART_INK.axis}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip {...TOOLTIP_STYLE} cursor={{ fill: CURSOR_FILL }} />
            <Legend
              iconType="circle"
              itemSorter={null}
              formatter={(value: string) => (
                <span style={{ color: CHART_INK.secondary }}>{value}</span>
              )}
              iconSize={8}
              wrapperStyle={{ color: CHART_INK.secondary, fontSize: 12, paddingTop: 8 }}
            />
            {series.map((s) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.label}
                fill={s.color}
                radius={[4, 4, 0, 0]}
                maxBarSize={48}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey={s.key}
                  position="top"
                  fill={CHART_INK.primary}
                  fontSize={12}
                  fontWeight={600}
                />
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <TableToggle open={showTable} onToggle={() => setShowTable((v) => !v)} />
      {showTable && (
        <table className="mt-2 w-full text-left text-xs tabular-nums">
          <thead className="text-ink-muted">
            <tr>
              <th className="py-1 font-medium">Type</th>
              <th className="py-1 font-medium">Opened</th>
              <th className="py-1 font-medium">Merged / closed</th>
            </tr>
          </thead>
          <tbody className="text-ink-soft">
            {data.map((row) => (
              <tr key={row.group}>
                <td className="py-1">{row.group}</td>
                <td className="py-1">{row.opened}</td>
                <td className="py-1">{row.resolved}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export function TableToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="mt-2 text-xs font-medium text-brand-700 underline-offset-2 hover:underline"
    >
      {open ? 'Hide' : 'Show'} data table
    </button>
  );
}
