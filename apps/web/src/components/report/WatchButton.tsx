'use client';

import { useEffect, useState } from 'react';
import { ApiError, LOGIN_URL, addToWatchlist, getWatchlist, removeFromWatchlist } from '@/lib/api';
import { BUTTON } from '../ui/States';

type State = 'loading' | 'anonymous' | 'watching' | 'not-watching';

export function WatchButton({ repoId }: { repoId: number }) {
  const [state, setState] = useState<State>('loading');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getWatchlist()
      .then((items) => {
        if (!cancelled)
          setState(items.some((i) => i.repoId === repoId) ? 'watching' : 'not-watching');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setState(err instanceof ApiError && err.status === 401 ? 'anonymous' : 'not-watching');
      });
    return () => {
      cancelled = true;
    };
  }, [repoId]);

  if (state === 'loading') return null;
  if (state === 'anonymous') {
    return (
      <a href={LOGIN_URL} className={BUTTON.secondary}>
        Log in to watch
      </a>
    );
  }

  const watching = state === 'watching';

  async function toggle() {
    setPending(true);
    setError(null);
    try {
      if (watching) await removeFromWatchlist(repoId);
      else await addToWatchlist(repoId);
      setState(watching ? 'not-watching' : 'watching');
    } catch {
      setError('Could not update your watchlist.');
    } finally {
      setPending(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={pending}
        aria-pressed={watching}
        className={
          watching
            ? `${BUTTON.secondary} border-butter-200 bg-butter-50 text-butter-700 hover:bg-butter-100`
            : BUTTON.primary
        }
      >
        {watching ? '★ Watching' : '☆ Watch'}
      </button>
      {error && <span className="text-xs text-rose-700">{error}</span>}
    </span>
  );
}
