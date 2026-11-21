import { z } from 'zod';
import { MetricNameSchema } from './facts';

const Score = z.number().int().min(0).max(100);

/** A single insight. Every claim must point at the facts that support it. */
export const ClaimSchema = z.object({
  text: z.string().min(1).max(400),
  metrics: z.array(MetricNameSchema).min(1),
});

/** The exact JSON the LLM must return. Anything else is rejected and retried once. */
export const LlmAnalysisSchema = z
  .object({
    overall: Score,
    activity: Score,
    responsiveness: Score,
    newcomerFriendliness: Score,
    verdict: z.string().min(1).max(400),
    strengths: z.array(ClaimSchema).max(6),
    risks: z.array(ClaimSchema).max(6),
    suggestions: z.array(ClaimSchema).max(6),
    confidence: z.enum(['low', 'medium', 'high']),
    citedMetrics: z.array(MetricNameSchema).min(1),
  })
  .superRefine((value, ctx) => {
    // citedMetrics must be the full set of metrics the claims rely on, so the UI can trust it.
    const cited = new Set(value.citedMetrics);
    for (const listName of ['strengths', 'risks', 'suggestions'] as const) {
      value[listName].forEach((claim, index) => {
        for (const metric of claim.metrics) {
          if (!cited.has(metric)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: [listName, index, 'metrics'],
              message: `"${metric}" is used by a claim but missing from citedMetrics`,
            });
          }
        }
      });
    }
  });

export type Claim = z.infer<typeof ClaimSchema>;
export type LlmAnalysis = z.infer<typeof LlmAnalysisSchema>;

export const SubScoresSchema = z.object({
  activity: Score,
  responsiveness: Score,
  newcomerFriendliness: Score,
});
export type SubScores = z.infer<typeof SubScoresSchema>;
