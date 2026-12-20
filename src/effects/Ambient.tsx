import { useEffect, useRef } from 'react';
import type { ThemeId } from '../types';
import { getTheme } from '../theme/themes';
import { usePrefs, useReducedMotion } from '../store/prefs';

/** Subtle atmospheric particles behind the interface. */
export function Ambient({ theme, density = 1 }: { theme: ThemeId; density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const perf = usePrefs((s) => s.performanceMode);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const def = getTheme(theme);
    let w = 0;
    let h = 0;
    // tiny particles look identical at 1x; a full-screen canvas at 2x is costly behind blurred panels
    const dpr = 1;
    const resize = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const n = Math.round((perf ? 40 : def.particles === 'stars' ? 140 : 70) * density);
    const parts = Array.from({ length: n }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: def.particles === 'bubbles' ? 4 + Math.random() * 18 : 0.4 + Math.random() * 1.6,
      s: 0.002 + Math.random() * 0.01,
      p: Math.random() * Math.PI * 2,
      c: [def.accent, def.accent2, '#FFFFFF', def.wheel[2], def.wheel[3]][Math.floor(Math.random() * 5)],
    }));
    let raf = 0;
    let t0 = performance.now();
    let last = 0;
    const FRAME = 1000 / (perf ? 15 : 30); // slow drift does not need 60 fps
    const draw = (now: number) => {
      if (now - last < FRAME) {
        if (!reduced) raf = requestAnimationFrame(draw);
        return;
      }
      last = now;
      const t = (now - t0) / 1000;
      ctx.clearRect(0, 0, w, h);
      if (def.particles === 'spotlights') {
        for (let i = 0; i < 3; i++) {
          const x = w * (0.2 + i * 0.3) + Math.sin(t * 0.25 + i * 2) * w * 0.08;
          const g = ctx.createLinearGradient(x, 0, x, h);
          g.addColorStop(0, i === 1 ? 'rgba(255,202,69,0.16)' : 'rgba(255,82,119,0.12)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(x - 20, 0);
          ctx.lineTo(x + 20, 0);
          ctx.lineTo(x + w * 0.16, h);
          ctx.lineTo(x - w * 0.16, h);
          ctx.closePath();
          ctx.fill();
        }
      }
      for (const p of parts) {
        const tw = 0.5 + 0.5 * Math.sin(t * (1 + p.s * 80) + p.p);
        let y = p.y;
        if (def.particles === 'bubbles') y = (p.y - t * p.s * 2) % 1;
        if (y < 0) y += 1;
        const x = p.x + (def.particles === 'stars' ? Math.sin(t * 0.05 + p.p) * 0.004 : Math.sin(t * 0.4 + p.p) * 0.01);
        ctx.globalAlpha = def.particles === 'bubbles' ? 0.08 + 0.07 * tw : 0.25 + 0.75 * tw;
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.arc(x * w, y * h, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (!reduced) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    const onVis = () => {
      if (document.hidden) cancelAnimationFrame(raf);
      else if (!reduced) {
        t0 = performance.now() - 1000;
        raf = requestAnimationFrame(draw);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [theme, reduced, perf, density]);

  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 h-full w-full" />;
}
