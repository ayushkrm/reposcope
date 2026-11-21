import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { parseRepoSlug, type RepoSlug } from '@reposcope/shared';
import { ReportBody } from '@/components/report/ReportBody';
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
    <main className="mx-auto max-w-5xl space-y-6 px-6 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{fullName}</h1>
          <p className="text-sm text-slate-400">Open-source health report</p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- external SVG badge, no optimization needed */}
        <img src={badgeUrl(slug)} alt={`RepoScope health badge for ${fullName}`} height={20} />
      </header>
      <ReportBody report={report} />
      <p className="text-center text-sm text-slate-400">
        Want trends and a watchlist?{' '}
        <Link href={`/repo/${slug.owner}/${slug.name}`} className="text-sky-400 underline">
          Open the full report
        </Link>
      </p>
    </main>
  );
}
