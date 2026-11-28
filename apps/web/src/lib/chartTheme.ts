// Chart colors on the white card surface.
//
// The categorical series are teal-led to match the brand, validated as a set (lightness, chroma,
// colorblind separation). Slot 4 sits below 3:1 on white, so the only chart that uses it (the score
// trend) ships a data table view. Single-series charts use the brand teal.

export const BRAND = '#0B6E5F';

export const SERIES_COLORS = ['#138a78', '#d9731a', '#4a7fc1', '#c29a12'] as const;

export const CHART_INK = {
  surface: '#ffffff',
  grid: '#edf0ee',
  axis: '#d5dad6',
  muted: '#5b6268',
  primary: '#12161a',
  secondary: '#4a5157',
  tooltipBg: '#ffffff',
  tooltipBorder: '#e1e5e2',
} as const;

export const CURSOR_FILL = 'rgba(11, 110, 95, 0.06)';

export const TOOLTIP_STYLE = {
  contentStyle: {
    background: CHART_INK.tooltipBg,
    border: `1px solid ${CHART_INK.tooltipBorder}`,
    borderRadius: 12,
    boxShadow: '0 12px 32px -16px rgba(18, 22, 26, 0.25)',
    color: CHART_INK.primary,
    fontSize: 12,
  },
  labelStyle: { color: CHART_INK.secondary, fontWeight: 600, marginBottom: 4 },
  itemStyle: { color: CHART_INK.primary, padding: 0 },
} as const;

/** Score series: overall + the three sub-scores, each bound to one fixed slot. */
export const SCORE_SERIES = [
  { key: 'overall', label: 'Overall', color: SERIES_COLORS[0] },
  { key: 'activity', label: 'Activity', color: SERIES_COLORS[1] },
  { key: 'responsiveness', label: 'Responsiveness', color: SERIES_COLORS[2] },
  { key: 'newcomerFriendliness', label: 'Newcomer-friendly', color: SERIES_COLORS[3] },
] as const;
