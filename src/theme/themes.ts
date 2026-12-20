import type { ThemeId } from '../types';

export interface ThemeDef {
  id: ThemeId;
  wheel: string[];
  rim: string;
  rimDark: string;
  bulb: string;
  bulbAlt: string;
  hub: string;
  pointer: string;
  ambient: string;
  key: string;
  fillA: string;
  fillB: string;
  particles: 'stars' | 'spotlights' | 'bubbles';
  accent: string;
  accent2: string;
  swatch: [string, string, string];
}

export const THEMES: Record<ThemeId, ThemeDef> = {
  stars: {
    id: 'stars',
    wheel: ['#6C4BFF', '#18BFE6', '#F2456E', '#F7BC2F', '#15C58F', '#3F72F2', '#C14BE8', '#F27B2E'],
    rim: '#F6C453',
    rimDark: '#9A6A12',
    bulb: '#FFE9A8',
    bulbAlt: '#7FEAFF',
    hub: '#1B2459',
    pointer: '#FFCA45',
    ambient: '#7C6CFF',
    key: '#FFFFFF',
    fillA: '#7955FF',
    fillB: '#25D9FF',
    particles: 'stars',
    accent: '#7955FF',
    accent2: '#25D9FF',
    swatch: ['#080D24', '#7955FF', '#25D9FF'],
  },
  arena: {
    id: 'arena',
    wheel: ['#D7263D', '#F5B700', '#1B8EE0', '#EDEFF7', '#7A2BD9', '#F46036', '#0FB59A', '#2A3A8F'],
    rim: '#E8E9F0',
    rimDark: '#6E7286',
    bulb: '#FFF3CF',
    bulbAlt: '#FF6B6B',
    hub: '#161A2E',
    pointer: '#FF5277',
    ambient: '#8A8FB0',
    key: '#FFF6E0',
    fillA: '#FF5277',
    fillB: '#FFCA45',
    particles: 'spotlights',
    accent: '#FF5277',
    accent2: '#FFCA45',
    swatch: ['#0B0E1C', '#FF5277', '#FFCA45'],
  },
  colors: {
    id: 'colors',
    wheel: ['#FF6B6B', '#FFD23F', '#3BCEAC', '#4D96FF', '#B57BFF', '#FF9F45', '#22C55E', '#FF77C8'],
    rim: '#FFFFFF',
    rimDark: '#B9C2E8',
    bulb: '#FFFFFF',
    bulbAlt: '#FFD23F',
    hub: '#2B2F77',
    pointer: '#FF6B6B',
    ambient: '#FFFFFF',
    key: '#FFFFFF',
    fillA: '#3BCEAC',
    fillB: '#FF77C8',
    particles: 'bubbles',
    accent: '#3BCEAC',
    accent2: '#FFD23F',
    swatch: ['#1F3A8A', '#3BCEAC', '#FFD23F'],
  },
};

export function getTheme(id: ThemeId | undefined): ThemeDef {
  return THEMES[id ?? 'stars'] ?? THEMES.stars;
}

export function applyThemeToDocument(id: ThemeId): void {
  document.documentElement.dataset.theme = id;
}
