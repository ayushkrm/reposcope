'use client';

import { useEffect } from 'react';

// Route-level error boundary: keeps the navbar usable when one page crashes.
export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="font-display text-3xl font-bold tracking-tight">Something went wrong</h1>
      <p className="text-ink-soft">An unexpected error occurred while loading this page.</p>
      <button
        type="button"
        onClick={reset}
        className="mt-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
      >
        Try again
      </button>
    </main>
  );
}
