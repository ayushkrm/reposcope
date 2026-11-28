'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { MeResponse } from '@reposcope/shared';
import { LOGIN_URL, REPO_URL, fetchMe, logout } from '@/lib/api';
import { GithubIcon, Logo } from './Logo';
import { UserMenu } from './UserMenu';

type AuthState =
  { status: 'loading' } | { status: 'anonymous' } | { status: 'signed-in'; user: MeResponse };

export function Navbar() {
  const [auth, setAuth] = useState<AuthState>({ status: 'loading' });
  const pathname = usePathname();

  useEffect(() => {
    // Guard against setting state after unmount (e.g. fast navigation in dev strict mode).
    let cancelled = false;
    fetchMe()
      .then((user) => {
        if (!cancelled) setAuth(user ? { status: 'signed-in', user } : { status: 'anonymous' });
      })
      .catch((err: unknown) => {
        console.error('Failed to load session', err);
        if (!cancelled) setAuth({ status: 'anonymous' });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout() {
    try {
      await logout();
    } finally {
      // Even if the request failed, stop showing the user as signed in on this page.
      setAuth({ status: 'anonymous' });
    }
  }

  const link = (href: string) =>
    `text-[15px] transition-colors ${
      pathname.startsWith(href) ? 'font-medium text-ink' : 'text-[#3b4248] hover:text-ink'
    }`;

  return (
    <header className="border-b border-transparent">
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 sm:px-8">
        <Logo />
        <div className="flex flex-wrap items-center gap-5 sm:gap-7">
          <Link href="/#how" className={link('/#how')}>
            How scoring works
          </Link>
          <Link href="/compare" className={link('/compare')}>
            Compare
          </Link>
          {auth.status === 'signed-in' && (
            <Link href="/watchlist" className={link('/watchlist')}>
              Watchlist
            </Link>
          )}
          {REPO_URL && (
            <a href={REPO_URL} className={link('__external')}>
              GitHub
            </a>
          )}

          {auth.status === 'loading' && (
            <div className="h-11 w-11 animate-pulse rounded-full bg-track" aria-hidden />
          )}
          {auth.status === 'anonymous' && (
            <a
              href={LOGIN_URL}
              className="inline-flex min-h-11 items-center gap-2 rounded-[10px] bg-ink px-[18px] text-[15px] font-semibold text-white transition hover:bg-[#2a3036]"
            >
              <GithubIcon />
              Sign in with GitHub
            </a>
          )}
          {auth.status === 'signed-in' && <UserMenu user={auth.user} onLogout={handleLogout} />}
        </div>
      </nav>
    </header>
  );
}
