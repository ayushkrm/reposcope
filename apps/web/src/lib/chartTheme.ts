// Chart colors for the app's dark surface. Taken from the validated reference palette's
// dark steps, in fixed slot order so a series keeps its color everywhere it appears.

export const SERIES_COLORS = ['#3987e5', '#d95926', '#199e70', '#c98500'] as const;

export const CHART_INK = {
  grid: '#2c2c2a',
  axis: '#383835',
  muted: '#898781',
  primary: '#f0efec',
  secondary: '#c3c2b7',
  tooltipBg: '#0f172a',
} as const;

/** Score series: overall + the three sub-scores, each bound to one fixed slot. */
export const SCORE_SERIES = [
  { key: 'overall', label: 'Overall', color: SERIES_COLORS[0] },
  { key: 'activity', label: 'Activity', color: SERIES_COLORS[1] },
  { key: 'responsiveness', label: 'Responsiveness', color: SERIES_COLORS[2] },
  { key: 'newcomerFriendliness', label: 'Newcomer-friendliness', color: SERIES_COLORS[3] },
] as const;
