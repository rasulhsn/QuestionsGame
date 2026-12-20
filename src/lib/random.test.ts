import { describe, expect, it } from 'vitest';
import { secureRandomInt, shuffle, sample } from './random';

describe('secure random', () => {
  it('stays within range and is roughly uniform', () => {
    const counts = new Array(6).fill(0);
    const N = 60000;
    for (let i = 0; i < N; i++) counts[secureRandomInt(6)]++;
    counts.forEach((c) => expect(Math.abs(c - N / 6)).toBeLessThan(N / 6 * 0.06));
  });
  it('shuffles without losing items', () => {
    const a = Array.from({ length: 50 }, (_, i) => i);
    expect(shuffle(a).sort((x, y) => x - y)).toEqual(a);
    expect(new Set(sample(a, 10)).size).toBe(10);
  });
});
