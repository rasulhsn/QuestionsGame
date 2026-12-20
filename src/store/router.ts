import { useSyncExternalStore } from 'react';

export interface Route {
  path: string;
  segments: string[];
  query: URLSearchParams;
}

function parse(): Route {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = raw.split('?');
  const clean = '/' + path.split('/').filter(Boolean).join('/');
  return { path: clean, segments: clean.split('/').filter(Boolean), query: new URLSearchParams(qs) };
}

let current = parse();
const listeners = new Set<() => void>();
window.addEventListener('hashchange', () => {
  current = parse();
  listeners.forEach((l) => l());
});

export function navigate(to: string, replace = false): void {
  const hash = '#' + (to.startsWith('/') ? to : '/' + to);
  if (replace) {
    history.replaceState(null, '', hash);
    current = parse();
    listeners.forEach((l) => l());
  } else {
    window.location.hash = hash;
  }
}

export function useRoute(): Route {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
}

export const routes = {
  home: '/',
  newGame: '/new',
  draft: (id: string) => `/new?draft=${id}`,
  bank: '/bank',
  participants: '/participants',
  sessions: '/sessions',
  history: '/history',
  stats: (id: string) => `/history/${id}`,
  settings: '/settings',
  game: (id: string) => `/game/${id}`,
  results: (id: string) => `/results/${id}`,
  present: (id: string) => `/present/${id}`,
};
