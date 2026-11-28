import { REPO_URL } from '@/lib/api';

export function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-4 px-4 py-7 text-sm text-ink-muted sm:px-8">
        <span>RepoScope · MIT License</span>
        {/* Project links only render once NEXT_PUBLIC_REPO_URL points at the public repo. */}
        {REPO_URL && (
          <div className="flex gap-6">
            <a href={REPO_URL} className="text-brand-600 hover:text-brand-700">
              GitHub
            </a>
            <a
              href={`${REPO_URL}/blob/main/CONTRIBUTING.md`}
              className="text-brand-600 hover:text-brand-700"
            >
              Contributing
            </a>
            <a
              href={`${REPO_URL}/blob/main/ROADMAP.md`}
              className="text-brand-600 hover:text-brand-700"
            >
              Roadmap
            </a>
          </div>
        )}
      </div>
    </footer>
  );
}
