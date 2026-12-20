import { useEffect, useRef, useState } from 'react';
import type { TimerState } from '../types';
import { timerRemaining } from '../engine/game';
import { t } from '../i18n/az';
import { cx } from '../components/ui';
import { sound } from '../audio/sound';

/** Remaining milliseconds, recomputed every animation frame from the persisted timer state. */
export function useTimerRemaining(timer: TimerState): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!timer.running) {
      setNow(Date.now());
      return;
    }
    let raf = 0;
    let last = 0;
    const loop = (ts: number) => {
      if (ts - last > 90) {
        last = ts;
        setNow(Date.now());
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [timer.running, timer.startedAt, timer.elapsedBefore]);
  return timerRemaining(timer, now);
}

/**
 * Plays the last-five-seconds countdown and the "time up" sound.
 * Only one window should call this (the one that owns sound playback).
 */
export function useTimerSounds(timer: TimerState, remaining: number, enabled: boolean): void {
  const lastSecond = useRef<number | null>(null);
  const wasExpired = useRef(timer.expired);
  const sec = Math.ceil(remaining / 1000);
  useEffect(() => {
    if (!enabled || !timer.running) {
      lastSecond.current = null;
      return;
    }
    if (lastSecond.current !== null && sec !== lastSecond.current && sec <= 5 && sec > 0) sound.play('countdown', { intensity: (6 - sec) / 5 });
    lastSecond.current = sec;
  }, [sec, enabled, timer.running]);
  useEffect(() => {
    if (timer.expired && !wasExpired.current) sound.play('timeUp');
    wasExpired.current = timer.expired;
  }, [timer.expired]);
}

export function TimerRing({ timer, size = 132, className, showPaused = true }: { timer: TimerState; size?: number; className?: string; showPaused?: boolean }) {
  const remaining = useTimerRemaining(timer);
  if (!timer.enabled || timer.durationMs <= 0) return null;
  const frac = Math.max(0, Math.min(1, remaining / timer.durationMs));
  const secs = Math.ceil(remaining / 1000);
  const color = timer.expired || frac <= 0.2 ? 'var(--color-danger)' : frac <= 0.5 ? 'var(--color-gold)' : 'var(--color-cyan)';
  const r = 44;
  const c = 2 * Math.PI * r;
  const urgent = timer.running && secs <= 5;
  return (
    <div
      className={cx('relative grid shrink-0 place-items-center', urgent && 'animate-[pulse_1s_ease-in-out_infinite]', className)}
      style={{ width: size, height: size }}
      role="timer"
      aria-live="off"
      aria-label={t.a11y.timerLabel(secs)}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
        <circle cx="50" cy="50" r={r} fill="rgba(5,8,30,.55)" stroke="rgba(255,255,255,.1)" strokeWidth="8" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          style={{ transition: timer.running ? 'stroke-dashoffset 120ms linear, stroke 300ms' : 'stroke 300ms', filter: `drop-shadow(0 0 6px ${color})` }}
        />
      </svg>
      <span className="relative font-display font-extrabold tabular-nums" style={{ fontSize: size * 0.3, color: timer.expired ? 'var(--color-danger)' : 'white' }}>
        {timer.expired ? '0' : secs}
      </span>
      {showPaused && !timer.running && !timer.expired && <span className="absolute bottom-[18%] text-[10px] font-bold uppercase tracking-wider text-muted">{t.game.paused}</span>}
    </div>
  );
}
