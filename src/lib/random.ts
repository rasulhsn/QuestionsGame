// Cryptographically secure, unbiased random helpers (Web Crypto API).

export type RandomSource = (maxExclusive: number) => number;

/** Unbiased integer in [0, max) using rejection sampling over a 32-bit space. */
export function secureRandomInt(max: number): number {
  if (!Number.isFinite(max) || max <= 0) throw new RangeError('max must be positive');
  if (max === 1) return 0;
  const range = 0x100000000;
  const limit = range - (range % max);
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % max;
  }
}

/** Uniform float in [0, 1). */
export function secureRandomFloat(): number {
  const buf = new Uint32Array(2);
  crypto.getRandomValues(buf);
  // 53 bits of randomness
  return (buf[0] * 2 ** 21 + (buf[1] >>> 11)) / 2 ** 53;
}

export function pickRandom<T>(items: readonly T[], rng: RandomSource = secureRandomInt): T {
  if (items.length === 0) throw new RangeError('cannot pick from empty list');
  return items[rng(items.length)];
}

/** Fisher–Yates shuffle returning a new array. */
export function shuffle<T>(items: readonly T[], rng: RandomSource = secureRandomInt): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Pick k distinct items uniformly. */
export function sample<T>(items: readonly T[], k: number, rng: RandomSource = secureRandomInt): T[] {
  return shuffle(items, rng).slice(0, Math.max(0, Math.min(k, items.length)));
}

/** Percent chance (0–100). */
export function chance(percent: number, rng: RandomSource = secureRandomInt): boolean {
  if (percent <= 0) return false;
  if (percent >= 100) return true;
  return rng(10000) < Math.round(percent * 100);
}
