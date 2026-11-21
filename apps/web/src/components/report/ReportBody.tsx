import type { RepoReportResponse, SnapshotDto } from '@reposcope/shared';
import { formatDate } from '@/lib/format';
import { Card, EmptyState, ErrorState } from '../ui/States';
import { InsightList } from './InsightList';
import { MetricsTable } from './MetricsTable';
import { ScoreGauge } from './ScoreGauge';
import { SubScoreBars } from './SubScoreBars';

// Server-safe (no hooks): shared by the interactive report page and the public SSR share page.

function SnapshotMeta({ snapshot }: { snapshot: SnapshotDto }) {
  return (
    <p className="text-xs text-slate-500">
      Analyzed {formatDate(snapshot.takenAt)}
      {snapshot.model && ` · ${snapshot.model}`}
      {snapshot.promptVersion && ` · ${snapshot.promptVersion}`}
      {snapshot.analysis && ` · confidence ${snapshot.analysis.confidence}`}
    </p>
  );
}

export function ReportBody({ report }: { report: RepoReportResponse }) {
  const { snapshot } = report;

  if (!snapshot) {
    return (
      <EmptyState
        title="No report yet"
        message="This repository hasn't been analyzed successfully yet."
      />
    );
  }

  if (snapshot.facts.status === 'insufficient_data') {
    return (
      <div className="space-y-3">
        <EmptyState
          title="Not enough activity to score"
          message={`${snapshot.facts.reason} Scores would be unreliable, so we don't produce one.`}
        />
        <SnapshotMeta snapshot={snapshot} />
      </div>
    );
  }

  if (snapshot.status === 'failed' || !snapshot.analysis) {
    return (
      <ErrorState
        title="Scoring failed"
        message="We collected the data but couldn't produce a valid analysis. Try analyzing again."
      />
    );
  }

  const { analysis, facts } = snapshot;
  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-[auto_1fr]">
        <Card className="flex flex-col items-center justify-center">
          <ScoreGauge score={analysis.overall} />
        </Card>
        <Card title="Breakdown">
          <SubScoreBars subScores={analysis} />
          <p className="mt-5 text-slate-200">{analysis.verdict}</p>
        </Card>
      </div>

      <Card>
        <div className="grid gap-6 md:grid-cols-3">
          <InsightList kind="strengths" claims={analysis.strengths} />
          <InsightList kind="risks" claims={analysis.risks} />
          <InsightList kind="suggestions" claims={analysis.suggestions} />
        </div>
      </Card>

      <Card title={`Facts (last ${facts.windowDays} days, bots excluded)`}>
        <MetricsTable facts={facts} cited={analysis.citedMetrics} />
      </Card>

      <SnapshotMeta snapshot={snapshot} />
    </div>
  );
}
