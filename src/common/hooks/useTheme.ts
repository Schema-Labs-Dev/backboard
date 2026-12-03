import { useState, useEffect } from 'react';

// Backboard has two themes: Evoke light (the default) and Evoke dark.
export type Theme = 'light' | 'dark';

/**
 * Stored under its own key: Chimedeck saved "dark" under `theme` for everyone
 * as its default, and Backboard opens in light unless someone chooses dark.
 */
export const THEME_KEY = 'backboard-theme';

export function readTheme(): Theme {
  return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
}

export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

export function useTheme(): { theme: Theme; setTheme: (t: Theme) => void; cycle: () => void } {
  const [theme, setTheme] = useState<Theme>(readTheme);

  useEffect(() => {
    applyTheme(theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const cycle = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  return { theme, setTheme, cycle };
}
