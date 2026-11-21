export type ScoreBand = 'excellent' | 'good' | 'fair' | 'poor' | 'unknown';

export interface ScoreBandInfo {
  band: ScoreBand;
  label: string;
  /** Hex color used by the badge and the UI so both always agree. */
  color: string;
}

// Display-only bands for the 0-100 score the LLM produced; they do not influence scoring.
export function scoreBand(score: number | null | undefined): ScoreBandInfo {
  if (score === null || score === undefined || Number.isNaN(score)) {
    return { band: 'unknown', label: 'Unknown', color: '#9f9f9f' };
  }
  if (score >= 80) return { band: 'excellent', label: 'Excellent', color: '#2ea44f' };
  if (score >= 60) return { band: 'good', label: 'Good', color: '#97ca00' };
  if (score >= 40) return { band: 'fair', label: 'Fair', color: '#dfb317' };
  return { band: 'poor', label: 'Poor', color: '#e05d44' };
}
