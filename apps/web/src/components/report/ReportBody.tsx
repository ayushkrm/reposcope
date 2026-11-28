import type { ReactNode } from 'react';
import type { RepoReportResponse, SnapshotDto } from '@reposcope/shared';
import { formatDate } from '@/lib/format';
import { Card, EmptyState, ErrorState } from '../ui/States';
import { Tabs, type TabItem } from '../ui/Tabs';
import { CommitsChart, FlowChart } from './ActivityCharts';
import { DocsChecklist } from './DocsChecklist';
import { InsightList } from './InsightList';
import { MetricsTable } from './MetricsTable';
import { RatioBars } from './RatioBars';
import { ScoreGauge } from './ScoreGauge';
import { StatTiles } from './StatTiles';
import { SubScoreBars } from './SubScoreBars';

// Server-safe (no hooks): shared by the interactive report page and the public SSR share page.
// The tabs themselves are a client component; the panels are rendered here and passed in.

function SnapshotMeta({ snapshot }: { snapshot: SnapshotDto }) {
  return (
    <p className="text-center text-xs text-ink-muted">
      Analyzed {formatDate(snapshot.takenAt)}
      {snapshot.model && ` · ${snapshot.model}`}
      {snapshot.promptVersion && ` · ${snapshot.promptVersion}`}
      {snapshot.analysis && ` · confidence ${snapshot.analysis.confidence}`}
    </p>
  );
}

interface ReportBodyProps {
  report: RepoReportResponse;
  /** The trend tab's content. The share page has no trend data, so it omits the tab. */
  trend?: ReactNode;
}

export function ReportBody({ report, trend }: ReportBodyProps) {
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

  const tabs: TabItem[] = [
    {
      id: 'overview',
      label: 'Overview',
      icon: '◎',
      tone: 'brand',
      content: (
        <div className="space-y-5">
          <div className="grid gap-5 md:grid-cols-[auto_1fr]">
            <Card className="flex flex-col items-center justify-center md:min-w-64">
              <ScoreGauge score={analysis.overall} />
            </Card>
            <Card title="Breakdown" subtitle="Each sub-score is 0–100">
              <SubScoreBars subScores={analysis} />
              <p className="mt-5 rounded-xl bg-brand-50 p-4 text-sm leading-relaxed text-ink">
                {analysis.verdict}
              </p>
            </Card>
          </div>
          <StatTiles facts={facts} />
        </div>
      ),
    },
    {
      id: 'insights',
      label: 'Insights',
      icon: '✦',
      tone: 'mint',
      content: (
        <div className="grid gap-5 lg:grid-cols-3">
          <InsightList kind="strengths" claims={analysis.strengths} />
          <InsightList kind="risks" claims={analysis.risks} />
          <InsightList kind="suggestions" claims={analysis.suggestions} />
        </div>
      ),
    },
    {
      id: 'graphs',
      label: 'Graphs',
      icon: '▥',
      tone: 'powder',
      content: (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Commits per week" subtitle="Last 12 weeks, bots excluded">
            <CommitsChart facts={facts} />
          </Card>
          <Card
            title="Opened vs merged / closed"
            subtitle={`Pull requests and issues, last ${facts.windowDays} days`}
          >
            <FlowChart facts={facts} />
          </Card>
          <Card title="Health ratios" subtitle="Share of items, 0–100%">
            <RatioBars metrics={facts.metrics} />
          </Card>
          <Card title="Community files" subtitle="What a newcomer finds in the repo">
            <DocsChecklist docs={facts.docs} />
          </Card>
        </div>
      ),
    },
    ...(trend
      ? [{ id: 'trend', label: 'Trend', icon: '↗', tone: 'peach' as const, content: trend }]
      : []),
    {
      id: 'facts',
      label: 'Facts',
      icon: '☰',
      tone: 'butter',
      content: (
        <Card
          title="Measured facts"
          subtitle={`Last ${facts.windowDays} days, bots excluded. Cited facts back up the insights.`}
        >
          <MetricsTable facts={facts} cited={analysis.citedMetrics} />
        </Card>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <Tabs
        items={tabs}
        label="Report sections"
        anchorTab={{ prefix: 'metric-', tabId: 'facts' }}
      />
      <SnapshotMeta snapshot={snapshot} />
    </div>
  );
}
