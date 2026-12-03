// Backboard's page furniture, after the Evoke admin: one definition of a page
// header, a panel, an avatar and a section, so every screen reads the same.

import type { ReactNode } from 'react';
import { cn } from '~/common/utils/cn';

/** Title, a line under it, and the page's actions on the right. */
export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-base">{title}</h1>
        {description ? <p className="mt-1 text-sm text-subtle">{description}</p> : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** The white, rounded card content sits in. */
export function Panel({ children, className }: { children: ReactNode; className?: string | undefined }) {
  return <div className={cn('overflow-hidden rounded-2xl border border-border bg-bg-surface', className)}>{children}</div>;
}

/** A panel's header strip: a title, a hint, and actions. */
export function PanelHeader({ title, hint, actions }: { title: ReactNode; hint?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-base">{title}</h2>
        {hint ? <p className="mt-0.5 text-xs text-subtle">{hint}</p> : null}
      </div>
      {actions}
    </div>
  );
}

/** The page body: a sensible reading width and the canvas padding. */
export function Page({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return <div className={cn('mx-auto w-full px-6 py-8', wide ? 'max-w-[1400px]' : 'max-w-5xl')}>{children}</div>;
}

const AVATAR_TONES = [
  'bg-[#edf0fd] text-[#2747d8]',
  'bg-[#e7f7ed] text-[#128a3c]',
  'bg-[#fdecf1] text-[#c43665]',
  'bg-[#fef4e6] text-[#b36b00]',
  'bg-[#efeafd] text-[#5b3cc4]',
  'bg-[#e6f6fb] text-[#0e7490]',
]; // [theme-exception] avatar tints: one per person, fixed so a face keeps its colour

/** A round initial (or photo), coloured the same for the same person every time. */
export function Avatar({ name, src, size = 32, className }: { name: string; src?: string | null; size?: number; className?: string }) {
  const key = Array.from(name).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const initials = name
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold', AVATAR_TONES[key % AVATAR_TONES.length], className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
      aria-hidden="true"
    >
      {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : initials || '?'}
    </span>
  );
}

/** A small rounded label. */
export function Chip({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'blue' | 'green' | 'amber' | 'red' | 'violet'; className?: string }) {
  const tones = {
    neutral: 'bg-bg-overlay text-muted',
    blue: 'bg-primary/10 text-primary',
    green: 'bg-success/10 text-success',
    amber: 'bg-warning/10 text-warning',
    red: 'bg-danger/10 text-danger',
    violet: 'bg-[#efeafd] text-[#5b3cc4]', // [theme-exception] violet tag
  };
  return <span className={cn('inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold', tones[tone], className)}>{children}</span>;
}
