// The sanitized, public view of a game. This is the ONLY data the presentation
// window receives, and the stage components in the teacher window render from it
// too, so answer keys can never leak before evaluation.
import type { BreakdownLine, Difficulty, EvalResult, GameMode, MysteryReward, Phase, QuestionType, Session, SpinAnimation, ThemeId, TimerState, TurnResponse, WheelSegment } from '../types';
import { answerVisible, currentActor, eligibleQuestions, findQuestion, upcomingIds, usesQuestionPool } from '../engine/game';
import { answerText, correctOptionIds, hasAnswerKey } from '../engine/question';
import { t } from '../i18n/az';

export interface PublicParticipant {
  id: string;
  name: string;
  avatar: number;
  color: string;
  absent: boolean;
  teamId: string | null;
  score: number;
  correct: number;
  streak: number;
  bestStreak: number;
  turns: number;
}

export interface PublicTeam {
  id: string;
  name: string;
  color: string;
  score: number;
  correct: number;
  memberIds: string[];
}

export interface PublicQuestion {
  turnId: string;
  number: number | null;
  text: string;
  type: QuestionType | null;
  options: { id: string; text: string }[];
  imageId: string | null;
  unit: string;
  removed: string[];
  hint: string | null;
  hasKey: boolean;
  golden: boolean;
  mystery: MysteryReward | null;
  doubled: boolean;
  askFriend: boolean;
  isBonus: boolean;
  basePoints: number;
  category: string | null;
  difficulty: Difficulty | null;
  challenge: { correct: number; incorrect: number; skipped: number; points: number; finished: boolean } | null;
  usedBonuses: string[];
}

export interface PublicFeedback {
  result: EvalResult;
  awarded: number;
  breakdown: BreakdownLine[];
  auto: boolean;
}

export interface PublicState {
  v: 1;
  sessionId: string;
  name: string;
  theme: ThemeId;
  mode: GameMode;
  phase: Phase;
  pausedFrom: Phase | null;
  round: number;
  totalRounds: number;
  remaining: number | null;
  hideScores: boolean;
  participants: PublicParticipant[];
  teams: PublicTeam[];
  actor: { participantId: string | null; teamId: string | null };
  upcoming: string[];
  wheel: { segments: WheelSegment[]; winnerIndex: number | null; rotation: number };
  spin: SpinAnimation | null;
  question: PublicQuestion | null;
  response: TurnResponse;
  timer: TimerState;
  feedback: PublicFeedback | null;
  answer: { text: string; optionIds: string[]; explanation: string | null } | null;
  outOfQuestions: boolean;
  manualMode: boolean;
  evalNote: 'noMatch' | 'noKey' | null;
  goldenMultiplier: number;
  updatedAt: number;
}

export function buildPublicState(s: Session): PublicState {
  const g = s.game;
  const turn = g.turn;
  const q = findQuestion(s, turn?.questionId);
  const showWinner = g.phase !== 'READY' && g.phase !== 'SPINNING' && !!g.plan;
  const revealPhases: Phase[] = ['QUESTION_REVEAL', 'AWAITING_ANSWER', 'EVALUATING', 'ANSWER_FEEDBACK', 'PAUSED', 'RESULT_SELECTED'];
  const showQuestion = !!turn && revealPhases.includes(g.phase);
  const visible = answerVisible(s);
  const qIndex = q ? s.questions.findIndex((x) => x.id === q.id) : -1;
  return {
    v: 1,
    sessionId: s.id,
    name: s.name,
    theme: s.theme,
    mode: s.mode,
    phase: g.phase,
    pausedFrom: g.pausedFrom,
    round: g.round,
    totalRounds: s.rules.rounds,
    remaining: usesQuestionPool(s) && s.rules.repetition !== 'always' ? eligibleQuestions(s).length : null,
    hideScores: !!s.hideScores,
    participants: s.participants.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      absent: p.absent,
      teamId: p.teamId,
      score: p.score,
      correct: p.correct,
      streak: p.streak,
      bestStreak: p.bestStreak,
      turns: p.turns,
    })),
    teams: s.teams.map((tm) => ({ id: tm.id, name: tm.name, color: tm.color, score: tm.score, correct: tm.correct, memberIds: tm.memberIds })),
    actor: currentActor(s),
    upcoming: upcomingIds(s, 8),
    wheel: {
      // strip references so the wheel never reveals which question sits where
      segments: (g.plan?.segments ?? []).map((seg) => ({ ...seg, ref: seg.kind === 'participant' ? seg.ref : '', id: seg.id.includes('~') ? seg.id : seg.kind === 'question' || seg.kind === 'mystery' ? `s-${seg.label}-${seg.id.slice(-4)}` : seg.id })),
      winnerIndex: showWinner ? (g.plan?.winnerIndex ?? null) : null,
      rotation: g.rotation,
    },
    spin: g.spin,
    question:
      showQuestion && turn
        ? {
            turnId: `${turn.id}:${turn.questionId ?? 'v'}`,
            number: qIndex >= 0 ? qIndex + 1 : null,
            text: q ? q.text : '',
            type: q?.type ?? null,
            options: q ? (q.type === 'single' || q.type === 'multiple' ? q.options.map((o) => ({ id: o.id, text: o.text })) : []) : [],
            imageId: q?.imageId ?? null,
            unit: q?.unit ?? '',
            removed: turn.removedOptions,
            hint: turn.hintShown && q?.hint ? q.hint : null,
            hasKey: q ? hasAnswerKey(q) : false,
            golden: turn.golden,
            mystery: g.phase === 'RESULT_SELECTED' ? null : turn.mystery,
            doubled: turn.doubled,
            askFriend: turn.askFriend,
            isBonus: turn.isBonusQuestion,
            basePoints: turn.basePoints,
            category: turn.category,
            difficulty: turn.difficulty,
            challenge: turn.challenge ? { correct: turn.challenge.correct, incorrect: turn.challenge.incorrect, skipped: turn.challenge.skipped, points: turn.challenge.points, finished: turn.challenge.finished } : null,
            usedBonuses: turn.usedBonuses,
          }
        : null,
    response: turn?.response ?? { selected: [], numeric: '', text: '' },
    timer: g.timer,
    feedback: turn?.evaluation ? { ...turn.evaluation } : null,
    answer:
      visible && q
        ? {
            text: answerText(q, 'ABCDEFGH', t.tf.true, t.tf.false),
            optionIds: q.type === 'truefalse' ? (q.tfAnswer === null ? [] : [String(q.tfAnswer)]) : correctOptionIds(q),
            explanation: s.rules.showExplanation && q.explanation ? q.explanation : null,
          }
        : null,
    outOfQuestions: g.outOfQuestions,
    manualMode: g.manualQuestionMode,
    evalNote: turn?.evalNote ?? null,
    goldenMultiplier: s.rules.bonuses.goldenMultiplier,
    updatedAt: s.updatedAt,
  };
}
