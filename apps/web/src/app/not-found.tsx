import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[calc(100vh-3.5rem)] max-w-xl flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="text-sm font-semibold text-sky-400">404</p>
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="text-slate-400">
        That page doesn&apos;t exist, or the repository hasn&apos;t been analyzed yet.
      </p>
      <Link
        href="/"
        className="mt-2 rounded-md bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500"
      >
        Analyze a repository
      </Link>
    </main>
  );
}
