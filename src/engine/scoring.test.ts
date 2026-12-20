import { describe, expect, it } from 'vitest';
import { computeScore } from './scoring';
import { defaultRules } from './rules';

const base = () => ({
  rules: defaultRules('classic'),
  basePoints: 10,
  streakBefore: 0,
  golden: false,
  doubled: false,
  isDoubleRound: false,
  answeredMs: null,
  timeLimitMs: null,
  currentScore: 0,
});

describe('scoring', () => {
  it('awards default points for a correct answer', () => {
    const r = computeScore({ ...base(), result: 'correct' });
    expect(r.awarded).toBe(10);
    expect(r.newStreak).toBe(1);
  });
  it('adds the 3-streak bonus with a clear breakdown', () => {
    const r = computeScore({ ...base(), result: 'correct', streakBefore: 2 });
    expect(r.awarded).toBe(15);
    expect(r.breakdown.map((l) => l.points)).toEqual([10, 5]);
  });
  it('adds the 5-streak bonus', () => {
    expect(computeScore({ ...base(), result: 'correct', streakBefore: 4 }).awarded).toBe(20);
  });
  it('gives zero for incorrect by default and resets streak', () => {
    const r = computeScore({ ...base(), result: 'incorrect', streakBefore: 4 });
    expect(r.awarded).toBe(0);
    expect(r.newStreak).toBe(0);
  });
  it('applies negative scoring but never below zero when minZero is on', () => {
    const rules = { ...defaultRules('classic'), negativeEnabled: true, pointsIncorrect: -5 };
    expect(computeScore({ ...base(), rules, result: 'incorrect', currentScore: 20 }).awarded).toBe(-5);
    expect(computeScore({ ...base(), rules, result: 'incorrect', currentScore: 3 }).awarded).toBe(-3);
    const noMin = { ...rules, minZero: false };
    expect(computeScore({ ...base(), rules: noMin, result: 'incorrect', currentScore: 3 }).awarded).toBe(-5);
  });
  it('uses teacher-selected partial points', () => {
    const r = computeScore({ ...base(), result: 'partial', partialPoints: 4 });
    expect(r.awarded).toBe(4);
    expect(r.newStreak).toBe(0);
  });
  it('stacks golden, double and double-round multipliers', () => {
    const rules = defaultRules('classic');
    rules.bonuses.goldenMultiplier = 2;
    const r = computeScore({ ...base(), rules, result: 'correct', golden: true, doubled: true, isDoubleRound: true });
    expect(r.awarded).toBe(80);
  });
  it('adds a time bonus when answered in the first half', () => {
    const rules = { ...defaultRules('classic'), timeBonusEnabled: true, timeBonusPoints: 5 };
    expect(computeScore({ ...base(), rules, result: 'correct', answeredMs: 4000, timeLimitMs: 10000 }).awarded).toBe(15);
    expect(computeScore({ ...base(), rules, result: 'correct', answeredMs: 6000, timeLimitMs: 10000 }).awarded).toBe(10);
  });
  it('adds mystery points regardless of result', () => {
    expect(computeScore({ ...base(), result: 'incorrect', mystery: { kind: 'points', points: 5 } }).awarded).toBe(5);
  });
});
