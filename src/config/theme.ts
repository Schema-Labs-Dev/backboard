// Central design token reference for React components.
// CSS custom properties live in src/index.css.
// Tailwind aliases live in tailwind.config.ts.
// Button class strings are defined here so components stay free of ad-hoc styling.

export const buttonVariants = {
  // ── Solid variants ──────────────────────────────────────
  // evoke.black's call to action: a blue gradient with a soft inner highlight.
  primary:
    'bg-gradient-to-b from-[#378EFF] to-[#0062E1] text-white shadow-[0_1px_2px_rgba(0,0,0,0.18),inset_0_2px_2px_rgba(255,255,255,0.15)] hover:opacity-90 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed', // [theme-exception] brand gradient
  secondary:
    'bg-bg-surface text-base border border-border hover:bg-bg-overlay focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed',
  ghost:
    'bg-transparent text-muted hover:bg-bg-overlay hover:text-base focus-visible:ring-2 focus-visible:ring-border focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed',
  danger:
    'bg-danger text-white hover:opacity-90 focus-visible:ring-2 focus-visible:ring-danger focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed', // [theme-exception] text-white on danger-colored button
  success:
    'bg-success text-white hover:opacity-90 focus-visible:ring-2 focus-visible:ring-success focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed', // [theme-exception] text-white on success-colored button
  // Looks and behaves like an inline anchor but stays a <button> for semantic/a11y correctness.
  link: 'bg-transparent text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed',

  // ── Sizes ────────────────────────────────────────────────
  lg: 'h-11 px-5 text-sm font-semibold rounded-xl',
  md: 'h-9 px-3.5 text-sm font-medium rounded-[12px]',
  sm: 'h-8 px-3 text-xs font-medium rounded-lg',
  icon: 'p-2 rounded-lg',
} as const;

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success' | 'link';
export type ButtonSize = 'lg' | 'md' | 'sm' | 'icon';
