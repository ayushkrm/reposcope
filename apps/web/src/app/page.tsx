import type { ReactNode } from 'react';
import { RepoSearchForm } from '@/components/RepoSearchForm';
import { ScoreGauge } from '@/components/report/ScoreGauge';
import { SubScoreBars } from '@/components/report/SubScoreBars';
import { API_URL, SITE_URL } from '@/lib/api';

interface HomePageProps {
  // The API redirects here with ?authError=<reason> when login fails.
  searchParams: Promise<{ authError?: string | string[] }>;
}

const ICON_PROPS = {
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'var(--color-brand-600)',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  'aria-hidden': true,
};

const FEATURES: { title: string; text: ReactNode; icon: ReactNode }[] = [
  {
    title: 'Health score + sub-scores',
    text: 'One 0–100 score, split into Activity, Responsiveness and Newcomer-friendliness.',
    icon: (
      <svg {...ICON_PROPS}>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    ),
  },
  {
    title: 'Insights that cite facts',
    text: 'A verdict, strengths, risks and suggestions — each linked to the measured facts it relies on.',
    icon: (
      <svg {...ICON_PROPS}>
        <path d="M4 6h16M4 12h10M4 18h13" />
      </svg>
    ),
  },
  {
    title: 'Raw facts table',
    text: 'Merge time, first response, close ratio, commits/week, contributor share, stale ratios and more.',
    icon: (
      <svg {...ICON_PROPS}>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M3 10h18M9 10v10" />
      </svg>
    ),
  },
  {
    title: 'Nightly trends',
    text: 'Watched repos are re-analyzed at 02:00 UTC, so you see the score move over time.',
    icon: (
      <svg {...ICON_PROPS}>
        <path d="M3 17l6-6 4 4 8-8" />
        <path d="M15 7h6v6" />
      </svg>
    ),
  },
  {
    title: 'Compare & watchlist',
    text: 'Put 2–3 repos side by side, and track the ones you rely on with score-change indicators.',
    icon: (
      <svg {...ICON_PROPS}>
        <rect x="3" y="5" width="7" height="14" rx="1.5" />
        <rect x="14" y="5" width="7" height="14" rx="1.5" />
      </svg>
    ),
  },
  {
    title: 'Share page + badge',
    text: (
      <>
        A public <code className="font-mono text-sm">/r/owner/name</code> page with OpenGraph tags,
        and an SVG badge for your README.
      </>
    ),
    icon: (
      <svg {...ICON_PROPS}>
        <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
        <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
      </svg>
    ),
  },
];

const STEPS: { step: string; title: string; text: ReactNode }[] = [
  {
    step: '01 · Collect',
    title: 'Facts from GitHub',
    text: (
      <>
        GraphQL and REST APIs, 90-day window, bots excluded. Under 10 PRs and 10 issues returns{' '}
        <code className="font-mono text-sm">insufficient_data</code> with no model call.
      </>
    ),
  },
  {
    step: '02 · Score',
    title: 'LLM reads the facts',
    text: 'Scores and insights come back as strict JSON. A fallback provider takes over if the primary one fails.',
  },
  {
    step: '03 · Validate',
    title: 'Checked with zod',
    text: 'One retry, then the snapshot is marked failed. Every snapshot records the model and prompt version.',
  },
];

function SampleReport() {
  return (
    <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-[22px] rounded-[20px] border border-line bg-surface p-7 shadow-[0_24px_48px_-28px_rgba(18,22,26,0.25)]">
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-[15px] font-medium">owner/name</span>
        <span className="rounded-full border border-line px-2.5 py-1 text-xs text-ink-muted">
          Sample report
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-6">
        <ScoreGauge score={82} size={132} showBand={false} />
        <div className="min-w-48 flex-1">
          <SubScoreBars
            subScores={{ activity: 88, responsiveness: 79, newcomerFriendliness: 64 }}
          />
        </div>
      </div>
      <div className="rounded-xl bg-canvas p-4 text-sm leading-relaxed text-[#3b4248]">
        <strong className="text-ink">Verdict.</strong> Actively maintained with fast PR reviews;
        first-time contributors wait longer than regulars.
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {['Median PR merge time', 'First-time contributor merge rate'].map((chip) => (
            <span
              key={chip}
              className="rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-xs"
            >
              {chip}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const { authError } = await searchParams;
  const badgeSnippet = `[![RepoScope health](${API_URL}/badge/owner/name.svg)](${SITE_URL}/r/owner/name)`;

  return (
    <main>
      <section className="mx-auto flex max-w-6xl flex-wrap items-center gap-14 px-4 pt-12 pb-20 sm:px-8 sm:pt-[72px] sm:pb-[88px]">
        <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-7">
          {authError && (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700"
            >
              GitHub login failed. Please try again.
            </p>
          )}
          <span className="self-start rounded-full bg-brand-100 px-3 py-1.5 font-mono text-[13px] text-brand-600">
            Open source · MIT
          </span>
          <h1 className="font-display text-[44px] leading-[1.02] font-bold tracking-[-0.035em] sm:text-[64px]">
            Is this repo healthy? Know in under a minute.
          </h1>
          <p className="max-w-[540px] text-[19px] leading-[1.55] text-ink-soft">
            Paste <code className="font-mono text-[17px] text-ink">owner/name</code>. RepoScope
            measures activity, responsiveness and newcomer-friendliness from GitHub data, and every
            insight cites the facts behind it.
          </p>
          <div className="max-w-[560px]">
            <RepoSearchForm />
            <p className="text-sm text-ink-muted">
              Sign-in uses GitHub OAuth. 90-day window, bots excluded.
            </p>
          </div>
        </div>
        <SampleReport />
      </section>

      <section className="border-y border-[#e6e9e7] bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-12 px-4 py-20 sm:px-8 sm:py-[88px]">
          <h2 className="max-w-[640px] font-display text-[32px] leading-tight font-bold tracking-[-0.025em] sm:text-[40px]">
            Everything you check before depending on a repo, in one report.
          </h2>
          <ul className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-5">
            {FEATURES.map((feature) => (
              <li
                key={feature.title}
                className="flex flex-col gap-2.5 rounded-2xl border border-line p-6"
              >
                {feature.icon}
                <h3 className="text-lg font-semibold">{feature.title}</h3>
                <p className="text-[15px] leading-[1.55] text-ink-soft">{feature.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section
        id="how"
        className="mx-auto flex max-w-6xl scroll-mt-6 flex-col gap-10 px-4 py-20 sm:px-8 sm:py-[88px]"
      >
        <div className="flex max-w-[680px] flex-col gap-3">
          <h2 className="font-display text-[32px] leading-tight font-bold tracking-[-0.025em] sm:text-[40px]">
            How scoring works
          </h2>
          <p className="text-[17px] leading-relaxed text-ink-soft">
            No hand-coded weights. Code collects facts; a language model scores from those facts and
            explains its reasoning.
          </p>
        </div>
        <ol className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-5">
          {STEPS.map((step) => (
            <li key={step.step} className="flex flex-col gap-3 border-t-2 border-ink pt-5">
              <span className="font-mono text-sm text-brand-600">{step.step}</span>
              <h3 className="text-xl font-semibold">{step.title}</h3>
              <p className="text-[15px] leading-[1.55] text-ink-soft">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-24 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-10 rounded-3xl bg-ink p-8 text-white sm:p-12">
          <div className="flex flex-[1_1_380px] flex-col gap-3.5">
            <h2 className="font-display text-[28px] leading-tight font-bold tracking-[-0.02em] sm:text-[34px]">
              Show your health in your README
            </h2>
            <p className="text-base leading-relaxed text-[#c4cac6]">
              Drop in the badge. It links to the public share page.
            </p>
          </div>
          <div className="flex min-w-0 flex-[1_1_460px] flex-col gap-3.5">
            <div className="inline-flex self-start overflow-hidden rounded font-[Verdana,sans-serif] text-xs">
              <span className="bg-[#3b4248] px-2 py-1">RepoScope health</span>
              <span className="bg-brand-600 px-2 py-1 font-semibold">82</span>
            </div>
            <pre className="overflow-x-auto rounded-xl border border-[#2e353b] bg-[#1e2328] p-4 font-mono text-[13px] leading-relaxed text-[#d8ddd9]">
              {badgeSnippet}
            </pre>
          </div>
        </div>
      </section>
    </main>
  );
}
