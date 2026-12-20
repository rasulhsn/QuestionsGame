import type { SpinAnimation, WheelSegment } from '../types';
import { rotationAt, effectiveDuration } from './spinCurve';
import { TAU } from './math';

export interface WheelFrame {
  rotation: number;
  pointer: number;
  speed: number;
  spinning: boolean;
  time: number;
}

/**
 * Shared animation state for the 3D and 2D wheel renderers. It is purely
 * visual: the winning segment is decided by the game engine before a spin starts.
 */
export class WheelController {
  segments: WheelSegment[] = [];
  colors: string[] = [];
  version = 0;
  rest = 0;
  spin: SpinAnimation | null = null;
  reduced = false;
  highlight: number | null = null;
  highlightSince = 0;
  idleSpeed = 0;
  onTick: ((intensity: number) => void) | null = null;
  onSpinEnd: (() => void) | null = null;

  private idleOffset = 0;
  private pointerAngle = 0;
  private pointerVel = 0;
  private lastBorder: number | null = null;
  private lastRotation = 0;
  private lastTime = 0;
  private endFired = false;
  private sway = 0;

  setSegments(segments: WheelSegment[], colors: string[]): void {
    const key = (s: WheelSegment[]) => s.map((x) => `${x.id}|${x.label}|${x.sub ?? ''}|${x.kind}|${x.color ?? ''}`).join('§');
    if (key(segments) === key(this.segments) && colors.join() === this.colors.join()) return;
    this.segments = segments;
    this.colors = colors;
    this.version++;
  }

  setRest(rotation: number): void {
    if (this.spin) return;
    this.rest = rotation;
  }

  setSpin(spin: SpinAnimation | null): void {
    if (spin && this.spin && spin.startedAt === this.spin.startedAt && spin.toRotation === this.spin.toRotation) return;
    this.spin = spin;
    this.endFired = false;
    this.lastBorder = null;
    if (spin) this.idleOffset = 0;
  }

  setHighlight(index: number | null): void {
    if (index === this.highlight) return;
    this.highlight = index;
    this.highlightSince = performance.now();
  }

  /** Advances the animation. Call once per rendered frame. */
  frame(nowEpoch: number, perfNow: number): WheelFrame {
    const dt = this.lastTime ? Math.min(0.05, (perfNow - this.lastTime) / 1000) : 0.016;
    this.lastTime = perfNow;
    let rotation: number;
    let spinning = false;
    if (this.spin) {
      rotation = rotationAt(this.spin, nowEpoch, this.reduced);
      const end = this.spin.startedAt + effectiveDuration(this.spin, this.reduced);
      spinning = nowEpoch < end;
      if (!spinning && !this.endFired) {
        this.endFired = true;
        this.onSpinEnd?.();
      }
    } else {
      this.idleOffset += this.idleSpeed * dt;
      rotation = this.rest + this.idleOffset;
    }
    const speed = dt > 0 ? (rotation - this.lastRotation) / dt : 0;
    this.lastRotation = rotation;

    // pegs at segment borders hit the pointer flapper
    const n = Math.max(1, this.segments.length);
    const border = Math.floor(rotation / (TAU / n));
    if (this.lastBorder !== null && border !== this.lastBorder && (this.spin || this.idleSpeed > 0)) {
      const intensity = Math.min(1, Math.abs(speed) / 14);
      this.pointerVel -= 9 + 16 * (1 - intensity);
      if (this.spin && spinning) this.onTick?.(1 - intensity * 0.6);
    }
    this.lastBorder = border;
    // damped spring back to rest
    const k = 260;
    const c = 15;
    this.pointerVel += (-k * this.pointerAngle - c * this.pointerVel) * dt;
    this.pointerAngle += this.pointerVel * dt;
    this.pointerAngle = Math.max(-0.55, Math.min(0.12, this.pointerAngle));
    this.sway += dt;
    return { rotation, pointer: this.pointerAngle, speed, spinning, time: this.sway };
  }
}
