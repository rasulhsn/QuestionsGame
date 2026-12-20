import { useEffect, useRef } from 'react';
import type { WheelRendererProps } from './Wheel3D';
import { paintWheelFace } from './paint';
import { shade } from '../lib/colors';
import { TAU } from './math';

/** High-quality Canvas 2D fallback for devices without WebGL. */
export default function Wheel2D({ controller, theme, performance }: WheelRendererProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const face = document.createElement('canvas');
    face.width = face.height = performance ? 900 : 1400;
    let version = -1;
    let raf = 0;
    let w = 0;
    let h = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, performance ? 1.25 : 2);
    const resize = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.max(1, w * dpr);
      canvas.height = Math.max(1, h * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const draw = () => {
      const f = controller.frame(Date.now(), window.performance.now());
      if (version !== controller.version) {
        version = controller.version;
        paintWheelFace(face, controller.segments, controller.colors, theme.hub);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const R = Math.min(w * 0.41, h * 0.385);
      const cx = w / 2;
      const cy = h / 2;
      const n = Math.max(1, controller.segments.length);

      // shadow
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = R * 0.18;
      ctx.shadowOffsetY = R * 0.06;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.09, 0, TAU);
      ctx.fillStyle = theme.hub;
      ctx.fill();
      ctx.restore();

      // rotating face
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(f.rotation);
      ctx.drawImage(face, -R, -R, R * 2, R * 2);
      if (controller.highlight !== null && !f.spinning) {
        const th = TAU / n;
        const a0 = -Math.PI / 2 + controller.highlight * th;
        const t = (window.performance.now() - controller.highlightSince) / 1000;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, R, a0, a0 + th);
        ctx.closePath();
        ctx.fillStyle = `rgba(255,244,200,${0.18 + 0.14 * (0.5 + 0.5 * Math.sin(t * 6))})`;
        ctx.fill();
      }
      if (n > 1 && n <= 48) {
        for (let i = 0; i < n; i++) {
          const a = -Math.PI / 2 + (i / n) * TAU;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * R * 0.965, Math.sin(a) * R * 0.965, Math.max(2, R * 0.018), 0, TAU);
          ctx.fillStyle = theme.rim;
          ctx.fill();
        }
      }
      ctx.restore();

      // gold rim
      const rim = ctx.createLinearGradient(cx, cy - R * 1.1, cx, cy + R * 1.1);
      rim.addColorStop(0, shade(theme.rim, 0.35));
      rim.addColorStop(0.5, theme.rim);
      rim.addColorStop(1, theme.rimDark);
      ctx.lineWidth = R * 0.1;
      ctx.strokeStyle = rim;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.05, 0, TAU);
      ctx.stroke();

      // bulbs
      const t = window.performance.now() / 1000;
      const bulbs = 28;
      for (let i = 0; i < bulbs; i++) {
        const a = (i / bulbs) * TAU - Math.PI / 2;
        let on: number;
        if (controller.highlight !== null && !f.spinning) on = Math.sin(t * 10) > 0 ? 1 : 0.35;
        else if (f.spinning) on = (Math.floor(t * 20) + i) % 3 === 0 ? 1 : 0.3;
        else on = 0.45 + 0.55 * Math.max(0, Math.sin(t * 2.2 - i * 0.45));
        const x = cx + Math.cos(a) * R * 1.05;
        const y = cy + Math.sin(a) * R * 1.05;
        const col = controller.highlight !== null && !f.spinning ? '#FFD76A' : i % 2 ? theme.bulb : theme.bulbAlt;
        if (!performance) {
          const g = ctx.createRadialGradient(x, y, 0, x, y, R * 0.07);
          g.addColorStop(0, col);
          g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.globalAlpha = on * 0.7;
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(x, y, R * 0.07, 0, TAU);
          ctx.fill();
        }
        ctx.globalAlpha = 0.35 + 0.65 * on;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(x, y, R * 0.022, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // hub
      const hub = ctx.createRadialGradient(cx - R * 0.06, cy - R * 0.06, R * 0.02, cx, cy, R * 0.23);
      hub.addColorStop(0, shade(theme.hub, 0.5));
      hub.addColorStop(1, theme.hub);
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.23, 0, TAU);
      ctx.fillStyle = hub;
      ctx.fill();
      ctx.lineWidth = R * 0.025;
      ctx.strokeStyle = theme.rim;
      ctx.stroke();

      // pointer
      ctx.save();
      ctx.translate(cx, cy - R * 1.13);
      ctx.rotate(-f.pointer);
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = R * 0.04;
      ctx.shadowOffsetY = R * 0.015;
      ctx.beginPath();
      ctx.moveTo(0, R * 0.2);
      ctx.bezierCurveTo(R * 0.04, R * 0.12, R * 0.1, R * 0.02, R * 0.1, -R * 0.04);
      ctx.arc(0, -R * 0.04, R * 0.1, 0, Math.PI, true);
      ctx.bezierCurveTo(-R * 0.1, R * 0.02, -R * 0.04, R * 0.12, 0, R * 0.2);
      const pg = ctx.createLinearGradient(-R * 0.1, 0, R * 0.1, 0);
      pg.addColorStop(0, shade(theme.pointer, 0.25));
      pg.addColorStop(1, shade(theme.pointer, -0.25));
      ctx.fillStyle = pg;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.beginPath();
      ctx.arc(0, -R * 0.04, R * 0.04, 0, TAU);
      ctx.fillStyle = theme.rim;
      ctx.fill();
      ctx.restore();

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [controller, theme, performance]);

  return <canvas ref={ref} aria-hidden className="absolute inset-0 h-full w-full" />;
}
