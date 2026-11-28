import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { parseRepoSlug, type RepoSlug } from '@reposcope/shared';
import { ReportBody } from '@/components/report/ReportBody';
import { BUTTON } from '@/components/ui/States';
import { badgeUrl, getRepoReport } from '@/lib/api';

// Public, server-rendered, readable without login: what people land on from a README badge.

interface SharePageProps {
  params: Promise<{ owner: string; name: string }>;
}

// Re-fetch at most every 5 minutes; the nightly cron is the usual source of new data.
const REVALIDATE_SECONDS = 300;

// cache() dedupes the fetch between generateMetadata and the page render.
const loadReport = cache((owner: string, name: string) =>
  getRepoReport(
    { owner, name },
    { next: { revalidate: REVALIDATE_SECONDS }, cache: 'force-cache' },
  ),
);

async function resolveSlug(params: SharePageProps['params']): Promise<RepoSlug | null> {
  const { owner, name } = await params;
  return parseRepoSlug(`${decodeURIComponent(owner)}/${decodeURIComponent(name)}`);
}

export async function generateMetadata({ params }: SharePageProps): Promise<Metadata> {
  const slug = await resolveSlug(params);
  if (!slug) return { title: 'Not found · RepoScope' };
  const report = await loadReport(slug.owner, slug.name).catch(() => null);
  const analysis = report?.snapshot?.analysis;
  const fullName = `${slug.owner}/${slug.name}`;
  const title = analysis
    ? `${fullName}: ${analysis.overall}/100 health · RepoScope`
    : `${fullName} · RepoScope`;
  const description = analysis?.verdict ?? `Open-source health report for ${fullName}.`;
  const url = `/r/${slug.owner}/${slug.name}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: 'article', siteName: 'RepoScope' },
    twitter: { card: 'summary', title, description },
  };
}

export default async function SharePage({ params }: SharePageProps) {
  const slug = await resolveSlug(params);
  if (!slug) notFound();
  const report = await loadReport(slug.owner, slug.name);
  if (!report) notFound();

  const fullName = `${slug.owner}/${slug.name}`;
  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-8 sm:py-10">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface/80 p-5 shadow-[0_1px_2px_rgba(36,33,47,0.04)] sm:p-6">
        <div>
          <p className="text-xs font-medium text-ink-muted">Open-source health report</p>
          <h1 className="font-mono text-xl font-medium sm:text-2xl">{fullName}</h1>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- external SVG badge, no optimization needed */}
        <img src={badgeUrl(slug)} alt={`RepoScope health badge for ${fullName}`} height={20} />
      </header>
      <ReportBody report={report} />
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-peach-200 bg-peach-50 p-6 text-center">
        <p className="text-sm text-ink-soft">Want score trends and a nightly-updated watchlist?</p>
        <Link href={`/repo/${slug.owner}/${slug.name}`} className={BUTTON.primary}>
          Open the full report
        </Link>
      </div>
    </main>
  );
}
