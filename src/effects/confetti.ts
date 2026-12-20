// Lightweight canvas confetti and sparkle bursts.
import { prefersReducedMotion, usePrefs } from '../store/prefs';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  w: number;
  h: number;
  color: string;
  life: number;
  maxLife: number;
  shape: 'rect' | 'circle' | 'star';
  wobble: number;
  gravity: number;
  drag: number;
}

let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let particles: Particle[] = [];
let raf = 0;
let last = 0;

function ensure(): boolean {
  if (canvas) return true;
  canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '90' });
  document.body.appendChild(canvas);
  ctx = canvas.getContext('2d');
  resize();
  window.addEventListener('resize', resize);
  return !!ctx;
}

function resize() {
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function drawStar(c: CanvasRenderingContext2D, r: number) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  c.closePath();
  c.fill();
}

function frame(ts: number) {
  if (!ctx || !canvas) return;
  const dt = Math.min(0.05, (ts - (last || ts)) / 1000);
  last = ts;
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  particles = particles.filter((p) => p.life < p.maxLife && p.y < window.innerHeight + 40);
  for (const p of particles) {
    p.life += dt;
    p.vy += p.gravity * dt;
    p.vx *= 1 - p.drag * dt;
    p.vy *= 1 - p.drag * dt * 0.6;
    p.x += (p.vx + Math.sin(p.life * 6 + p.wobble) * 30) * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    const fade = Math.max(0, 1 - Math.max(0, p.life - p.maxLife * 0.7) / (p.maxLife * 0.3));
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    if (p.shape === 'rect') {
      ctx.scale(1, Math.cos(p.life * 8 + p.wobble));
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    } else if (p.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      drawStar(ctx, p.w);
    }
    ctx.restore();
  }
  if (particles.length) raf = requestAnimationFrame(frame);
  else {
    raf = 0;
    last = 0;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  }
}

export interface BurstOptions {
  x?: number; // 0..1 of viewport width
  y?: number; // 0..1 of viewport height
  count?: number;
  spread?: number; // degrees
  angle?: number; // degrees, 90 = up
  speed?: number;
  colors?: string[];
  kind?: 'confetti' | 'sparkle' | 'gold';
  /** Bypass the celebration setting (used for essential feedback only). */
  force?: boolean;
}

const DEFAULT_COLORS = ['#7955FF', '#25D9FF', '#FFCA45', '#20D99A', '#FF5277', '#FFFFFF', '#E15BFF'];
const GOLD = ['#FFF3C4', '#FFE08A', '#FFCA45', '#F0A91C', '#FFFFFF'];

export function burst(o: BurstOptions = {}): void {
  const pref = usePrefs.getState().celebrations;
  if (prefersReducedMotion() || (pref === 'off' && !o.force)) return;
  if (!ensure() || !ctx) return;
  const scale = pref === 'reduced' ? 0.3 : usePrefs.getState().performanceMode ? 0.5 : 1;
  const count = Math.round((o.count ?? 120) * scale);
  const x = (o.x ?? 0.5) * window.innerWidth;
  const y = (o.y ?? 0.5) * window.innerHeight;
  const colors = o.colors ?? (o.kind === 'gold' ? GOLD : DEFAULT_COLORS);
  const spread = ((o.spread ?? 70) * Math.PI) / 180;
  const angle = ((o.angle ?? 90) * Math.PI) / 180;
  const speed = o.speed ?? 900;
  for (let i = 0; i < count; i++) {
    const a = angle + (Math.random() - 0.5) * spread;
    const v = speed * (0.45 + Math.random() * 0.65);
    const sparkle = o.kind === 'sparkle';
    particles.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: -Math.sin(a) * v,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 12,
      w: sparkle ? 4 + Math.random() * 5 : 7 + Math.random() * 7,
      h: 4 + Math.random() * 6,
      color: colors[Math.floor(Math.random() * colors.length)],
      life: 0,
      maxLife: sparkle ? 0.9 + Math.random() * 0.6 : 2.4 + Math.random() * 1.6,
      shape: sparkle ? 'star' : Math.random() < 0.7 ? 'rect' : Math.random() < 0.5 ? 'circle' : 'star',
      wobble: Math.random() * 10,
      gravity: sparkle ? 300 : 900,
      drag: sparkle ? 2.6 : 1.4,
    });
  }
  if (particles.length > 900) particles.splice(0, particles.length - 900);
  if (!raf) raf = requestAnimationFrame(frame);
}

export function celebrate(big = false): void {
  burst({ x: 0.2, y: 0.9, angle: 65, spread: 50, count: big ? 160 : 70, speed: 1100 });
  burst({ x: 0.8, y: 0.9, angle: 115, spread: 50, count: big ? 160 : 70, speed: 1100 });
  if (big) setTimeout(() => burst({ x: 0.5, y: 0.35, angle: 90, spread: 360, count: 140, speed: 650, kind: 'gold' }), 450);
}
