import { describe, expect, it } from 'vitest';
import { LlmAnalysisSchema } from './analysis';
import { parseRepoSlug } from './repo';
import { scoreBand } from './score';

describe('parseRepoSlug', () => {
  it('parses owner/name and lowercases it', () => {
    expect(parseRepoSlug('Vercel/Next.js')).toEqual({ owner: 'vercel', name: 'next.js' });
  });

  it('accepts GitHub URLs', () => {
    expect(parseRepoSlug('https://github.com/expressjs/express/')).toEqual({
      owner: 'expressjs',
      name: 'express',
    });
    expect(parseRepoSlug('https://github.com/a/b.git')).toEqual({ owner: 'a', name: 'b' });
  });

  it('rejects invalid input', () => {
    for (const bad of ['', 'nope', 'a/b/c', '-bad/repo', 'owner/..', 'own er/repo', 'a/b c']) {
      expect(parseRepoSlug(bad)).toBeNull();
    }
  });
});

describe('scoreBand', () => {
  it('maps scores to bands at the boundaries', () => {
    expect(scoreBand(80).band).toBe('excellent');
    expect(scoreBand(79).band).toBe('good');
    expect(scoreBand(60).band).toBe('good');
    expect(scoreBand(40).band).toBe('fair');
    expect(scoreBand(39).band).toBe('poor');
    expect(scoreBand(null).band).toBe('unknown');
  });
});

describe('LlmAnalysisSchema', () => {
  const valid = {
    overall: 70,
    activity: 80,
    responsiveness: 60,
    newcomerFriendliness: 65,
    verdict: 'Healthy and active.',
    strengths: [{ text: 'Frequent commits', metrics: ['medianCommitsPerWeek'] }],
    risks: [],
    suggestions: [{ text: 'Add a CONTRIBUTING guide', metrics: ['hasContributing'] }],
    confidence: 'medium',
    citedMetrics: ['medianCommitsPerWeek', 'hasContributing'],
  };

  it('accepts a valid analysis', () => {
    expect(LlmAnalysisSchema.safeParse(valid).success).toBe(true);
  });

  it('rejects unknown metric names', () => {
    const bad = { ...valid, citedMetrics: ['madeUpMetric'] };
    expect(LlmAnalysisSchema.safeParse(bad).success).toBe(false);
  });

  it('rejects claims whose metrics are missing from citedMetrics', () => {
    const bad = { ...valid, citedMetrics: ['medianCommitsPerWeek'] };
    expect(LlmAnalysisSchema.safeParse(bad).success).toBe(false);
  });

  it('rejects out-of-range scores and claims without citations', () => {
    expect(LlmAnalysisSchema.safeParse({ ...valid, overall: 101 }).success).toBe(false);
    const noCitation = { ...valid, strengths: [{ text: 'Great', metrics: [] }] };
    expect(LlmAnalysisSchema.safeParse(noCitation).success).toBe(false);
  });
});
