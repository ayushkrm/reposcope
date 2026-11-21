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
        className="flex items-center rounded-full ring-slate-500 focus:outline-none focus-visible:ring-2"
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
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-700 text-sm font-medium">
            {user.username.charAt(0).toUpperCase()}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-48 overflow-hidden rounded-md border border-slate-800 bg-slate-900 shadow-lg"
        >
          <p className="truncate border-b border-slate-800 px-4 py-2 text-sm text-slate-400">
            Signed in as <span className="font-medium text-slate-100">{user.username}</span>
          </p>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              void onLogout();
            }}
            className="block w-full px-4 py-2 text-left text-sm hover:bg-slate-800"
          >
            Log out
          </button>
        </div>
      )}
    </div>
  );
}
