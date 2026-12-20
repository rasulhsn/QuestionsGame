import { describe, expect, it } from 'vitest';
import { segmentAtPointer, targetRotation, TAU } from './math';

describe('wheel pointer synchronization', () => {
  it('lands exactly on the requested segment for many configurations', () => {
    for (let n = 1; n <= 40; n++) {
      for (let w = 0; w < n; w++) {
        for (const offset of [-1, -0.5, 0, 0.5, 1]) {
          for (const current of [0, 1.3, -2.2, 17.9]) {
            const to = targetRotation(current, w, n, 4, offset);
            expect(segmentAtPointer(to, n)).toBe(w);
            expect(to - current).toBeGreaterThanOrEqual(4 * TAU - 1e-9);
            expect(to - current).toBeLessThan(5 * TAU + 1e-9);
          }
        }
      }
    }
  });

  it('identifies the segment at the top for zero rotation', () => {
    expect(segmentAtPointer(0, 8)).toBe(0);
    // a small clockwise turn brings the last segment under the pointer
    expect(segmentAtPointer(0.01, 8)).toBe(7);
    expect(segmentAtPointer(TAU / 8 + 0.01, 8)).toBe(6);
  });
});
