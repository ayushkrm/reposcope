import { z } from 'zod';

// Must match the CHECK constraints in apps/api/migrations (see 003_analysis_pipeline.sql).

// pending -> facts_ready -> complete | failed, or straight to insufficient_data (LLM skipped).
export const SnapshotStatusSchema = z.enum([
  'pending',
  'facts_ready',
  'insufficient_data',
  'complete',
  'failed',
]);
export type SnapshotStatus = z.infer<typeof SnapshotStatusSchema>;

export const JobStatusSchema = z.enum(['queued', 'active', 'done', 'failed']);
export type JobStatus = z.infer<typeof JobStatusSchema>;
