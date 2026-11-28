'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { RepoReportResponse, RepoSlug, TrendPoint } from '@reposcope/shared';
import { getRepoReport, getTrend } from '@/lib/api';
import { RepoSearchForm } from '../RepoSearchForm';
import { BUTTON, Card, EmptyState, ErrorState, LoadingBlock } from '../ui/States';
import { CopyBadgeButton } from './CopyBadgeButton';
import { ReportBody } from './ReportBody';
import { TrendChart } from './TrendChart';
import { WatchButton } from './WatchButton';

type State =
  | { kind: 'loading' }
  | { kind: 'not-found' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; report: RepoReportResponse; trend: TrendPoint[] };

export function ReportClient({ slug }: { slug: RepoSlug }) {
  const [state, setState] = useState<State>({ kind: 'loading' });

  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      const report = await getRepoReport(slug);
      if (!report) {
        setState({ kind: 'not-found' });
        return;
      }
      // The trend is optional extra; don't fail the whole page if it errors.
      const trend = await getTrend(slug).catch(() => []);
      setState({ kind: 'ready', report, trend });
    } catch (err) {
      setState({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Could not load the report.',
      });
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  const fullName = `${slug.owner}/${slug.name}`;

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-8 sm:py-10">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface/80 p-5 shadow-[0_1px_2px_rgba(36,33,47,0.04)] backdrop-blur sm:p-6">
        <div className="flex min-w-0 items-center gap-4">
          <span
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-lg font-bold text-brand-700"
            aria-hidden
          >
            {slug.name.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-ink-muted">Health report</p>
            <h1 className="truncate font-mono text-xl font-medium sm:text-2xl">
              <a
                href={`https://github.com/${fullName}`}
                target="_blank"
                rel="noreferrer"
                className="hover:text-brand-700"
              >
                {fullName}
              </a>
            </h1>
            {state.kind === 'ready' && (
              <p className="mt-1 flex flex-wrap gap-1.5 text-xs">
                {state.report.repo.language && (
                  <span className="rounded-full bg-powder-100 px-2.5 py-0.5 font-medium text-powder-700">
                    {state.report.repo.language}
                  </span>
                )}
              </p>
            )}
          </div>
        </div>
        {state.kind === 'ready' && (
          <div className="flex flex-wrap gap-2">
            <WatchButton repoId={state.report.repo.id} />
            <CopyBadgeButton slug={slug} />
            <Link href={`/r/${slug.owner}/${slug.name}`} className={BUTTON.secondary}>
              Share page
            </Link>
          </div>
        )}
      </header>

      {state.kind === 'loading' && <LoadingBlock label="Loading report…" />}
      {state.kind === 'error' && (
        <ErrorState
          message={state.message}
          action={
            <button type="button" onClick={() => void load()} className={BUTTON.secondary}>
              Try again
            </button>
          }
        />
      )}
      {state.kind === 'not-found' && (
        <EmptyState
          title="Not analyzed yet"
          message="Run the first analysis to see this repository's health report."
          action={
            <div className="flex justify-center">
              <RepoSearchForm initialValue={fullName} />
            </div>
          }
        />
      )}
      {state.kind === 'ready' && (
        <>
          <ReportBody
            report={state.report}
            trend={
              <Card title="Score trend" subtitle="Overall and sub-scores after each analysis">
                <TrendChart points={state.trend} />
              </Card>
            }
          />
          <Card tone="brand" className="flex flex-col items-center gap-3 text-center">
            <p className="text-sm font-medium text-ink">Re-analyze or try another repository</p>
            <RepoSearchForm initialValue={fullName} />
          </Card>
        </>
      )}
    </main>
  );
}
