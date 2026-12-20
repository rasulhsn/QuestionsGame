import { memo, type ReactElement } from 'react';
import { t } from '../i18n/az';
import { shade } from '../lib/colors';

export const AVATAR_COUNT = 32;

const SKIN = ['#FFE0C4', '#F9D2AE', '#F1C08F', '#E0A877', '#C68A5C', '#9C6A43'];
const HAIR = ['#2B1D14', '#5A3825', '#8A5A33', '#1F2937', '#C9862E', '#3B2A6B', '#7A2E2E', '#111827'];
const SHIRT = ['#25D9FF', '#FFCA45', '#20D99A', '#FF5277', '#7955FF', '#FF8A3D', '#4C8DFF', '#E15BFF'];

interface Props {
  index: number;
  color: string;
  size?: number;
  name?: string;
  ring?: boolean;
  dim?: boolean;
}

function hairPath(style: number): ReactElement | null {
  switch (style) {
    case 0:
      return <path d="M23.5 37c-.8-12 6.2-19.5 16.5-19.5S57.3 25 56.5 37c-3.2-6.4-9.2-9.4-16.5-9.4S26.7 30.6 23.5 37z" />;
    case 1:
      return <path d="M23 39c-1.6-13.6 6-21.6 17.6-21.6 10.6 0 17.6 7 16.2 19.4-4.6-8-12.2-9.8-20.4-6.2-4.6 2-9 4.4-13.4 8.4z" />;
    case 2:
      return (
        <path d="M21.5 42c-2.5-16 4.8-25 18.5-25s21 9 18.5 25v15c-2.4 2-4.6 1.4-6-1.2V36c-3.2-4.8-7.6-7-12.5-7s-9.3 2.2-12.5 7v19.8c-1.4 2.6-3.6 3.2-6 1.2z" />
      );
    case 3:
      return (
        <g>
          <circle cx="40" cy="15.5" r="6.5" />
          <path d="M23.5 37c-.8-12 6.2-19.5 16.5-19.5S57.3 25 56.5 37c-3.2-6.4-9.2-9.4-16.5-9.4S26.7 30.6 23.5 37z" />
        </g>
      );
    case 4:
      return (
        <g>
          {[
            [26, 30],
            [29, 23.5],
            [35, 19.5],
            [42, 18.5],
            [48.5, 21],
            [53, 26.5],
            [55, 32],
            [24.5, 36],
          ].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="5.6" />
          ))}
        </g>
      );
    case 5:
      return (
        <g>
          <path d="M55 30c6 3 7.5 12 4 19-1.5-5-3.4-8.6-6.4-11z" />
          <path d="M23.5 38c-1.2-13 6-21 16.8-21 10.4 0 17.4 7.4 16.2 19.6-6.4-5.6-14.6-8-23.4-5.4-3.6 1.6-6.8 3.8-9.6 6.8z" />
        </g>
      );
    case 6:
      return <path d="M23.5 36l2.5-10 3.5 4 3-9 4 6 3.5-9 3.5 9 4-6 3 9 3.5-4 2.5 10c-4-4-9.6-6-16.5-6s-12.5 2-16.5 6z" />;
    default:
      return null;
  }
}

function Accessory({ kind, hair }: { kind: number; hair: number }) {
  switch (kind) {
    case 1:
      return (
        <g fill="none" stroke="#0B1030" strokeWidth="1.6">
          <circle cx="34" cy="38.5" r="4.6" fill="rgba(255,255,255,0.25)" />
          <circle cx="46" cy="38.5" r="4.6" fill="rgba(255,255,255,0.25)" />
          <path d="M38.6 38.5h2.8" />
        </g>
      );
    case 2:
      return (
        <g>
          <path d="M22 38c0-11 8-19 18-19s18 8 18 19" fill="none" stroke="#0B1030" strokeWidth="2.6" />
          <rect x="18.5" y="35" width="6" height="10" rx="3" fill="#FF5277" />
          <rect x="55.5" y="35" width="6" height="10" rx="3" fill="#FF5277" />
        </g>
      );
    case 3:
      return hair === 6 ? null : (
        <g transform="translate(52 24) rotate(18)">
          <path d="M0 0l-6-4v8zM0 0l6-4v8z" fill="#FF77C8" />
          <circle r="1.8" fill="#FFD23F" />
        </g>
      );
    case 4:
      return <path d="M28 25.5l1.3 2.6 2.9.4-2.1 2 .5 2.9-2.6-1.4-2.6 1.4.5-2.9-2.1-2 2.9-.4z" fill="#FFCA45" stroke="#B9800F" strokeWidth=".6" />;
    case 5:
      return (
        <g>
          <path d="M23 31c1-9 8-14 17-14s16 5 17 14z" fill="#25D9FF" />
          <path d="M40 31h22c0 2.4-2 3.4-4.4 3.4H40z" fill="#14A6C7" />
          <circle cx="40" cy="17.4" r="1.8" fill="#FFCA45" />
        </g>
      );
    default:
      return null;
  }
}

export const Avatar = memo(function Avatar({ index, color, size = 48, name, ring, dim }: Props) {
  const i = ((index % AVATAR_COUNT) + AVATAR_COUNT) % AVATAR_COUNT;
  const hair = i % 8;
  const skin = SKIN[(Math.floor(i / 3) + i) % SKIN.length];
  const hairColor = HAIR[(i * 3) % HAIR.length];
  const shirt = SHIRT[(i * 5 + 2) % SHIRT.length];
  const acc = [0, 1, 0, 3, 2, 0, 4, 1, 5, 0, 3, 1, 0, 2, 4, 0][i % 16];
  const eyes = i % 3;
  const gid = `av-${i}-${color.replace('#', '')}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      role="img"
      aria-label={name ? t.a11y.avatarOf(name) : undefined}
      aria-hidden={name ? undefined : true}
      className="shrink-0"
      style={{ opacity: dim ? 0.45 : 1, filter: dim ? 'grayscale(0.8)' : undefined }}
    >
      <defs>
        <radialGradient id={gid} cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor={shade(color, 0.35)} />
          <stop offset="1" stopColor={shade(color, -0.25)} />
        </radialGradient>
        <clipPath id={`${gid}-c`}>
          <circle cx="40" cy="40" r="38" />
        </clipPath>
      </defs>
      <circle cx="40" cy="40" r="39" fill={`url(#${gid})`} />
      <g clipPath={`url(#${gid}-c)`}>
        {hair === 2 && <g fill={hairColor}>{hairPath(2)}</g>}
        <path d="M14 82c2-14 13-22 26-22s24 8 26 22z" fill={shirt} />
        <path d="M33 60c2 4 12 4 14 0" fill="none" stroke={shade(shirt, -0.3)} strokeWidth="2" />
        <rect x="35.5" y="50" width="9" height="10" rx="3" fill={shade(skin, -0.08)} />
        <circle cx="40" cy="38" r="16.5" fill={skin} />
        <circle cx="23.8" cy="39.5" r="2.6" fill={shade(skin, -0.06)} />
        <circle cx="56.2" cy="39.5" r="2.6" fill={shade(skin, -0.06)} />
        {hair !== 2 && hair !== 7 && <g fill={hairColor}>{hairPath(hair)}</g>}
        {hair === 2 && (
          <path d="M24 36c3-6 9-9.6 16-9.6s13 3.6 16 9.6c-1-11-7-17.6-16-17.6S25 25 24 36z" fill={hairColor} />
        )}
        {eyes === 0 && (
          <g fill="#1A1033">
            <ellipse cx="34" cy="38.5" rx="2" ry="2.4" />
            <ellipse cx="46" cy="38.5" rx="2" ry="2.4" />
            <circle cx="34.7" cy="37.7" r=".7" fill="#fff" />
            <circle cx="46.7" cy="37.7" r=".7" fill="#fff" />
          </g>
        )}
        {eyes === 1 && (
          <g fill="none" stroke="#1A1033" strokeWidth="1.9" strokeLinecap="round">
            <path d="M31.5 39c1.5-2 3.5-2 5 0M43.5 39c1.5-2 3.5-2 5 0" />
          </g>
        )}
        {eyes === 2 && (
          <g fill="#1A1033">
            <circle cx="34" cy="38.5" r="2.2" />
            <circle cx="46" cy="38.5" r="2.2" />
            <path d="M31 34.5l5-1M44 33.5l5 1" stroke={hairColor} strokeWidth="1.6" strokeLinecap="round" />
          </g>
        )}
        <circle cx="30.5" cy="44" r="2.4" fill="#FF8FA3" opacity=".45" />
        <circle cx="49.5" cy="44" r="2.4" fill="#FF8FA3" opacity=".45" />
        <path d={i % 2 ? 'M35.5 45.5c2.6 3 6.4 3 9 0' : 'M35 45c2.2 4 7.8 4 10 0z'} fill={i % 2 ? 'none' : '#7A1F3D'} stroke="#7A1F3D" strokeWidth="1.6" strokeLinecap="round" />
        <Accessory kind={acc} hair={hair} />
      </g>
      {ring && <circle cx="40" cy="40" r="38" fill="none" stroke="#FFCA45" strokeWidth="3" />}
    </svg>
  );
});
