import { RepoSearchForm } from '@/components/RepoSearchForm';

interface HomePageProps {
  // The API redirects here with ?authError=<reason> when login fails.
  searchParams: Promise<{ authError?: string | string[] }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const { authError } = await searchParams;

  return (
    <main className="mx-auto flex min-h-[calc(100vh-3.5rem)] max-w-3xl flex-col items-center justify-center gap-6 px-6 text-center">
      {authError && (
        <p role="alert" className="rounded-md bg-red-950 px-4 py-2 text-sm text-red-200">
          GitHub login failed. Please try again.
        </p>
      )}
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">How healthy is that repo?</h1>
      <p className="max-w-xl text-slate-400">
        Paste a GitHub repository to get a 0–100 health score with Activity, Responsiveness and
        Newcomer-friendliness sub-scores, explained from real facts.
      </p>
      <RepoSearchForm />
    </main>
  );
}
