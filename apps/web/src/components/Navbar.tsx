'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { MeResponse } from '@reposcope/shared';
import { LOGIN_URL, fetchMe, logout } from '@/lib/api';
import { UserMenu } from './UserMenu';

type AuthState =
  { status: 'loading' } | { status: 'anonymous' } | { status: 'signed-in'; user: MeResponse };

export function Navbar() {
  const [auth, setAuth] = useState<AuthState>({ status: 'loading' });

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

  return (
    <header className="border-b border-slate-800">
      <nav className="mx-auto flex h-14 max-w-5xl items-center justify-between px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="font-semibold tracking-tight">
            RepoScope
          </Link>
          <Link href="/compare" className="text-sm text-slate-400 hover:text-slate-100">
            Compare
          </Link>
          {auth.status === 'signed-in' && (
            <Link href="/watchlist" className="text-sm text-slate-400 hover:text-slate-100">
              Watchlist
            </Link>
          )}
        </div>

        {auth.status === 'loading' && (
          <div className="h-8 w-8 animate-pulse rounded-full bg-slate-800" aria-hidden />
        )}
        {auth.status === 'anonymous' && (
          <a
            href={LOGIN_URL}
            className="rounded-md bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-900 hover:bg-white"
          >
            Log in with GitHub
          </a>
        )}
        {auth.status === 'signed-in' && <UserMenu user={auth.user} onLogout={handleLogout} />}
      </nav>
    </header>
  );
}
