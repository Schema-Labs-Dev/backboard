import type { Config } from 'tailwindcss';
import typography from '@tailwindcss/typography';

// Theme colours are CSS variables; colour-mix lets Tailwind's opacity
// modifiers (bg-danger/10, border-primary/30, bg-bg-overlay/60) work on them.
// Plain var() colours silently drop the modifier and render nothing.
const a = (v: string) => `color-mix(in srgb, var(${v}) calc(<alpha-value> * 100%), transparent)`;

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    // Override (not extend) fontSize to remove the built-in 'base' key.
    // Reason: textColor.base ('var(--text-base)') collides with fontSize.base (1rem),
    // causing Tailwind to generate a merged hover rule that changes font-size AND color
    // when hover:text-base is used — leading to layout shift on hover.
    // 'text-base' in this project is ALWAYS used as a color utility, never a size.
    fontSize: {
      xs: ['0.75rem', { lineHeight: '1rem' }],
      sm: ['0.875rem', { lineHeight: '1.25rem' }],
      // 'base' deliberately omitted — conflicts with textColor.base token
      lg: ['1.125rem', { lineHeight: '1.75rem' }],
      xl: ['1.25rem', { lineHeight: '1.75rem' }],
      '2xl': ['1.5rem', { lineHeight: '2rem' }],
      '3xl': ['1.875rem', { lineHeight: '2.25rem' }],
      '4xl': ['2.25rem', { lineHeight: '2.5rem' }],
      '5xl': ['3rem', { lineHeight: '1' }],
      '6xl': ['3.75rem', { lineHeight: '1' }],
      '7xl': ['4.5rem', { lineHeight: '1' }],
      '8xl': ['6rem', { lineHeight: '1' }],
      '9xl': ['8rem', { lineHeight: '1' }],
    },
    extend: {
      colors: {
        /* Brand */
        primary: a('--color-primary'),
        'primary-hover': a('--color-primary-hover'),
        secondary: a('--color-secondary'),
        accent: a('--color-accent'),

        /* Surfaces */
        'bg-base': a('--bg-base'),
        'bg-surface': a('--bg-surface'),
        'bg-overlay': a('--bg-overlay'),
        'bg-sunken': a('--bg-sunken'),

        /* Borders */
        border: a('--border'),
        'border-strong': a('--border-strong'),

        /* Semantic */
        danger: a('--color-danger'),
        success: a('--color-success'),
        warning: a('--color-warning'),
        info: a('--color-info'),
      },
      textColor: {
        base: 'var(--text-base)',
        muted: 'var(--text-muted)',
        subtle: 'var(--text-subtle)',
        inverse: 'var(--text-inverse)',
        link: 'var(--text-link)',
        // Aliases used by design-system components (text-text-primary / text-text-secondary)
        // These mirror 'base' and 'muted' so both naming styles are valid.
        'text-primary': 'var(--text-base)',
        'text-secondary': 'var(--text-muted)',
      },
    },
  },
  plugins: [typography],
};


export default config;
