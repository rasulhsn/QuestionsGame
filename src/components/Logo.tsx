import { t } from '../i18n/az';

const SEG = ['#7955FF', '#25D9FF', '#FF5277', '#FFCA45', '#20D99A', '#4C8DFF', '#E15BFF', '#FF8A3D'];

function wedge(i: number, n: number, r: number, cx: number, cy: number): string {
  const a0 = (i / n) * Math.PI * 2 - Math.PI / 2;
  const a1 = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2;
  const p = (a: number) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  return `M${cx} ${cy} L${p(a0)} A${r} ${r} 0 0 1 ${p(a1)} Z`;
}

export function LogoMark({ size = 44, spin = false }: { size?: number; spin?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={t.a11y.logo} className="shrink-0">
      <defs>
        <linearGradient id="lg-rim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFF1B8" />
          <stop offset="0.5" stopColor="#FFCA45" />
          <stop offset="1" stopColor="#B9800F" />
        </linearGradient>
        <radialGradient id="lg-hub" cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#2A3780" />
          <stop offset="1" stopColor="#0B1030" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="34" r="29" fill="url(#lg-rim)" />
      <g style={spin ? { transformOrigin: '32px 34px', animation: 'spin 12s linear infinite' } : undefined}>
        {SEG.map((c, i) => (
          <path key={i} d={wedge(i, SEG.length, 25.5, 32, 34)} fill={c} />
        ))}
        {SEG.map((_, i) => {
          const a = (i / SEG.length) * Math.PI * 2 - Math.PI / 2;
          return <circle key={i} cx={32 + 27.3 * Math.cos(a)} cy={34 + 27.3 * Math.sin(a)} r="1.3" fill="#FFF8E1" />;
        })}
      </g>
      <circle cx="32" cy="34" r="11.5" fill="url(#lg-hub)" stroke="#FFCA45" strokeWidth="1.6" />
      {/* open book */}
      <path d="M24.5 31.2c2.6-.9 5.1-.6 7.5.9v8.2c-2.4-1.4-4.9-1.7-7.5-.9z" fill="#F8FAFF" />
      <path d="M39.5 31.2c-2.6-.9-5.1-.6-7.5.9v8.2c2.4-1.4 4.9-1.7 7.5-.9z" fill="#CFE9FF" />
      <path d="M32 27.2l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z" fill="#FFCA45" />
      {/* pointer */}
      <path d="M32 9.5l-4.6-6.2h9.2z" fill="#FF5277" stroke="#FFF1B8" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ size = 40, showText = true }: { size?: number; showText?: boolean }) {
  return (
    <span className="inline-flex items-center gap-3">
      <LogoMark size={size} />
      {showText && <span className="font-display text-xl font-extrabold tracking-tight text-white">{t.app.name}</span>}
    </span>
  );
}
