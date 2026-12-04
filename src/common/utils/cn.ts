import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// [why] Our text colour tokens (text-base, text-muted, text-subtle, text-inverse,
// text-link) look like font sizes to tailwind-merge, which then dropped real
// sizes such as text-[11px] when both met in one cn() call (headers grew to
// 16px). Declaring them as colours keeps both.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'text-color': [{ text: ['base', 'muted', 'subtle', 'inverse', 'link', 'primary', 'danger', 'success', 'warning', 'info'] }],
    },
  },
});

// Utility to merge Tailwind classes without conflicts — used by all components
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));
