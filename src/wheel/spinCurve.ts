// Spin easing: a small anticipation wind-up, rapid acceleration, then a long,
// natural deceleration that builds suspense. The curve is normalized so the
// final rotation is reached exactly.
import type { SpinAnimation } from '../types';

const SAMPLES = 600;
const ACCEL = 0.09; // share of the main phase spent accelerating
const DECAY = 2.35; // higher = longer suspenseful tail
let table: Float64Array | null = null;

function buildTable(): Float64Array {
  const v = new Float64Array(SAMPLES + 1);
  for (let i = 0; i <= SAMPLES; i++) {
    const u = i / SAMPLES;
    v[i] = u < ACCEL ? Math.pow(u / ACCEL, 1.6) : Math.pow((1 - u) / (1 - ACCEL), DECAY);
  }
  const cum = new Float64Array(SAMPLES + 1);
  for (let i = 1; i <= SAMPLES; i++) cum[i] = cum[i - 1] + (v[i - 1] + v[i]) / 2;
  const total = cum[SAMPLES];
  for (let i = 0; i <= SAMPLES; i++) cum[i] /= total;
  return cum;
}

export function mainCurve(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  table ??= buildTable();
  const x = u * SAMPLES;
  const i = Math.floor(x);
  const f = x - i;
  return table[i] * (1 - f) + table[Math.min(SAMPLES, i + 1)] * f;
}

const easeOutCubic = (u: number) => 1 - Math.pow(1 - u, 3);

export const REDUCED_SPIN_MS = 1400;

export function effectiveDuration(spin: SpinAnimation, reduced: boolean): number {
  return reduced ? Math.min(REDUCED_SPIN_MS, spin.durationMs) : spin.durationMs;
}

/** Rotation at time `now` for a spin. Reaches `toRotation` exactly at the end. */
export function rotationAt(spin: SpinAnimation, now: number, reduced: boolean): number {
  const dur = effectiveDuration(spin, reduced);
  const elapsed = now - spin.startedAt;
  const span = spin.toRotation - spin.fromRotation;
  if (elapsed >= dur) return spin.toRotation;
  if (elapsed <= 0) return spin.fromRotation;
  if (reduced) return spin.fromRotation + span * easeOutCubic(elapsed / dur);
  const antic = Math.min(380, dur * 0.08);
  const windup = 0.11;
  if (elapsed < antic) {
    const u = elapsed / antic;
    return spin.fromRotation - windup * Math.sin((u * Math.PI) / 2);
  }
  const u = (elapsed - antic) / (dur - antic);
  return spin.fromRotation - windup + (span + windup) * mainCurve(u);
}
