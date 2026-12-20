// Paints the wheel face (segments + labels) onto a 2D canvas. Used as a texture
// by the 3D wheel and drawn directly by the 2D fallback wheel.
import type { WheelSegment } from '../types';
import { readableOn, shade } from '../lib/colors';

const FONT = '"Manrope Variable", "Segoe UI", system-ui, sans-serif';

function fitFont(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxSize: number, minSize: number, weight = 800): number {
  let size = maxSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= Math.max(1, size * 0.06);
  }
  ctx.font = `${weight} ${minSize}px ${FONT}`;
  return minSize;
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + '…').width > maxWidth) s = s.slice(0, -1);
  return s.trimEnd() + '…';
}

export function segmentColor(seg: WheelSegment, i: number, n: number, palette: string[]): string {
  if (seg.color && seg.kind === 'participant') return seg.color;
  let c = palette[i % palette.length];
  // avoid identical neighbours where the last segment meets the first
  if (n > 1 && i === n - 1 && n % palette.length === 1) c = palette[(i + 2) % palette.length];
  return c;
}

export function paintWheelFace(canvas: HTMLCanvasElement, segments: WheelSegment[], palette: string[], hubColor: string): void {
  const S = canvas.width;
  const ctx = canvas.getContext('2d')!;
  const c = S / 2;
  const R = S / 2 - 1;
  const n = Math.max(1, segments.length);
  const th = (Math.PI * 2) / n;
  ctx.clearRect(0, 0, S, S);
  ctx.save();
  ctx.translate(c, c);

  const usedColors = segments.map((s, i) => segmentColor(s, i, n, palette));
  // participant wheels may repeat colours; fall back to the palette for adjacent duplicates
  for (let i = 0; i < n; i++) {
    const prev = usedColors[(i - 1 + n) % n];
    if (n > 1 && usedColors[i] === prev) usedColors[i] = palette[(i + 3) % palette.length];
  }

  for (let i = 0; i < n; i++) {
    const a0 = -Math.PI / 2 + i * th;
    const a1 = a0 + th;
    const col = usedColors[i];
    const g = ctx.createRadialGradient(0, 0, R * 0.15, 0, 0, R);
    g.addColorStop(0, shade(col, -0.28));
    g.addColorStop(0.55, col);
    g.addColorStop(0.92, shade(col, 0.12));
    g.addColorStop(1, shade(col, -0.18));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    if (n === 1) ctx.arc(0, 0, R, 0, Math.PI * 2);
    else ctx.arc(0, 0, R, a0, a1);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    // subtle sheen along one edge for a lacquered look
    ctx.save();
    ctx.clip();
    const sheen = ctx.createLinearGradient(Math.cos(a0) * R, Math.sin(a0) * R, Math.cos(a1) * R, Math.sin(a1) * R);
    sheen.addColorStop(0, 'rgba(255,255,255,0.14)');
    sheen.addColorStop(0.4, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(-R, -R, S, S);
    ctx.restore();
  }

  // separators
  if (n > 1) {
    ctx.lineWidth = Math.max(2, S * 0.004);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + i * th;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * R * 0.2, Math.sin(a) * R * 0.2);
      ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
      ctx.stroke();
    }
  }

  // labels
  const maxLen = Math.max(...segments.map((s) => s.label.length), 1);
  const tangential = maxLen <= 4;
  for (let i = 0; i < n; i++) {
    const seg = segments[i];
    const mid = -Math.PI / 2 + (i + 0.5) * th;
    const fg = readableOn(usedColors[i]);
    const shadow = fg === '#FFFFFF' ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.35)';
    ctx.save();
    ctx.rotate(mid);
    ctx.fillStyle = fg;
    ctx.shadowColor = shadow;
    ctx.shadowBlur = S * 0.006;
    ctx.shadowOffsetY = S * 0.002;
    ctx.textBaseline = 'middle';
    if (seg.kind === 'mystery') {
      ctx.translate(R * 0.7, 0);
      ctx.rotate(Math.PI / 2);
      const size = Math.min(R * 0.2, 2 * R * 0.7 * Math.sin(Math.min(th, Math.PI) / 2) * 0.7);
      ctx.font = `900 ${size}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('?', 0, 0);
    } else if (tangential) {
      const r = R * 0.72;
      const chord = n === 1 ? R : 2 * r * Math.sin(Math.min(th, Math.PI) / 2);
      ctx.translate(r, 0);
      ctx.rotate(Math.PI / 2);
      ctx.textAlign = 'center';
      const size = fitFont(ctx, seg.label, chord * 0.78, Math.min(R * 0.2, chord * 0.62), S * 0.022, 900);
      ctx.fillText(seg.label, 0, seg.sub ? -size * 0.12 : 0);
      if (seg.sub) {
        const sub = fitFont(ctx, seg.sub, chord * 0.8, size * 0.36, S * 0.012, 800);
        ctx.globalAlpha = 0.85;
        ctx.fillText(seg.sub.toLocaleUpperCase('az'), 0, size * 0.48 + sub * 0.2);
      }
    } else {
      // radial text, reading from the centre outward
      const inner = R * 0.26;
      const outer = R * 0.9;
      const midR = (inner + outer) / 2;
      const height = n === 1 ? R * 0.3 : 2 * midR * Math.sin(Math.min(th, Math.PI) / 2) * 0.62;
      ctx.textAlign = 'right';
      const size = fitFont(ctx, seg.label, outer - inner, Math.min(R * 0.11, height), S * 0.016, 800);
      const text = ellipsize(ctx, seg.label, outer - inner);
      ctx.fillText(text, outer, seg.sub ? -size * 0.25 : 0);
      if (seg.sub) {
        ctx.font = `700 ${size * 0.5}px ${FONT}`;
        ctx.globalAlpha = 0.85;
        ctx.fillText(seg.sub, outer, size * 0.5);
      }
    }
    ctx.restore();
  }

  // inner hub base and depth shading toward the rim
  const vignette = ctx.createRadialGradient(0, 0, R * 0.8, 0, 0, R);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vignette;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = hubColor;
  ctx.fill();
  ctx.restore();
}
