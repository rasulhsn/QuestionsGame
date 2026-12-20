import { useEffect, useState } from 'react';
import { usePrefs } from '../store/prefs';
import { notify, useUI } from '../store/ui';
import { toggleFullscreen } from './fullscreen';
import { t } from '../i18n/az';

export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type;
    return !['checkbox', 'radio', 'range', 'button', 'submit'].includes(type);
  }
  return el.isContentEditable;
}

export async function fullscreenToggle(): Promise<void> {
  try {
    await toggleFullscreen();
  } catch {
    notify(t.errors.fullscreen, 'warning');
  }
}

/** F = fullscreen, M = mute: available on every screen. */
export function useGlobalShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
      if (useUI.getState().dialogDepth > 0) return;
      const k = e.key.toLowerCase();
      if (k === 'f') {
        e.preventDefault();
        void fullscreenToggle();
      } else if (k === 'm') {
        e.preventDefault();
        usePrefs.getState().toggleMute();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

export function useFullscreenState(): boolean {
  const [fs, setFs] = useState<boolean>(() => typeof document !== 'undefined' && !!document.fullscreenElement);
  useEffect(() => {
    const on = () => setFs(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  return fs;
}
