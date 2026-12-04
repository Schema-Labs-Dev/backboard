import { cn } from '~/common/utils/cn';

/**
 * The Backboard wordmark: the Evoke glyph and line, then "backboard" in
 * Google Sans Flex. Ink on light, white on dark. Height sets the size.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex h-[22px] shrink-0', className)}>
      <img src="/brand/backboard-logo-ink.svg" alt="Backboard" className="h-full w-auto dark:hidden" />
      <img src="/brand/backboard-logo-white.svg" alt="Backboard" className="hidden h-full w-auto dark:block" />
    </span>
  );
}

/** The app icon: the Evoke glyph on Evoke blue. */
export function LogoMark({ className }: { className?: string }) {
  return <img src="/brand/backboard-mark.svg" alt="Backboard" className={cn('h-7 w-7 shrink-0 rounded-lg', className)} />;
}
