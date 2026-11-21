import { notFound } from 'next/navigation';
import { parseRepoSlug } from '@reposcope/shared';
import { ReportClient } from '@/components/report/ReportClient';

interface RepoPageProps {
  params: Promise<{ owner: string; name: string }>;
}

export async function generateMetadata({ params }: RepoPageProps) {
  const { owner, name } = await params;
  return { title: `${owner}/${name} · RepoScope` };
}

export default async function RepoPage({ params }: RepoPageProps) {
  const { owner, name } = await params;
  const slug = parseRepoSlug(`${decodeURIComponent(owner)}/${decodeURIComponent(name)}`);
  if (!slug) notFound();
  return <ReportClient slug={slug} />;
}
