'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { parseRepoSlug, type RepoSlug } from '@reposcope/shared';
import { ApiError, LOGIN_URL, analyzeRepo, getJob } from '@/lib/api';
import { PollAbortedError, PollTimeoutError, pollJob } from '@/lib/poll';
import { Spinner } from './ui/States';

type Phase =
  | { kind: 'idle' }
  | { kind: 'submitting' }
  | { kind: 'queued' }
  | { kind: 'active' }
  | { kind: 'needs-login' }
  | { kind: 'error'; message: string };

const PROGRESS_LABEL: Partial<Record<Phase['kind'], string>> = {
  submitting: 'Starting analysis…',
  queued: 'Waiting in the queue…',
  active: 'Collecting GitHub data and scoring… (usually under a minute)',
};

export function RepoSearchForm({ initialValue = '' }: { initialValue?: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initialValue);
  const [touched, setTouched] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const abortRef = useRef<AbortController | null>(null);

  // Stop polling if the user navigates away mid-analysis.
  useEffect(() => () => abortRef.current?.abort(), []);

  const slug = parseRepoSlug(value);
  const showInvalid = touched && value.trim() !== '' && !slug;
  const busy = phase.kind === 'submitting' || phase.kind === 'queued' || phase.kind === 'active';

  const goToReport = (s: RepoSlug) => router.push(`/repo/${s.owner}/${s.name}`);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (!slug || busy) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase({ kind: 'submitting' });

    try {
      const result = await analyzeRepo(`${slug.owner}/${slug.name}`);
      if (result.kind === 'cached') {
        goToReport(slug);
        return;
      }
      const final = await pollJob(result.jobId, {
        getJob,
        signal: controller.signal,
        onStatus: (s) => setPhase({ kind: s.status === 'active' ? 'active' : 'queued' }),
      });
      if (final.status === 'done') {
        goToReport(slug);
      } else {
        setPhase({
          kind: 'error',
          message: final.error ?? 'The analysis failed. Please try again.',
        });
      }
    } catch (err) {
      if (err instanceof PollAbortedError) return;
      if (err instanceof ApiError && err.status === 401) {
        setPhase({ kind: 'needs-login' });
      } else if (err instanceof PollTimeoutError) {
        setPhase({
          kind: 'error',
          message: 'This is taking longer than usual. Check back in a few minutes.',
        });
      } else {
        setPhase({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Something went wrong.',
        });
      }
    }
  }

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-xl" noValidate>
      <label htmlFor="repo" className="sr-only">
        GitHub repository
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="repo"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={() => setTouched(true)}
          placeholder="owner/name, e.g. expressjs/express"
          autoComplete="off"
          spellCheck={false}
          disabled={busy}
          aria-invalid={showInvalid}
          aria-describedby="repo-help"
          className="flex-1 rounded-md border border-slate-700 bg-slate-900 px-4 py-3 text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded-md bg-sky-600 px-5 py-3 font-medium text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Analyze
        </button>
      </div>

      <div id="repo-help" className="mt-3 min-h-6 text-sm" aria-live="polite">
        {showInvalid && (
          <p className="text-red-300">Enter a repository as owner/name or paste its GitHub URL.</p>
        )}
        {busy && <Spinner label={PROGRESS_LABEL[phase.kind]} />}
        {phase.kind === 'needs-login' && (
          <p className="text-slate-300">
            <a href={LOGIN_URL} className="text-sky-400 underline">
              Log in with GitHub
            </a>{' '}
            to analyze repositories. We use your token so requests count against your own GitHub
            rate limit.
          </p>
        )}
        {phase.kind === 'error' && <p className="text-red-300">{phase.message}</p>}
      </div>
    </form>
  );
}
