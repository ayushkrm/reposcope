'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { scoreBand, type WatchlistItem } from '@reposcope/shared';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/States';
import { ApiError, LOGIN_URL, getWatchlist } from '@/lib/api';
import { formatDate } from '@/lib/format';

type State =
  | { kind: 'loading' }
  | { kind: 'anonymous' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; items: WatchlistItem[] };

function Change({ latest, previous }: { latest: number | null; previous: number | null }) {
  if (latest === null || previous === null) return <span className="text-ink-muted">—</span>;
  const delta = latest - previous;
  // Arrow + sign + number carry the meaning, so color is only a reinforcement.
  if (delta === 0)
    return <span className="rounded-full bg-canvas px-2 py-0.5 text-ink-soft">→ 0</span>;
  return delta > 0 ? (
    <span className="rounded-full bg-mint-100 px-2 py-0.5 font-medium text-mint-700">
      ▲ +{delta}
    </span>
  ) : (
    <span className="rounded-full bg-rose-100 px-2 py-0.5 font-medium text-rose-700">
      ▼ {delta}
    </span>
  );
}

export default function WatchlistPage() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    getWatchlist()
      .then((items) => setState({ kind: 'ready', items }))
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401) setState({ kind: 'anonymous' });
        else
          setState({
            kind: 'error',
            message: err instanceof Error ? err.message : 'Could not load',
          });
      });
  }, []);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight">Watchlist</h1>
        <p className="mt-1 text-sm text-ink-soft">Re-analyzed every night at 02:00 UTC.</p>
      </div>
      {state.kind === 'loading' && <LoadingBlock />}
      {state.kind === 'error' && <ErrorState message={state.message} />}
      {state.kind === 'anonymous' && (
        <EmptyState
          title="Log in to see your watchlist"
          message="Watched repos are re-analyzed every night so you can track their health."
          action={
            <a href={LOGIN_URL} className="font-semibold text-brand-700 underline">
              Log in with GitHub
            </a>
          }
        />
      )}
      {state.kind === 'ready' && state.items.length === 0 && (
        <EmptyState
          title="Nothing watched yet"
          message="Open a report and press Watch to track a repository here."
          action={
            <Link href="/" className="font-semibold text-brand-700 underline">
              Analyze a repo
            </Link>
          }
        />
      )}
      {state.kind === 'ready' && state.items.length > 0 && (
        <ul className="space-y-2">
          {state.items.map((item) => {
            const band = scoreBand(item.latestScore);
            return (
              <li key={item.repoId}>
                <Link
                  href={`/repo/${item.owner}/${item.name}`}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-line bg-surface px-4 py-3.5 shadow-[0_1px_2px_rgba(36,33,47,0.04)] transition hover:border-brand-200 hover:bg-brand-50"
                >
                  <div>
                    <p className="font-semibold text-ink">
                      {item.owner}/{item.name}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {item.latestTakenAt
                        ? `Updated ${formatDate(item.latestTakenAt)}`
                        : 'Not scored yet'}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-sm tabular-nums">
                    <Change latest={item.latestScore} previous={item.previousScore} />
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ background: band.color }}
                        aria-hidden
                      />
                      <span className="font-display text-xl font-bold text-ink">
                        {item.latestScore ?? '—'}
                      </span>
                      <span className="text-xs text-ink-muted">{band.label}</span>
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
