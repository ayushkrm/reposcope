'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { parseRepoSlug, type CompareResponse, type RepoSlug } from '@reposcope/shared';
import { compareRepos } from '@/lib/api';
import { formatHours, formatPercent } from '@/lib/format';
import { BUTTON, Card, EmptyState, ErrorState, LoadingBlock } from '../ui/States';
import { Tabs } from '../ui/Tabs';
import { CompareChart, type CompareSeries } from './CompareChart';

type State =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; data: CompareResponse };

function slugsFromQuery(value: string | null): RepoSlug[] {
  return (value ?? '')
    .split(',')
    .map((s) => parseRepoSlug(s))
    .filter((s) => s !== null)
    .slice(0, 3);
}

export function CompareClient() {
  const router = useRouter();
  const params = useSearchParams();
  const query = params.get('repos');
  const [inputs, setInputs] = useState<string[]>(() => {
    const initial = slugsFromQuery(query).map((s) => `${s.owner}/${s.name}`);
    return [initial[0] ?? '', initial[1] ?? '', initial[2] ?? ''];
  });
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const slugs = slugsFromQuery(query);
    if (slugs.length < 2) return;
    setState({ kind: 'loading' });
    compareRepos(slugs)
      .then((data) => setState({ kind: 'ready', data }))
      .catch((err: unknown) =>
        setState({ kind: 'error', message: err instanceof Error ? err.message : 'Failed' }),
      );
  }, [query]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const filled = inputs.map((v) => v.trim()).filter(Boolean);
    const slugs = filled.map((v) => parseRepoSlug(v));
    if (slugs.some((s) => s === null) || filled.length < 2) {
      setFormError('Enter 2 or 3 repositories as owner/name.');
      return;
    }
    setFormError(null);
    router.push(`/compare?repos=${filled.join(',')}`);
  }

  const scored: CompareSeries[] =
    state.kind === 'ready'
      ? state.data.repos.flatMap((r) =>
          r.snapshot?.analysis ? [{ label: `${r.owner}/${r.name}`, ...r.snapshot.analysis }] : [],
        )
      : [];

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-8 sm:py-10">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">Compare repositories</h1>
        <p className="mt-1 text-sm text-ink-soft">Put 2–3 analyzed repositories side by side.</p>
      </div>

      <form
        onSubmit={submit}
        className="grid gap-2 rounded-2xl border border-line bg-surface/80 p-3 shadow-[0_1px_2px_rgba(36,33,47,0.04)] sm:grid-cols-[1fr_1fr_1fr_auto]"
        noValidate
      >
        {inputs.map((value, i) => (
          <input
            key={i}
            aria-label={`Repository ${i + 1}`}
            value={value}
            placeholder={i === 2 ? 'owner/name (optional)' : 'owner/name'}
            onChange={(e) =>
              setInputs((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))
            }
            className="rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand-600 focus:ring-4 focus:ring-brand-100 focus:outline-none"
          />
        ))}
        <button type="submit" className={BUTTON.primary}>
          Compare
        </button>
      </form>
      {formError && <p className="text-sm text-rose-700">{formError}</p>}

      {state.kind === 'idle' && (
        <EmptyState
          title="Pick 2–3 repositories"
          message="Only repositories that have been analyzed can be compared."
        />
      )}
      {state.kind === 'loading' && <LoadingBlock />}
      {state.kind === 'error' && <ErrorState message={state.message} />}
      {state.kind === 'ready' && (
        <Tabs
          label="Comparison views"
          items={[
            {
              id: 'scores',
              label: 'Scores',
              icon: '▥',
              tone: 'powder',
              content:
                scored.length >= 2 ? (
                  <Card title="Scores">
                    <CompareChart repos={scored} />
                  </Card>
                ) : (
                  <EmptyState
                    title="Not enough scored repos"
                    message="At least two of these need a completed analysis."
                  />
                ),
            },
            {
              id: 'details',
              label: 'Details',
              icon: '☰',
              tone: 'butter',
              content: (
                <Card title="Key facts" subtitle="Latest analysis of each repository">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm tabular-nums">
                      <thead className="text-xs text-ink-muted">
                        <tr>
                          <th className="py-2 pr-4 font-medium">Repository</th>
                          <th className="py-2 pr-4 font-medium">Overall</th>
                          <th className="py-2 pr-4 font-medium">PR merge (median)</th>
                          <th className="py-2 pr-4 font-medium">First response</th>
                          <th className="py-2 pr-4 font-medium">Issue close</th>
                          <th className="py-2 pr-4 font-medium">Commits/wk</th>
                          <th className="py-2 font-medium">Good first issues</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line text-ink">
                        {state.data.repos.map((r) => {
                          const facts = r.snapshot?.facts;
                          const m = facts?.status === 'ok' ? facts.metrics : null;
                          return (
                            <tr key={`${r.owner}/${r.name}`}>
                              <td className="py-2 pr-4">
                                <Link
                                  href={`/repo/${r.owner}/${r.name}`}
                                  className="font-medium hover:text-brand-700"
                                >
                                  {r.owner}/{r.name}
                                </Link>
                              </td>
                              <td className="py-2 pr-4 font-semibold">
                                {r.snapshot?.overallScore ?? '—'}
                              </td>
                              <td className="py-2 pr-4">
                                {m ? formatHours(m.medianPrMergeHours) : '—'}
                              </td>
                              <td className="py-2 pr-4">
                                {m ? formatHours(m.medianFirstResponseHours) : '—'}
                              </td>
                              <td className="py-2 pr-4">
                                {m ? formatPercent(m.issueCloseRatio) : '—'}
                              </td>
                              <td className="py-2 pr-4">{m ? m.medianCommitsPerWeek : '—'}</td>
                              <td className="py-2">{m ? m.goodFirstIssueCount : '—'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </Card>
              ),
            },
          ]}
        />
      )}
    </main>
  );
}
