import {
  FactsSchema,
  LlmAnalysisSchema,
  SubScoresSchema,
  type RepoSummary,
  type SnapshotDto,
  type TrendPoint,
} from '@reposcope/shared';
import type { Repo } from '../db/repos';
import type { Snapshot } from '../db/snapshots';

// JSONB columns are re-validated on the way out, so the web can trust every response.

export function toRepoSummary(repo: Repo): RepoSummary {
  return {
    id: repo.id,
    owner: repo.owner,
    name: repo.name,
    language: repo.language,
    lastSyncedAt: repo.lastSyncedAt?.toISOString() ?? null,
  };
}

export function toSnapshotDto(snapshot: Snapshot): SnapshotDto | null {
  const facts = FactsSchema.safeParse(snapshot.facts);
  if (!facts.success) {
    // Old rows from a previous facts shape: hide rather than crash the page.
    console.warn(`[api] snapshot ${snapshot.id} has facts that no longer match the schema`);
    return null;
  }
  const analysis =
    snapshot.status === 'complete' ? LlmAnalysisSchema.safeParse(snapshot.llmOutput) : null;
  const subScores = SubScoresSchema.safeParse(snapshot.subScores);
  return {
    id: snapshot.id,
    takenAt: snapshot.takenAt.toISOString(),
    status: snapshot.status,
    facts: facts.data,
    analysis: analysis?.success ? analysis.data : null,
    overallScore: snapshot.overallScore,
    subScores: subScores.success ? subScores.data : null,
    model: snapshot.model,
    promptVersion: snapshot.promptVersion,
  };
}

export function toTrendPoint(snapshot: Snapshot): TrendPoint | null {
  const subScores = SubScoresSchema.safeParse(snapshot.subScores);
  if (snapshot.overallScore === null || !subScores.success) return null;
  return {
    snapshotId: snapshot.id,
    takenAt: snapshot.takenAt.toISOString(),
    overall: snapshot.overallScore,
    ...subScores.data,
  };
}
