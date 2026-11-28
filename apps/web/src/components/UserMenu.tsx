'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import type { MeResponse } from '@reposcope/shared';

interface UserMenuProps {
  user: MeResponse;
  onLogout: () => Promise<void>;
}

export function UserMenu({ user, onLogout }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close on outside click or Escape, which is what people expect from a dropdown.
  useEffect(() => {
    if (!open) return;
    function handlePointer(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${user.username}`}
        className="flex items-center rounded-full ring-2 ring-brand-100 transition hover:ring-brand-200"
      >
        {user.avatarUrl ? (
          <Image
            src={user.avatarUrl}
            alt=""
            width={32}
            height={32}
            className="h-8 w-8 rounded-full"
          />
        ) : (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700">
            {user.username.charAt(0).toUpperCase()}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-52 overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_12px_32px_rgba(36,33,47,0.12)]"
        >
          <p className="truncate border-b border-line px-4 py-3 text-sm text-ink-muted">
            Signed in as <span className="font-semibold text-ink">{user.username}</span>
          </p>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              void onLogout();
            }}
            className="block w-full px-4 py-2.5 text-left text-sm text-ink hover:bg-rose-50 hover:text-rose-700"
          >
            Log out
          </button>
        </div>
      )}
    </div>
  );
}
