// Core domain types for Bilik Çarxı.

export type QuestionType = 'single' | 'multiple' | 'truefalse' | 'numeric' | 'text' | 'open' | 'math';
export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';
export type NoKeyMethod = 'manual' | 'numeric' | 'text' | 'option' | 'verbal';

export interface QuestionOption {
  id: string;
  text: string;
  correct: boolean;
}

export interface Question {
  id: string;
  text: string;
  type: QuestionType;
  options: QuestionOption[];
  tfAnswer: boolean | null;
  numericAnswer: string;
  numericTolerance: number;
  unit: string;
  textAnswers: string[];
  caseSensitive: boolean;
  ignoreDiacritics: boolean;
  mathAnswer: string;
  noKeyMethod: NoKeyMethod;
  partialScoring: boolean;
  points: number | null;
  timeLimit: number | null;
  difficulty: Difficulty | null;
  subject: string;
  grade: string;
  category: string;
  tags: string[];
  imageId: string | null;
  explanation: string;
  hint: string;
  collectionIds: string[];
  isDemo?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Collection {
  id: string;
  name: string;
  description: string;
  color: string;
  isDemo?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface RosterEntry {
  id: string;
  name: string;
  avatar: number;
  color: string;
  absent: boolean;
}

export interface TeamTemplate {
  id: string;
  name: string;
  color: string;
  memberIds: string[];
}

export interface ParticipantGroup {
  id: string;
  name: string;
  participants: RosterEntry[];
  teams: TeamTemplate[];
  isDemo?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface StoredImage {
  id: string;
  blob: Blob;
  type: string;
  width: number;
  height: number;
  size: number;
  createdAt: number;
}

export type BonusKind =
  | 'double'
  | 'extraTime'
  | 'fifty'
  | 'secondChance'
  | 'changeQuestion'
  | 'askFriend';

export const LIFELINES: BonusKind[] = ['double', 'extraTime', 'fifty', 'secondChance', 'changeQuestion', 'askFriend'];

export interface SessionParticipant extends RosterEntry {
  teamId: string | null;
  score: number;
  turns: number;
  correct: number;
  incorrect: number;
  partial: number;
  skipped: number;
  streak: number;
  bestStreak: number;
  fastestCorrectMs: number | null;
  lifelines: Record<BonusKind, number>;
}

export interface SessionTeam {
  id: string;
  name: string;
  color: string;
  memberIds: string[];
  memberCursor: number;
  score: number;
  turns: number;
  correct: number;
  incorrect: number;
  partial: number;
  skipped: number;
  streak: number;
  bestStreak: number;
}

export type GameMode = 'classic' | 'random' | 'team' | 'category' | 'difficulty' | 'quick' | 'challenge';
export type ThemeId = 'stars' | 'arena' | 'colors';
export type QuickWheelKind = 'participants' | 'points' | 'categories';
export type Repetition = 'none' | 'afterAll' | 'always';
export type ParticipantOrder = 'fixed' | 'shuffle' | 'shuffleEachRound';
export type TimeoutBehavior = 'unanswered' | 'manual' | 'extra';
export type WheelLabelStyle = 'numbers' | 'mystery';

export interface BonusRules {
  enabled: boolean;
  double: boolean;
  extraTime: boolean;
  fifty: boolean;
  secondChance: boolean;
  changeQuestion: boolean;
  askFriend: boolean;
  bonusQuestion: boolean;
  golden: boolean;
  mystery: boolean;
  usesPerParticipant: number;
  goldenChance: number; // percent
  goldenMultiplier: number;
  mysteryChance: number; // percent
  bonusQuestionPoints: number;
}

export interface GameRules {
  pointsCorrect: number;
  useQuestionPoints: boolean;
  negativeEnabled: boolean;
  pointsIncorrect: number; // negative or zero
  pointsSkip: number;
  partialEnabled: boolean;
  streakBonusEnabled: boolean;
  streak3Bonus: number;
  streak5Bonus: number;
  timeBonusEnabled: boolean;
  timeBonusPoints: number;
  lastRoundDouble: boolean;
  minZero: boolean;
  timerSeconds: number; // 0 = no timer
  timerAutoStart: boolean;
  timerTicking: boolean;
  timeoutBehavior: TimeoutBehavior;
  rounds: number;
  questionStrategy: 'random' | 'sequential';
  participantOrder: ParticipantOrder;
  repetition: Repetition;
  difficultyPoints: Record<Difficulty, number>;
  quickWheel: QuickWheelKind;
  quickPoints: number[];
  quickCategories: string[];
  challengeSeconds: number;
  bonuses: BonusRules;
  showCorrectOnIncorrect: boolean;
  showExplanation: boolean;
  autoAdvance: boolean;
  autoAdvanceSeconds: number;
  spinSeconds: number;
  maxSegments: number;
  wheelLabels: WheelLabelStyle;
  soundEffects: boolean;
}

export type Phase =
  | 'SETUP'
  | 'READY'
  | 'SPINNING'
  | 'RESULT_SELECTED'
  | 'QUESTION_REVEAL'
  | 'AWAITING_ANSWER'
  | 'EVALUATING'
  | 'ANSWER_FEEDBACK'
  | 'TURN_COMPLETED'
  | 'PAUSED'
  | 'FINISHED';

export type SegmentKind = 'question' | 'participant' | 'category' | 'difficulty' | 'points' | 'mystery' | 'team';

export interface WheelSegment {
  id: string;
  label: string;
  sub?: string;
  kind: SegmentKind;
  ref: string;
  color?: string;
}

export type MysteryReward =
  | { kind: 'points'; points: number }
  | { kind: 'lifeline'; lifeline: BonusKind }
  | { kind: 'double' };

export interface SpinOutcome {
  participantId: string | null;
  teamId: string | null;
  questionId: string | null;
  category: string | null;
  difficulty: Difficulty | null;
  points: number | null;
  golden: boolean;
  mystery: MysteryReward | null;
}

export interface WheelPlan {
  segments: WheelSegment[];
  winnerIndex: number;
  outcome: SpinOutcome;
}

export interface SpinAnimation {
  fromRotation: number;
  toRotation: number;
  startedAt: number;
  durationMs: number;
}

export type EvalResult = 'correct' | 'incorrect' | 'partial' | 'skipped' | 'timeout';

export interface BreakdownLine {
  label: string;
  points: number;
}

export interface Evaluation {
  result: EvalResult;
  awarded: number;
  breakdown: BreakdownLine[];
  auto: boolean;
}

export interface TurnResponse {
  selected: string[];
  numeric: string;
  text: string;
}

export interface ChallengeState {
  correct: number;
  incorrect: number;
  skipped: number;
  points: number;
  questionIds: string[];
  finished: boolean;
}

export interface Turn {
  id: string;
  participantId: string;
  teamId: string | null;
  questionId: string | null;
  basePoints: number;
  category: string | null;
  difficulty: Difficulty | null;
  golden: boolean;
  mystery: MysteryReward | null;
  mysteryApplied: boolean;
  doubled: boolean;
  removedOptions: string[];
  secondChanceUsed: boolean;
  askFriend: boolean;
  hintShown: boolean;
  answerRevealed: boolean;
  usedBonuses: BonusKind[];
  response: TurnResponse;
  evaluation: Evaluation | null;
  revealedAt: number | null;
  answeredMs: number | null;
  isBonusQuestion: boolean;
  evalNote: 'noMatch' | 'noKey' | null;
  bonusQuestionOffered: boolean;
  challenge: ChallengeState | null;
}

export interface TimerState {
  enabled: boolean;
  durationMs: number;
  startedAt: number | null;
  elapsedBefore: number;
  running: boolean;
  expired: boolean;
}

export interface GameState {
  phase: Phase;
  pausedFrom: Phase | null;
  pausedTimerRunning: boolean;
  round: number;
  order: string[]; // participant ids (or team ids in team mode)
  cursor: number;
  cycleDone: string[];
  usedQuestionIds: string[];
  rotation: number;
  plan: WheelPlan | null;
  spin: SpinAnimation | null;
  turn: Turn | null;
  timer: TimerState;
  manualQuestionMode: boolean;
  outOfQuestions: boolean;
  turnSeq: number;
  startedAt: number | null;
  finishedAt: number | null;
  activeMs: number;
  lastActiveAt: number | null;
}

export interface GameEvent {
  id: string;
  at: number;
  round: number;
  participantId: string;
  teamId: string | null;
  questionId: string | null;
  questionText: string;
  category: string | null;
  difficulty: Difficulty | null;
  result: EvalResult;
  points: number;
  ms: number | null;
  bonus: boolean;
}

export interface UndoEntry {
  label: string;
  game: GameState;
  participants: SessionParticipant[];
  teams: SessionTeam[];
  logLength: number;
}

export type SessionStatus = 'draft' | 'active' | 'finished';

export interface Session {
  id: string;
  name: string;
  className: string;
  subject: string;
  /** shown on certificates (optional for sessions created before it existed) */
  teacherName?: string;
  mode: GameMode;
  theme: ThemeId;
  status: SessionStatus;
  archived: boolean;
  isDemo?: boolean;
  savedToHistory?: boolean;
  hideScores?: boolean;
  createdAt: number;
  updatedAt: number;
  rules: GameRules;
  participants: SessionParticipant[];
  teams: SessionTeam[];
  questions: Question[];
  game: GameState;
  log: GameEvent[];
  undo: UndoEntry[];
  draft?: DraftSetup;
  schemaVersion: number;
}

export interface DraftSetup {
  step: number;
  groupId: string | null;
  roster: RosterEntry[];
  teams: TeamTemplate[];
  questionIds: string[];
  collectionId: string | null;
}
