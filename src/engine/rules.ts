import type { BonusRules, GameMode, GameRules } from '../types';

export const MAX_PARTICIPANTS = 80;
export const TIMER_PRESETS = [0, 10, 15, 30, 45, 60, 90, 120];

export function defaultBonuses(): BonusRules {
  return {
    enabled: false,
    double: true,
    extraTime: true,
    fifty: true,
    secondChance: true,
    changeQuestion: true,
    askFriend: true,
    bonusQuestion: true,
    golden: true,
    mystery: true,
    usesPerParticipant: 1,
    goldenChance: 10,
    goldenMultiplier: 2,
    mysteryChance: 10,
    bonusQuestionPoints: 5,
  };
}

export function defaultRules(mode: GameMode = 'classic', spinSeconds = 4.5): GameRules {
  return {
    pointsCorrect: 10,
    useQuestionPoints: true,
    negativeEnabled: false,
    pointsIncorrect: -5,
    pointsSkip: 0,
    partialEnabled: true,
    streakBonusEnabled: true,
    streak3Bonus: 5,
    streak5Bonus: 10,
    timeBonusEnabled: false,
    timeBonusPoints: 5,
    lastRoundDouble: false,
    minZero: true,
    timerSeconds: mode === 'challenge' ? 0 : 30,
    timerAutoStart: true,
    timerTicking: true,
    timeoutBehavior: 'manual',
    rounds: mode === 'challenge' ? 1 : 2,
    questionStrategy: 'random',
    participantOrder: 'fixed',
    repetition: mode === 'quick' ? 'always' : 'none',
    difficultyPoints: { easy: 10, medium: 20, hard: 30, expert: 50 },
    quickWheel: 'participants',
    quickPoints: [5, 10, 15, 20, 25, 30],
    quickCategories: ['Cəbr', 'Həndəsə', 'Məntiq', 'Kəsrlər', 'Faizlər', 'Tənliklər'],
    challengeSeconds: 60,
    bonuses: defaultBonuses(),
    showCorrectOnIncorrect: true,
    showExplanation: true,
    autoAdvance: false,
    autoAdvanceSeconds: 5,
    spinSeconds,
    maxSegments: 12,
    wheelLabels: 'numbers',
    soundEffects: true,
  };
}

/** Fills in missing keys from older saved data. */
export function normalizeRules(r: Partial<GameRules> | undefined, mode: GameMode): GameRules {
  const base = defaultRules(mode);
  const merged = { ...base, ...(r ?? {}) } as GameRules;
  merged.bonuses = { ...base.bonuses, ...(r?.bonuses ?? {}) };
  merged.difficultyPoints = { ...base.difficultyPoints, ...(r?.difficultyPoints ?? {}) };
  merged.spinSeconds = clamp(merged.spinSeconds, 2, 8);
  merged.maxSegments = clamp(Math.round(merged.maxSegments), 4, 24);
  merged.rounds = clamp(Math.round(merged.rounds), 1, 50);
  merged.timerSeconds = clamp(Math.round(merged.timerSeconds), 0, 600);
  return merged;
}

export function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.min(max, Math.max(min, v));
}

/** Modes whose wheel or flow requires questions from the bank. */
export function modeNeedsQuestions(mode: GameMode): boolean {
  return mode === 'classic' || mode === 'team' || mode === 'category';
}

export function modeUsesQuestions(mode: GameMode): boolean {
  return mode !== 'quick';
}
