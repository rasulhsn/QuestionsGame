export const PARTICIPANT_COLORS = [
  '#7955FF', '#25D9FF', '#FFCA45', '#20D99A', '#FF5277', '#FF8A3D',
  '#4C8DFF', '#E15BFF', '#00C2A8', '#FFB020', '#8BD450', '#FF6FB5',
];

export const TEAM_COLORS = ['#25D9FF', '#FF5277', '#FFCA45', '#20D99A', '#7955FF', '#FF8A3D', '#4C8DFF', '#E15BFF'];

export function colorFor(i: number): string {
  return PARTICIPANT_COLORS[((i % PARTICIPANT_COLORS.length) + PARTICIPANT_COLORS.length) % PARTICIPANT_COLORS.length];
}

/** Relative luminance-based readable text color. */
export function readableOn(hex: string): string {
  const c = hex.replace('#', '');
  if (c.length < 6) return '#ffffff';
  const r = parseInt(c.slice(0, 2), 16) / 255;
  const g = parseInt(c.slice(2, 4), 16) / 255;
  const b = parseInt(c.slice(4, 6), 16) / 255;
  const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return L > 0.45 ? '#0B1030' : '#FFFFFF';
}

export function shade(hex: string, amount: number): string {
  const c = hex.replace('#', '');
  const num = parseInt(c.slice(0, 6), 16);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(((num >> 16) & 255) * (1 + amount));
  const g = clamp(((num >> 8) & 255) * (1 + amount));
  const b = clamp((num & 255) * (1 + amount));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
