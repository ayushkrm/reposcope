'use client';

import { useState } from 'react';
import type { RepoSlug } from '@reposcope/shared';
import { badgeMarkdown } from '@/lib/api';

export function CopyBadgeButton({ slug }: { slug: RepoSlug }) {
  const [copied, setCopied] = useState(false);
  const markdown = badgeMarkdown(slug);

  async function copy() {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked (permissions, http); fall back to a prompt the user can copy from.
      window.prompt('Copy the badge markdown:', markdown);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void copy()}
      className="rounded-md border border-slate-700 px-3 py-1.5 text-sm hover:bg-slate-800"
    >
      {copied ? 'Copied!' : 'Copy badge markdown'}
    </button>
  );
}
