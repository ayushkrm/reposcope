import type { ReactNode } from 'react';

/** Pastel tones. Each pairs a soft surface with a readable -700 ink. */
export type Tone = 'brand' | 'mint' | 'peach' | 'powder' | 'butter' | 'rose';

export const TONE_CLASSES: Record<Tone, { soft: string; chip: string; ink: string; ring: string }> =
  {
    brand: {
      soft: 'bg-brand-50',
      chip: 'bg-brand-100',
      ink: 'text-brand-700',
      ring: 'border-brand-200',
    },
    mint: {
      soft: 'bg-mint-50',
      chip: 'bg-mint-100',
      ink: 'text-mint-700',
      ring: 'border-mint-200',
    },
    peach: {
      soft: 'bg-peach-50',
      chip: 'bg-peach-100',
      ink: 'text-peach-700',
      ring: 'border-peach-200',
    },
    powder: {
      soft: 'bg-powder-50',
      chip: 'bg-powder-100',
      ink: 'text-powder-700',
      ring: 'border-powder-200',
    },
    butter: {
      soft: 'bg-butter-50',
      chip: 'bg-butter-100',
      ink: 'text-butter-700',
      ring: 'border-butter-200',
    },
    rose: {
      soft: 'bg-rose-50',
      chip: 'bg-rose-100',
      ink: 'text-rose-700',
      ring: 'border-rose-200',
    },
  };

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-sm text-ink-soft">
      <span
        className="h-4 w-4 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600"
        aria-hidden
      />
      {label}
    </span>
  );
}

export function LoadingBlock({ label }: { label?: string }) {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <Spinner label={label} />
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  action,
}: {
  title?: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
      <h2 className="font-semibold text-rose-700">{title}</h2>
      <p className="mt-1 text-sm text-ink-soft">{message}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-brand-200 bg-surface/70 p-8 text-center">
      <h2 className="font-semibold text-ink">{title}</h2>
      <p className="mt-1 text-sm text-ink-soft">{message}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Card({
  title,
  subtitle,
  tone,
  children,
  className = '',
}: {
  title?: string;
  subtitle?: string;
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  const toneClass = tone
    ? `${TONE_CLASSES[tone].soft} ${TONE_CLASSES[tone].ring}`
    : 'border-line bg-surface';
  return (
    <section
      className={`rounded-2xl border p-5 shadow-[0_1px_2px_rgba(36,33,47,0.04)] sm:p-6 ${toneClass} ${className}`}
    >
      {title && (
        <header className="mb-4">
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-ink-muted">{subtitle}</p>}
        </header>
      )}
      {children}
    </section>
  );
}

/** Shared button styles so every page uses the same two kinds. */
export const BUTTON = {
  primary:
    'inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60',
  primaryLarge:
    'inline-flex min-h-14 items-center justify-center gap-2 rounded-xl bg-brand-600 px-[26px] text-base font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60',
  secondary:
    'inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3.5 py-2 text-sm font-medium text-ink transition hover:border-brand-200 hover:bg-brand-50',
} as const;
