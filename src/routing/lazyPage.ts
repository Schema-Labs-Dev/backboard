// Pages load lazily so the first screen is quick, then every page's code is
// fetched in the background so later clicks don't wait on a download.

import { lazy, type ComponentType } from 'react';

type Loader = () => Promise<{ default: ComponentType<any> }>; // eslint-disable-line @typescript-eslint/no-explicit-any

const loaders: Loader[] = [];

export function lazyPage<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) { // eslint-disable-line @typescript-eslint/no-explicit-any
  loaders.push(load as Loader);
  return lazy(load);
}

let started = false;

/** Fetch every page's code once the app is idle. Safe to call more than once. */
export function preloadPages() {
  if (started) return;
  started = true;
  const run = () => {
    for (const load of loaders) void load().catch(() => {});
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 3000 });
  else setTimeout(run, 1500);
}
