import { describe, expect, it } from 'vitest';
import { numericMatches, parseNumeric, isValidNumericKey } from './numeric';

describe('parseNumeric', () => {
  it.each([
    ['120', 120],
    ['-7', -7],
    ['3,5', 3.5],
    ['3.5', 3.5],
    ['−2,25', -2.25],
    ['3/4', 0.75],
    ['-3/4', -0.75],
    ['1 1/2', 1.5],
    ['180°', 180],
    ['25%', 25],
    ['120 sm', 120],
    ['x = 27', 27],
    ['1 000 000', 1000000],
    [',5', 0.5],
  ])('parses %s', (raw, value) => {
    expect(parseNumeric(raw)).toBeCloseTo(value as number, 9);
  });

  it.each(['', 'abc', '3/0', '1..2', '2+2'])('rejects %s', (raw) => {
    expect(parseNumeric(raw)).toBeNull();
  });
});

describe('numericMatches', () => {
  it('compares exactly by default', () => {
    expect(numericMatches('120', '120')).toBe(true);
    expect(numericMatches('121', '120')).toBe(false);
    expect(numericMatches('0,75', '3/4')).toBe(true);
  });
  it('honours tolerance', () => {
    expect(numericMatches('3,14', '3.1416', 0.01)).toBe(true);
    expect(numericMatches('3,1', '3.1416', 0.01)).toBe(false);
  });
  it('supports several accepted answers', () => {
    expect(numericMatches('0,5', '1/2; 0.5')).toBe(true);
    expect(isValidNumericKey('1/2; 0.5')).toBe(true);
    expect(isValidNumericKey('abc')).toBe(false);
  });
});
