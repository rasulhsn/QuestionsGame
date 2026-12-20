// Wheel geometry. Rotation is measured in radians, clockwise positive (as seen
// by the viewer). Segment i spans local clockwise angles [i·θ, (i+1)·θ) starting
// at the top, where θ = 2π / n. The pointer is fixed at the top of the wheel.

export const TAU = Math.PI * 2;

export function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}

export function segmentAngle(n: number): number {
  return TAU / n;
}

/** Local wheel angle currently under the pointer. */
export function pointerLocalAngle(rotation: number): number {
  return mod(-rotation, TAU);
}

/** Index of the segment under the pointer for a given rotation. */
export function segmentAtPointer(rotation: number, n: number): number {
  if (n <= 0) return -1;
  const idx = Math.floor(pointerLocalAngle(rotation) / segmentAngle(n));
  return Math.min(n - 1, Math.max(0, idx));
}

/**
 * Final rotation so that `winner` lands under the pointer after at least
 * `minTurns` full clockwise revolutions. `offset` ∈ [-1, 1] places the pointer
 * inside the segment (0 = centre); it is scaled so the result stays well away
 * from the segment borders.
 */
export function targetRotation(current: number, winner: number, n: number, minTurns: number, offset = 0): number {
  const theta = segmentAngle(n);
  const safe = Math.max(-1, Math.min(1, offset)) * 0.36; // stay within the inner 72 % of the segment
  const local = (winner + 0.5 + safe) * theta;
  const base = -local; // rotation ≡ -local (mod 2π)
  const min = current + minTurns * TAU;
  const k = Math.ceil((min - base) / TAU);
  return base + k * TAU;
}

/** Number of segment borders crossed when rotating from 0 to `rotation`. */
export function bordersPassed(rotation: number, n: number): number {
  return Math.floor(rotation / segmentAngle(n));
}
