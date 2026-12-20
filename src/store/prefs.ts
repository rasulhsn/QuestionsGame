import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ThemeId } from '../types';

export type MotionPref = 'system' | 'on' | 'off';
export type Celebrations = 'full' | 'reduced' | 'off';
export type Renderer = 'auto' | '3d' | '2d';

export interface Prefs {
  muted: boolean;
  sfxVolume: number;
  musicVolume: number;
  musicEnabled: boolean;
  reducedMotion: MotionPref;
  celebrations: Celebrations;
  performanceMode: boolean;
  renderer: Renderer;
  defaultTheme: ThemeId;
  defaultSpinSeconds: number;
  showKeypad: boolean;
  lastBackupAt: number | null;
  /** last teacher name typed in the wizard, prefilled next time */
  teacherName: string;
  backupReminderDismissedAt: number | null;
}

interface PrefsState extends Prefs {
  set: (patch: Partial<Prefs>) => void;
  toggleMute: () => void;
}

export const usePrefs = create<PrefsState>()(
  persist(
    (set) => ({
      muted: false,
      sfxVolume: 0.8,
      musicVolume: 0.35,
      musicEnabled: false,
      reducedMotion: 'system',
      celebrations: 'full',
      performanceMode: false,
      renderer: 'auto',
      defaultTheme: 'stars',
      defaultSpinSeconds: 4.5,
      showKeypad: true,
      lastBackupAt: null,
      teacherName: '',
      backupReminderDismissedAt: null,
      set: (patch) => set(patch),
      toggleMute: () => set((s) => ({ muted: !s.muted })),
    }),
    { name: 'bilik-carxi-prefs', version: 1 },
  ),
);

const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

export function prefersReducedMotion(pref: MotionPref = usePrefs.getState().reducedMotion): boolean {
  if (pref === 'on') return true;
  if (pref === 'off') return false;
  return !!mq?.matches;
}

export function useReducedMotion(): boolean {
  const pref = usePrefs((s) => s.reducedMotion);
  return prefersReducedMotion(pref);
}
