import type { BreakdownLine, EvalResult, GameRules, MysteryReward } from '../types';
import { t } from '../i18n/az';

export interface ScoreInput {
  rules: GameRules;
  result: EvalResult;
  basePoints: number;
  /** points for partial answers (already resolved from fraction or teacher input) */
  partialPoints?: number;
  streakBefore: number;
  golden: boolean;
  doubled: boolean;
  isDoubleRound: boolean;
  answeredMs: number | null;
  timeLimitMs: number | null;
  currentScore: number;
  isBonusQuestion?: boolean;
  mystery?: MysteryReward | null;
}

export interface ScoreOutput {
  awarded: number;
  breakdown: BreakdownLine[];
  newStreak: number;
}

export function streakBonusFor(streak: number, rules: GameRules): number {
  if (!rules.streakBonusEnabled) return 0;
  if (streak === 3) return rules.streak3Bonus;
  if (streak >= 5 && streak % 5 === 0) return rules.streak5Bonus;
  return 0;
}

export function computeScore(i: ScoreInput): ScoreOutput {
  const { rules } = i;
  const lines: BreakdownLine[] = [];
  let newStreak = i.streakBefore;

  const applyMultipliers = (subtotal: number): number => {
    let total = subtotal;
    if (i.golden && rules.bonuses.goldenMultiplier > 1) {
      const extra = subtotal * (rules.bonuses.goldenMultiplier - 1);
      lines.push({ label: t.breakdown.golden(rules.bonuses.goldenMultiplier), points: extra });
      total += extra;
    }
    if (i.doubled) {
      lines.push({ label: t.breakdown.double, points: total });
      total *= 2;
    }
    if (i.isDoubleRound) {
      lines.push({ label: t.breakdown.doubleRound, points: total });
      total *= 2;
    }
    return total;
  };

  switch (i.result) {
    case 'correct': {
      const base = Math.max(0, i.basePoints);
      lines.push({ label: i.isBonusQuestion ? t.breakdown.bonusQuestion : t.breakdown.correct, points: base });
      applyMultipliers(base);
      if (!i.isBonusQuestion) {
        newStreak = i.streakBefore + 1;
        const sb = streakBonusFor(newStreak, rules);
        if (sb > 0) lines.push({ label: t.breakdown.streak, points: sb });
        if (
          rules.timeBonusEnabled &&
          i.timeLimitMs &&
          i.answeredMs !== null &&
          i.answeredMs <= i.timeLimitMs / 2 &&
          rules.timeBonusPoints > 0
        ) {
          lines.push({ label: t.breakdown.time, points: rules.timeBonusPoints });
        }
      }
      break;
    }
    case 'partial': {
      const p = Math.max(0, Math.round(i.partialPoints ?? i.basePoints / 2));
      lines.push({ label: t.breakdown.partial, points: p });
      applyMultipliers(p);
      if (!i.isBonusQuestion) newStreak = 0;
      break;
    }
    case 'incorrect': {
      const p = rules.negativeEnabled && !i.isBonusQuestion ? Math.min(0, rules.pointsIncorrect) : 0;
      lines.push({ label: t.breakdown.incorrect, points: p });
      if (!i.isBonusQuestion) newStreak = 0;
      break;
    }
    case 'skipped':
    case 'timeout': {
      const p = i.isBonusQuestion ? 0 : Math.min(0, rules.pointsSkip);
      lines.push({ label: i.result === 'skipped' ? t.breakdown.skipped : t.breakdown.timeout, points: p });
      if (!i.isBonusQuestion) newStreak = 0;
      break;
    }
  }

  if (i.mystery && i.mystery.kind === 'points') {
    lines.push({ label: t.breakdown.mystery, points: i.mystery.points });
  }

  let awarded = lines.reduce((s, l) => s + l.points, 0);
  if (rules.minZero && i.currentScore + awarded < 0) {
    const fix = -(i.currentScore + awarded);
    lines.push({ label: t.breakdown.minZero, points: fix });
    awarded += fix;
  }
  return { awarded, breakdown: lines, newStreak };
}
