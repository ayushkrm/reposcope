'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { parseRepoSlug, type RepoSlug } from '@reposcope/shared';
import { ApiError, LOGIN_URL, analyzeRepo, getJob } from '@/lib/api';
import { PollAbortedError, PollTimeoutError, pollJob } from '@/lib/poll';
import { BUTTON, Spinner } from './ui/States';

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
      <div className="flex flex-wrap gap-3">
        <div
          className={`flex min-h-14 flex-[1_1_280px] items-center gap-2.5 rounded-xl border-[1.5px] bg-surface px-4 focus-within:border-brand-600 focus-within:ring-4 focus-within:ring-brand-100 ${
            showInvalid ? 'border-rose-700' : 'border-[#cbd1cd]'
          }`}
        >
          <span className="font-mono text-[15px] text-ink-muted" aria-hidden>
            github.com/
          </span>
          <input
            id="repo"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onBlur={() => setTouched(true)}
            placeholder="owner/name"
            autoComplete="off"
            spellCheck={false}
            disabled={busy}
            aria-invalid={showInvalid}
            aria-describedby="repo-help"
            className="min-w-0 flex-1 border-0 bg-transparent font-mono text-base text-ink outline-none placeholder:text-ink-muted focus-visible:outline-none disabled:opacity-60"
          />
        </div>
        <button type="submit" disabled={busy} className={BUTTON.primaryLarge}>
          Analyze
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            aria-hidden
          >
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
      </div>

      <div id="repo-help" className="mt-3 min-h-6 text-sm" aria-live="polite">
        {showInvalid && (
          <p className="text-rose-700">Enter a repository as owner/name or paste its GitHub URL.</p>
        )}
        {busy && <Spinner label={PROGRESS_LABEL[phase.kind]} />}
        {phase.kind === 'needs-login' && (
          <p className="text-ink-soft">
            <a href={LOGIN_URL} className="font-semibold text-brand-700 underline">
              Log in with GitHub
            </a>{' '}
            to analyze repositories. We use your token so requests count against your own GitHub
            rate limit.
          </p>
        )}
        {phase.kind === 'error' && <p className="text-rose-700">{phase.message}</p>}
      </div>
    </form>
  );
}
