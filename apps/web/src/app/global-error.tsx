'use client';

// Last-resort boundary for errors in the root layout itself; must render its own <html>.
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          fontFamily: 'system-ui, sans-serif',
          background: '#020617',
          color: '#f1f5f9',
          padding: '4rem',
          textAlign: 'center',
        }}
      >
        <h1>RepoScope hit an unexpected error</h1>
        <button type="button" onClick={reset} style={{ marginTop: '1rem', padding: '0.5rem 1rem' }}>
          Reload
        </button>
      </body>
    </html>
  );
}
