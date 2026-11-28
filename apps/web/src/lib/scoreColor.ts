// UI color for a 0-100 score. Always shown next to the number itself, so color only reinforces.
export const SCORE_COLORS = {
  good: '#0B6E5F',
  fair: '#C2620B',
  poor: '#A3312A',
} as const;

export function scoreColor(score: number): string {
  if (score >= 70) return SCORE_COLORS.good;
  if (score >= 50) return SCORE_COLORS.fair;
  return SCORE_COLORS.poor;
}
