import { z } from 'zod';
import { LlmAnalysisSchema, SubScoresSchema } from './analysis';
import { FactsSchema } from './facts';
import { JobStatusSchema, SnapshotStatusSchema } from './status';

// Request/response contracts shared by the API (which builds them) and the web (which parses them).

export const AnalyzeRequestSchema = z.object({ repo: z.string().min(1).max(200) });

export const AnalyzeResponseSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('cached'), snapshotId: z.number().int() }),
  z.object({ kind: z.literal('queued'), jobId: z.number().int() }),
]);
export type AnalyzeResponse = z.infer<typeof AnalyzeResponseSchema>;

export const JobStatusResponseSchema = z.object({
  status: JobStatusSchema,
  snapshotId: z.number().int().nullable(),
  error: z.string().nullable(),
});
export type JobStatusResponse = z.infer<typeof JobStatusResponseSchema>;

export const SnapshotSchema = z.object({
  id: z.number().int(),
  takenAt: z.string(),
  status: SnapshotStatusSchema,
  facts: FactsSchema,
  analysis: LlmAnalysisSchema.nullable(),
  overallScore: z.number().int().nullable(),
  subScores: SubScoresSchema.nullable(),
  model: z.string().nullable(),
  promptVersion: z.string().nullable(),
});
export type SnapshotDto = z.infer<typeof SnapshotSchema>;

export const RepoSummarySchema = z.object({
  id: z.number().int(),
  owner: z.string(),
  name: z.string(),
  language: z.string().nullable(),
  lastSyncedAt: z.string().nullable(),
});
export type RepoSummary = z.infer<typeof RepoSummarySchema>;

export const RepoReportResponseSchema = z.object({
  repo: RepoSummarySchema,
  snapshot: SnapshotSchema.nullable(),
});
export type RepoReportResponse = z.infer<typeof RepoReportResponseSchema>;

export const TrendPointSchema = z.object({
  snapshotId: z.number().int(),
  takenAt: z.string(),
  overall: z.number().int(),
  activity: z.number().int(),
  responsiveness: z.number().int(),
  newcomerFriendliness: z.number().int(),
});
export type TrendPoint = z.infer<typeof TrendPointSchema>;

export const TrendResponseSchema = z.object({ points: z.array(TrendPointSchema) });

export const WatchlistItemSchema = z.object({
  repoId: z.number().int(),
  owner: z.string(),
  name: z.string(),
  latestScore: z.number().int().nullable(),
  previousScore: z.number().int().nullable(),
  latestTakenAt: z.string().nullable(),
});
export type WatchlistItem = z.infer<typeof WatchlistItemSchema>;

export const WatchlistResponseSchema = z.object({ items: z.array(WatchlistItemSchema) });

export const WatchlistAddRequestSchema = z.object({ repoId: z.number().int().positive() });

export const CompareResponseSchema = z.object({
  repos: z.array(
    z.object({
      owner: z.string(),
      name: z.string(),
      snapshot: SnapshotSchema.nullable(),
    }),
  ),
});
export type CompareResponse = z.infer<typeof CompareResponseSchema>;

export const ApiErrorSchema = z.object({ error: z.string(), message: z.string().optional() });
