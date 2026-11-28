'use client';

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import type { Tone } from './States';

export interface TabItem {
  id: string;
  label: string;
  icon: string;
  tone: Tone;
  content: ReactNode;
}

interface TabsProps {
  items: TabItem[];
  label: string;
  /**
   * Hash links whose id starts with this prefix live inside the given tab. Following one
   * (e.g. a citation chip linking to #metric-x) switches to that tab and scrolls to the target.
   */
  anchorTab?: { prefix: string; tabId: string };
}

/**
 * Accessible tabs (WAI-ARIA tabs pattern): arrow keys / Home / End move between tabs, and the
 * selected tab is mirrored in the URL hash so it survives reloads and can be linked to.
 */
export function Tabs({ items, label, anchorTab }: TabsProps) {
  const baseId = useId();
  const [active, setActive] = useState(items[0]?.id ?? '');
  const [scrollTarget, setScrollTarget] = useState<string | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Primitive deps: `items` is a new array every render, which would re-run the hash effect.
  const idsKey = items.map((item) => item.id).join('|');
  const anchorPrefix = anchorTab?.prefix;
  const anchorTabId = anchorTab?.tabId;

  const applyHash = useCallback(() => {
    const hash = decodeURIComponent(window.location.hash.slice(1));
    if (!hash) return;
    if (idsKey.split('|').includes(hash)) {
      setActive(hash);
    } else if (anchorPrefix && anchorTabId && hash.startsWith(anchorPrefix)) {
      setActive(anchorTabId);
      setScrollTarget(hash);
    }
  }, [idsKey, anchorPrefix, anchorTabId]);

  useEffect(() => {
    applyHash();
    window.addEventListener('hashchange', applyHash);
    return () => window.removeEventListener('hashchange', applyHash);
  }, [applyHash]);

  // Scroll after the target tab has rendered its content.
  useEffect(() => {
    if (!scrollTarget) return;
    document.getElementById(scrollTarget)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setScrollTarget(null);
  }, [scrollTarget, active]);

  function select(id: string, focus = false) {
    setActive(id);
    // replaceState doesn't fire hashchange, and doesn't add a history entry per tab click.
    window.history.replaceState(null, '', `#${id}`);
    if (focus) tabRefs.current[id]?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = items.findIndex((item) => item.id === active);
    const last = items.length - 1;
    const next =
      event.key === 'ArrowRight'
        ? index === last
          ? 0
          : index + 1
        : event.key === 'ArrowLeft'
          ? index === 0
            ? last
            : index - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    const item = items[next];
    if (item) select(item.id, true);
  }

  const current = items.find((item) => item.id === active) ?? items[0];

  return (
    <div>
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="flex gap-1.5 overflow-x-auto rounded-2xl border border-line bg-surface/80 p-1.5 shadow-[0_1px_2px_rgba(36,33,47,0.04)] backdrop-blur"
      >
        {items.map((item) => {
          const selected = item.id === current?.id;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[item.id] = el;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${item.id}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${item.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(item.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
                selected
                  ? 'bg-brand-100 text-brand-700'
                  : 'text-ink-soft hover:bg-canvas hover:text-ink'
              }`}
            >
              <span aria-hidden>{item.icon}</span>
              {item.label}
            </button>
          );
        })}
      </div>

      {current && (
        <div
          role="tabpanel"
          id={`${baseId}-panel-${current.id}`}
          aria-labelledby={`${baseId}-tab-${current.id}`}
          tabIndex={0}
          className="mt-6 focus-visible:outline-none"
        >
          {current.content}
        </div>
      )}
    </div>
  );
}
