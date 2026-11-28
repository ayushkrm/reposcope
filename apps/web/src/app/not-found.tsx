import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-xl flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="rounded-full bg-brand-100 px-3 py-1 text-sm font-semibold text-brand-700">
        404
      </p>
      <h1 className="font-display text-3xl font-bold tracking-tight">Page not found</h1>
      <p className="text-ink-soft">
        That page doesn&apos;t exist, or the repository hasn&apos;t been analyzed yet.
      </p>
      <Link
        href="/"
        className="mt-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
      >
        Analyze a repository
      </Link>
    </main>
  );
}
