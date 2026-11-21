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
  if (latest === null || previous === null) return <span className="text-slate-500">—</span>;
  const delta = latest - previous;
  // Arrow + sign + number carry the meaning, so color is only a reinforcement.
  if (delta === 0) return <span className="text-slate-400">→ 0</span>;
  return delta > 0 ? (
    <span className="text-emerald-400">▲ +{delta}</span>
  ) : (
    <span className="text-red-400">▼ {delta}</span>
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
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="mb-6 text-2xl font-bold tracking-tight">Watchlist</h1>
      {state.kind === 'loading' && <LoadingBlock />}
      {state.kind === 'error' && <ErrorState message={state.message} />}
      {state.kind === 'anonymous' && (
        <EmptyState
          title="Log in to see your watchlist"
          message="Watched repos are re-analyzed every night so you can track their health."
          action={
            <a href={LOGIN_URL} className="text-sky-400 underline">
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
            <Link href="/" className="text-sky-400 underline">
              Analyze a repo
            </Link>
          }
        />
      )}
      {state.kind === 'ready' && state.items.length > 0 && (
        <ul className="divide-y divide-slate-800 rounded-lg border border-slate-800">
          {state.items.map((item) => {
            const band = scoreBand(item.latestScore);
            return (
              <li key={item.repoId}>
                <Link
                  href={`/repo/${item.owner}/${item.name}`}
                  className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-slate-900"
                >
                  <div>
                    <p className="font-medium">
                      {item.owner}/{item.name}
                    </p>
                    <p className="text-xs text-slate-500">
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
                      <span className="text-lg font-semibold">{item.latestScore ?? '—'}</span>
                      <span className="text-xs text-slate-500">{band.label}</span>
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
