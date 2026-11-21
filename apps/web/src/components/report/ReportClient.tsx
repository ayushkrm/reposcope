'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { RepoReportResponse, RepoSlug, TrendPoint } from '@reposcope/shared';
import { getRepoReport, getTrend } from '@/lib/api';
import { RepoSearchForm } from '../RepoSearchForm';
import { Card, EmptyState, ErrorState, LoadingBlock } from '../ui/States';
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
    <main className="mx-auto max-w-5xl space-y-6 px-6 py-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            <a
              href={`https://github.com/${fullName}`}
              target="_blank"
              rel="noreferrer"
              className="hover:underline"
            >
              {fullName}
            </a>
          </h1>
          {state.kind === 'ready' && state.report.repo.language && (
            <p className="text-sm text-slate-400">{state.report.repo.language}</p>
          )}
        </div>
        {state.kind === 'ready' && (
          <div className="flex flex-wrap gap-2">
            <WatchButton repoId={state.report.repo.id} />
            <CopyBadgeButton slug={slug} />
            <Link
              href={`/r/${slug.owner}/${slug.name}`}
              className="rounded-md border border-slate-700 px-3 py-1.5 text-sm hover:bg-slate-800"
            >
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
            <button type="button" onClick={() => void load()} className="text-sm underline">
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
          <ReportBody report={state.report} />
          <Card title="Score trend">
            <TrendChart points={state.trend} />
          </Card>
          <div className="flex justify-center pt-2">
            <RepoSearchForm initialValue={fullName} />
          </div>
        </>
      )}
    </main>
  );
}
