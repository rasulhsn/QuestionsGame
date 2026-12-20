import type { Phase } from '../types';

/** Explicit game state machine: allowed transitions between phases. */
export const TRANSITIONS: Record<Phase, readonly Phase[]> = {
  SETUP: ['READY', 'FINISHED'],
  READY: ['SPINNING', 'READY', 'PAUSED', 'TURN_COMPLETED', 'FINISHED'],
  SPINNING: ['RESULT_SELECTED', 'FINISHED'],
  RESULT_SELECTED: ['QUESTION_REVEAL', 'PAUSED', 'TURN_COMPLETED', 'FINISHED'],
  QUESTION_REVEAL: ['AWAITING_ANSWER', 'PAUSED', 'TURN_COMPLETED', 'FINISHED'],
  AWAITING_ANSWER: ['EVALUATING', 'ANSWER_FEEDBACK', 'AWAITING_ANSWER', 'QUESTION_REVEAL', 'PAUSED', 'TURN_COMPLETED', 'FINISHED'],
  EVALUATING: ['ANSWER_FEEDBACK', 'AWAITING_ANSWER', 'PAUSED', 'TURN_COMPLETED', 'FINISHED'],
  ANSWER_FEEDBACK: ['TURN_COMPLETED', 'AWAITING_ANSWER', 'QUESTION_REVEAL', 'PAUSED', 'FINISHED'],
  TURN_COMPLETED: ['READY', 'FINISHED'],
  PAUSED: [
    'READY',
    'RESULT_SELECTED',
    'QUESTION_REVEAL',
    'AWAITING_ANSWER',
    'EVALUATING',
    'ANSWER_FEEDBACK',
    'FINISHED',
  ],
  FINISHED: [],
};

export class GameError extends Error {
  constructor(
    public code: string,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'GameError';
  }
}

export function canTransition(from: Phase, to: Phase): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: Phase, to: Phase): void {
  if (!canTransition(from, to)) throw new GameError('invalid-transition', `${from} → ${to}`);
}

export function assertPhase(current: Phase, allowed: readonly Phase[]): void {
  if (!allowed.includes(current)) throw new GameError('invalid-phase', `${current} not in ${allowed.join(',')}`);
}
