import { MoonIcon, SunIcon } from '@heroicons/react/24/outline';
import { useTheme } from '~/common/hooks/useTheme';

/** Light or dark: one quiet button in the top bar. */
export function ThemeToggle() {
  const { theme, cycle } = useTheme();
  const dark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={cycle}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={dark ? 'Light mode' : 'Dark mode'}
      className="flex h-9 w-9 items-center justify-center rounded-lg text-subtle transition-colors hover:bg-bg-overlay hover:text-base"
    >
      {dark ? <SunIcon className="h-[18px] w-[18px]" /> : <MoonIcon className="h-[18px] w-[18px]" />}
    </button>
  );
}
