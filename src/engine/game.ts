// Authoritative game engine. Every operation is a pure function that takes a
// session and returns a new session. Animation state lives in the UI; the
// engine only stores what must survive a browser refresh.

import type {
  BonusKind,
  Difficulty,
  EvalResult,
  GameState,
  MysteryReward,
  Question,
  RosterEntry,
  Session,
  SessionParticipant,
  SessionTeam,
  SpinOutcome,
  TimerState,
  Turn,
  TurnResponse,
  WheelPlan,
  WheelSegment,
} from '../types';
import { LIFELINES } from '../types';
import { clone, uid } from '../lib/id';
import { chance, pickRandom, sample, secureRandomInt, shuffle, type RandomSource } from '../lib/random';
import { compareAz, t } from '../i18n/az';
import { assertPhase, assertTransition, GameError } from './machine';
import { autoEvaluate } from './evaluate';
import { computeScore } from './scoring';
import { correctOptionIds, hasAnswerKey, questionPlain } from './question';
import { mod, TAU, targetRotation } from '../wheel/math';

export interface Ctx {
  now: number;
  rng: RandomSource;
}

export function ctxNow(): Ctx {
  return { now: Date.now(), rng: secureRandomInt };
}

const MAX_UNDO = 40;
const MIN_VISIBLE_SEGMENTS = 6;
export const EXTRA_TIME_MS = 15_000;

// ───────────────────────────── helpers ─────────────────────────────

function draft(s: Session, now: number): Session {
  const next: Session = {
    ...s,
    game: clone(s.game),
    participants: clone(s.participants),
    teams: clone(s.teams),
    log: s.log.slice(),
    undo: s.undo.slice(),
    questions: s.questions.slice(),
    updatedAt: now,
  };
  const g = next.game;
  if (g.lastActiveAt) g.activeMs += Math.min(Math.max(0, now - g.lastActiveAt), 5 * 60_000);
  g.lastActiveAt = now;
  return next;
}

function setPhase(g: GameState, to: GameState['phase']): void {
  assertTransition(g.phase, to);
  g.phase = to;
}

export function emptyLifelines(n = 0): Record<BonusKind, number> {
  return LIFELINES.reduce((acc, k) => ({ ...acc, [k]: n }), {} as Record<BonusKind, number>);
}

export function emptyTimer(): TimerState {
  return { enabled: false, durationMs: 0, startedAt: null, elapsedBefore: 0, running: false, expired: false };
}

export function initialGameState(): GameState {
  return {
    phase: 'SETUP',
    pausedFrom: null,
    pausedTimerRunning: false,
    round: 1,
    order: [],
    cursor: 0,
    cycleDone: [],
    usedQuestionIds: [],
    rotation: 0,
    plan: null,
    spin: null,
    turn: null,
    timer: emptyTimer(),
    manualQuestionMode: false,
    outOfQuestions: false,
    turnSeq: 0,
    startedAt: null,
    finishedAt: null,
    activeMs: 0,
    lastActiveAt: null,
  };
}

export function toSessionParticipant(r: RosterEntry, teamId: string | null, lifelines = 0): SessionParticipant {
  return {
    id: r.id,
    name: r.name,
    avatar: r.avatar,
    color: r.color,
    absent: !!r.absent,
    teamId,
    score: 0,
    turns: 0,
    correct: 0,
    incorrect: 0,
    partial: 0,
    skipped: 0,
    streak: 0,
    bestStreak: 0,
    fastestCorrectMs: null,
    lifelines: emptyLifelines(lifelines),
  };
}

export function findQuestion(s: Session, id: string | null | undefined): Question | null {
  if (!id) return null;
  return s.questions.find((q) => q.id === id) ?? null;
}

export function findParticipant(s: Session, id: string | null | undefined): SessionParticipant | null {
  if (!id) return null;
  return s.participants.find((p) => p.id === id) ?? null;
}

export function findTeam(s: Session, id: string | null | undefined): SessionTeam | null {
  if (!id) return null;
  return s.teams.find((tm) => tm.id === id) ?? null;
}

export function activeParticipants(s: Session): SessionParticipant[] {
  return s.participants.filter((p) => !p.absent);
}

export function teamActiveMembers(s: Session, team: SessionTeam): SessionParticipant[] {
  return team.memberIds.map((id) => findParticipant(s, id)).filter((p): p is SessionParticipant => !!p && !p.absent);
}

export function wheelPicksParticipant(s: Session): boolean {
  return s.mode === 'random' || (s.mode === 'quick' && s.rules.quickWheel === 'participants');
}

/** True when turns draw from the session's question list. */
export function usesQuestionPool(s: Session): boolean {
  return s.mode !== 'quick' && !s.game.manualQuestionMode && s.questions.length > 0;
}

export function eligibleQuestions(s: Session): Question[] {
  if (s.rules.repetition === 'always') return s.questions;
  const used = new Set(s.game.usedQuestionIds);
  return s.questions.filter((q) => !used.has(q.id));
}

export function remainingQuestionCount(s: Session): number {
  if (!usesQuestionPool(s)) return 0;
  return eligibleQuestions(s).length;
}

function poolForSpin(s: Session): Question[] {
  let pool = eligibleQuestions(s);
  if (pool.length === 0 && s.rules.repetition === 'afterAll' && s.questions.length > 0) {
    s.game.usedQuestionIds = [];
    pool = s.questions;
  }
  return pool;
}

function pickQuestion(s: Session, pool: Question[], rng: RandomSource): Question {
  if (s.rules.questionStrategy === 'sequential') {
    const ids = new Set(pool.map((q) => q.id));
    return s.questions.find((q) => ids.has(q.id)) ?? pool[0];
  }
  return pickRandom(pool, rng);
}

function bonusOn(s: Session, key: keyof Session['rules']['bonuses']): boolean {
  return !!s.rules.bonuses.enabled && !!s.rules.bonuses[key];
}

export function difficultyOf(q: Question): Difficulty {
  return q.difficulty ?? 'medium';
}

export function categoryOf(q: Question): string {
  return q.category.trim() || t.history.noCategory;
}

// ───────────────────────────── actors ─────────────────────────────

function nextMemberId(s: Session, team: SessionTeam): string | null {
  const n = team.memberIds.length;
  for (let i = 0; i < n; i++) {
    const id = team.memberIds[(team.memberCursor + i) % n];
    const p = findParticipant(s, id);
    if (p && !p.absent) return id;
  }
  return null;
}

function orderEntryActive(s: Session, id: string): boolean {
  if (s.mode === 'team') {
    const team = findTeam(s, id);
    return !!team && teamActiveMembers(s, team).length > 0;
  }
  const p = findParticipant(s, id);
  return !!p && !p.absent;
}

export interface Actor {
  participantId: string | null;
  teamId: string | null;
}

/** Who is (or will be) answering right now. */
export function currentActor(s: Session): Actor {
  const g = s.game;
  if (g.turn) return { participantId: g.turn.participantId, teamId: g.turn.teamId };
  if (wheelPicksParticipant(s)) return { participantId: null, teamId: null };
  const id = g.order[g.cursor];
  if (!id) return { participantId: null, teamId: null };
  if (s.mode === 'team') {
    const team = findTeam(s, id);
    if (!team) return { participantId: null, teamId: null };
    return { participantId: nextMemberId(s, team), teamId: team.id };
  }
  const p = findParticipant(s, id);
  return { participantId: p?.id ?? null, teamId: p?.teamId ?? null };
}

/** Upcoming entries (participants, or team ids in team mode) in this round. */
export function upcomingIds(s: Session, limit = 6): string[] {
  const g = s.game;
  if (wheelPicksParticipant(s)) {
    const done = new Set(g.cycleDone);
    return activeParticipants(s)
      .filter((p) => !done.has(p.id) && p.id !== g.turn?.participantId)
      .map((p) => p.id)
      .slice(0, limit);
  }
  return g.order
    .slice(g.cursor + 1)
    .filter((id) => orderEntryActive(s, id))
    .slice(0, limit);
}

/** Active participants (or teams) that have not yet played in the current round. */
export function remainingInRound(s: Session): number {
  const g = s.game;
  if (wheelPicksParticipant(s)) {
    const done = new Set(g.cycleDone);
    return activeParticipants(s).filter((p) => !done.has(p.id)).length;
  }
  return g.order.slice(g.cursor).filter((id) => orderEntryActive(s, id)).length;
}

function startRound(s: Session, rng: RandomSource): void {
  const g = s.game;
  let ids = s.mode === 'team' ? s.teams.filter((tm) => tm.memberIds.length > 0).map((tm) => tm.id) : s.participants.map((p) => p.id);
  const order = s.rules.participantOrder;
  if (order === 'shuffleEachRound' || (order === 'shuffle' && g.round === 1)) ids = shuffle(ids, rng);
  else if (order === 'shuffle' && g.order.length) {
    // keep the order chosen in round 1, appending anyone new
    const prev = g.order.filter((id) => ids.includes(id));
    ids = [...prev, ...ids.filter((id) => !prev.includes(id))];
  }
  g.order = ids;
  g.cursor = 0;
  g.cycleDone = [];
}

// ───────────────────────────── wheel plan ─────────────────────────────

function expandSegments(base: WheelSegment[], winnerBase: number, rng: RandomSource): { segments: WheelSegment[]; winnerIndex: number } {
  const n = base.length;
  if (n === 0) return { segments: [], winnerIndex: -1 };
  if (n >= MIN_VISIBLE_SEGMENTS) return { segments: base, winnerIndex: winnerBase };
  const k = Math.ceil(MIN_VISIBLE_SEGMENTS / n);
  const segments: WheelSegment[] = [];
  for (let r = 0; r < k; r++) base.forEach((seg) => segments.push({ ...seg, id: `${seg.id}~${r}` }));
  // every copy has equal size, so choosing a copy uniformly keeps fairness
  return { segments, winnerIndex: winnerBase + n * rng(k) };
}

/** Visible subset containing the winner (winner chosen uniformly beforehand). */
function displaySubset<T>(items: T[], winner: T, max: number, rng: RandomSource): T[] {
  if (items.length <= max) return items;
  const others = sample(
    items.filter((i) => i !== winner),
    max - 1,
    rng,
  );
  return shuffle([winner, ...others], rng);
}

function pickMystery(s: Session, rng: RandomSource): MysteryReward {
  const options: MysteryReward[] = [
    { kind: 'points', points: 5 },
    { kind: 'points', points: 10 },
    { kind: 'double' },
  ];
  LIFELINES.forEach((k) => {
    if (s.rules.bonuses[k] && k !== 'double') options.push({ kind: 'lifeline', lifeline: k });
  });
  return pickRandom(options, rng);
}

function questionSegments(s: Session, pool: Question[], winner: Question, rng: RandomSource): { base: WheelSegment[]; winnerBase: number } {
  const max = s.rules.maxSegments;
  const numbered = s.rules.wheelLabels === 'numbers' && pool.length <= max;
  const indexOf = new Map(s.questions.map((q, i) => [q.id, i]));
  let items = displaySubset(pool, winner, max, rng);
  if (numbered) items = items.slice().sort((a, b) => (indexOf.get(a.id) ?? 0) - (indexOf.get(b.id) ?? 0));
  const base: WheelSegment[] = items.map((q) => ({
    id: q.id,
    kind: numbered ? 'question' : 'mystery',
    ref: q.id,
    label: numbered ? `${(indexOf.get(q.id) ?? 0) + 1}` : '?',
    sub: numbered ? t.common.question : undefined,
  }));
  return { base, winnerBase: items.indexOf(winner) };
}

function pointSegments(values: number[]): WheelSegment[] {
  return values.map((v, i) => ({ id: `p${i}-${v}`, kind: 'points', ref: String(v), label: String(v), sub: t.common.points }));
}

function emptyOutcome(): SpinOutcome {
  return { participantId: null, teamId: null, questionId: null, category: null, difficulty: null, points: null, golden: false, mystery: null };
}

/** Builds the next wheel with its winner chosen up-front (uniformly, via Web Crypto). */
export function buildPlan(s: Session, rng: RandomSource): WheelPlan | null {
  const r = s.rules;
  const g = s.game;
  const actor = currentActor(s);
  const outcome = emptyOutcome();
  outcome.participantId = actor.participantId;
  outcome.teamId = actor.teamId;
  const pooled = usesQuestionPool(s);
  let base: WheelSegment[] = [];
  let winnerBase = -1;

  const pickFromPool = (pool: Question[]): Question | null => (pool.length ? pickQuestion(s, pool, rng) : null);

  if (wheelPicksParticipant(s)) {
    const done = new Set(g.cycleDone);
    const elig = activeParticipants(s).filter((p) => !done.has(p.id));
    if (!elig.length) return null;
    const winner = pickRandom(elig, rng);
    const shown = displaySubset(elig, winner, Math.max(r.maxSegments, 12), rng);
    base = shown.map((p) => ({ id: p.id, kind: 'participant', ref: p.id, label: p.name, color: p.color }));
    winnerBase = shown.indexOf(winner);
    outcome.participantId = winner.id;
    outcome.teamId = winner.teamId;
    if (pooled) {
      const pool = poolForSpin(s);
      const q = pickFromPool(pool);
      if (!q) {
        g.outOfQuestions = true;
        return null;
      }
      outcome.questionId = q.id;
    } else {
      outcome.points = r.pointsCorrect;
    }
  } else if (!actor.participantId) {
    return null;
  } else if (s.mode === 'category') {
    if (pooled) {
      const pool = poolForSpin(s);
      if (!pool.length) {
        g.outOfQuestions = true;
        return null;
      }
      const groups = new Map<string, Question[]>();
      pool.forEach((q) => {
        const c = categoryOf(q);
        groups.set(c, [...(groups.get(c) ?? []), q]);
      });
      const cats = [...groups.keys()].sort(compareAz);
      const winner = pickRandom(cats, rng);
      const shown = displaySubset(cats, winner, r.maxSegments, rng);
      base = shown.map((c) => ({ id: `c-${c}`, kind: 'category', ref: c, label: c }));
      winnerBase = shown.indexOf(winner);
      outcome.category = winner;
      outcome.questionId = pickFromPool(groups.get(winner) ?? [])?.id ?? null;
    } else {
      const cats = [...new Set(s.questions.map(categoryOf))];
      const list = cats.length >= 2 ? cats : r.quickCategories;
      const winner = pickRandom(list, rng);
      const shown = displaySubset(list, winner, r.maxSegments, rng);
      base = shown.map((c) => ({ id: `c-${c}`, kind: 'category', ref: c, label: c }));
      winnerBase = shown.indexOf(winner);
      outcome.category = winner;
      outcome.points = r.pointsCorrect;
    }
  } else if (s.mode === 'difficulty') {
    const levels: Difficulty[] = ['easy', 'medium', 'hard', 'expert'];
    let available = levels;
    let groups = new Map<Difficulty, Question[]>();
    if (pooled) {
      const pool = poolForSpin(s);
      if (!pool.length) {
        g.outOfQuestions = true;
        return null;
      }
      pool.forEach((q) => groups.set(difficultyOf(q), [...(groups.get(difficultyOf(q)) ?? []), q]));
      available = levels.filter((l) => groups.has(l));
    } else {
      groups = new Map();
    }
    const winner = pickRandom(available, rng);
    base = available.map((l) => ({
      id: `d-${l}`,
      kind: 'difficulty',
      ref: l,
      label: t.difficulty[l],
      sub: t.common.ptsPlain(r.difficultyPoints[l]),
    }));
    winnerBase = available.indexOf(winner);
    outcome.difficulty = winner;
    outcome.points = r.difficultyPoints[winner];
    if (pooled) outcome.questionId = pickFromPool(groups.get(winner) ?? [])?.id ?? null;
  } else if (s.mode === 'quick') {
    if (r.quickWheel === 'points') {
      const values = r.quickPoints.length ? r.quickPoints : [10];
      const wi = rng(values.length);
      base = pointSegments(values);
      winnerBase = wi;
      outcome.points = values[wi];
    } else {
      const cats = r.quickCategories.length ? r.quickCategories : [t.history.noCategory];
      const wi = rng(cats.length);
      base = cats.map((c, i) => ({ id: `qc${i}`, kind: 'category', ref: c, label: c }));
      winnerBase = wi;
      outcome.category = cats[wi];
      outcome.points = r.pointsCorrect;
    }
  } else {
    // classic, team, challenge
    if (pooled) {
      const pool = poolForSpin(s);
      if (!pool.length) {
        g.outOfQuestions = true;
        return null;
      }
      const winner = pickQuestion(s, pool, rng);
      const qs = questionSegments(s, pool, winner, rng);
      base = qs.base;
      winnerBase = qs.winnerBase;
      outcome.questionId = winner.id;
    } else {
      const values = r.quickPoints.length ? r.quickPoints : [r.pointsCorrect];
      const wi = rng(values.length);
      base = pointSegments(values);
      winnerBase = wi;
      outcome.points = values[wi];
    }
  }

  if (!base.length || winnerBase < 0) return null;
  const uses = pooled || s.mode === 'difficulty';
  if (uses && bonusOn(s, 'golden') && s.mode !== 'challenge') outcome.golden = chance(r.bonuses.goldenChance, rng);
  if (bonusOn(s, 'mystery') && s.mode !== 'challenge' && chance(r.bonuses.mysteryChance, rng)) outcome.mystery = pickMystery(s, rng);
  const expanded = expandSegments(base, winnerBase, rng);
  return { segments: expanded.segments, winnerIndex: expanded.winnerIndex, outcome };
}

// ───────────────────────────── flow ─────────────────────────────

function finishInternal(s: Session, now: number): void {
  const g = s.game;
  g.phase = 'FINISHED';
  g.pausedFrom = null;
  g.spin = null;
  g.plan = null;
  stopTimer(g.timer, now);
  g.finishedAt = now;
  s.status = 'finished';
}

/** Puts the game into READY for the current actor, completing rounds as needed. */
function enterReady(s: Session, ctx: Ctx, depth = 0): void {
  const g = s.game;
  g.phase = 'READY';
  g.turn = null;
  g.spin = null;
  g.plan = null;
  g.outOfQuestions = false;
  g.timer = emptyTimer();
  if (activeParticipants(s).length === 0) return; // UI shows "no active participants"
  if (depth > 3) return;

  let roundDone = false;
  if (wheelPicksParticipant(s)) {
    const done = new Set(g.cycleDone);
    roundDone = activeParticipants(s).every((p) => done.has(p.id));
  } else {
    while (g.cursor < g.order.length && !orderEntryActive(s, g.order[g.cursor])) g.cursor++;
    roundDone = g.cursor >= g.order.length;
  }
  if (roundDone) {
    g.round += 1;
    if (g.round > s.rules.rounds) {
      g.round = s.rules.rounds;
      finishInternal(s, ctx.now);
      return;
    }
    startRound(s, ctx.rng);
    enterReady(s, ctx, depth + 1);
    return;
  }
  g.plan = buildPlan(s, ctx.rng);
}

export function startGame(s0: Session, ctx: Ctx = ctxNow()): Session {
  const s = draft(s0, ctx.now);
  assertPhase(s.game.phase, ['SETUP']);
  s.status = 'active';
  s.game.startedAt = ctx.now;
  s.game.round = 1;
  startRound(s, ctx.rng);
  enterReady(s, ctx);
  return s;
}

/** Re-plans the wheel (e.g. after attendance changes). Only valid in READY. */
export function refreshReady(s0: Session, ctx: Ctx = ctxNow()): Session {
  if (s0.game.phase !== 'READY') return s0;
  const s = draft(s0, ctx.now);
  enterReady(s, ctx);
  return s;
}

function pushUndo(s: Session, label: string, now: number): void {
  const game = clone(s.game);
  if (game.timer.running && game.timer.startedAt !== null) {
    game.timer.elapsedBefore += Math.max(0, now - game.timer.startedAt);
    game.timer.running = false;
    game.timer.startedAt = null;
  }
  game.spin = null;
  s.undo.push({ label, game, participants: clone(s.participants), teams: clone(s.teams), logLength: s.log.length });
  if (s.undo.length > MAX_UNDO) s.undo.splice(0, s.undo.length - MAX_UNDO);
}

export function canUndo(s: Session): boolean {
  return s.undo.length > 0 && s.game.phase !== 'SPINNING' && s.game.phase !== 'FINISHED';
}

export function undo(s0: Session, ctx: Ctx = ctxNow()): { session: Session; label: string } {
  if (!canUndo(s0)) throw new GameError('nothing-to-undo');
  const s = draft(s0, ctx.now);
  const entry = s.undo.pop()!;
  const keepActive = { activeMs: s.game.activeMs, lastActiveAt: s.game.lastActiveAt };
  s.game = clone(entry.game);
  s.game.activeMs = keepActive.activeMs;
  s.game.lastActiveAt = keepActive.lastActiveAt;
  s.participants = clone(entry.participants);
  s.teams = clone(entry.teams);
  s.log = s.log.slice(0, entry.logLength);
  s.status = 'active';
  return { session: s, label: entry.label };
}

export function startSpin(s0: Session, ctx: Ctx = ctxNow()): Session {
  if (s0.game.phase !== 'READY' || !s0.game.plan) throw new GameError('cannot-spin');
  const s = draft(s0, ctx.now);
  const g = s.game;
  const plan = g.plan!;
  pushUndo(s, t.undoLabel.spin, ctx.now);
  const n = plan.segments.length;
  const minTurns = Math.max(2, Math.round(2 + s.rules.spinSeconds * 0.9));
  const offset = (ctx.rng(2001) - 1000) / 1000;
  const to = targetRotation(g.rotation, plan.winnerIndex, n, minTurns, offset);
  setPhase(g, 'SPINNING');
  g.spin = { fromRotation: g.rotation, toRotation: to, startedAt: ctx.now, durationMs: Math.round(s.rules.spinSeconds * 1000) };
  return s;
}

function basePointsFor(s: Session, q: Question | null, outcome: SpinOutcome): number {
  const r = s.rules;
  if (s.mode === 'difficulty' && outcome.difficulty) return r.difficultyPoints[outcome.difficulty];
  if (outcome.points !== null && !q) return outcome.points;
  if (q && r.useQuestionPoints && q.points !== null && q.points !== undefined && q.points > 0) return q.points;
  if (outcome.points !== null) return outcome.points;
  return r.pointsCorrect;
}

function newTurn(s: Session, participantId: string, teamId: string | null, q: Question | null, outcome: SpinOutcome): Turn {
  s.game.turnSeq += 1;
  return {
    id: uid(),
    participantId,
    teamId,
    questionId: q?.id ?? null,
    basePoints: basePointsFor(s, q, outcome),
    category: outcome.category ?? (q ? (q.category || null) : null),
    difficulty: outcome.difficulty ?? q?.difficulty ?? null,
    golden: outcome.golden,
    mystery: outcome.mystery,
    mysteryApplied: false,
    doubled: false,
    removedOptions: [],
    secondChanceUsed: false,
    askFriend: false,
    hintShown: false,
    answerRevealed: false,
    usedBonuses: [],
    response: { selected: [], numeric: '', text: '' },
    evaluation: null,
    revealedAt: null,
    answeredMs: null,
    isBonusQuestion: false,
    evalNote: null,
    bonusQuestionOffered: false,
    challenge: s.mode === 'challenge' ? { correct: 0, incorrect: 0, skipped: 0, points: 0, questionIds: q ? [q.id] : [], finished: false } : null,
  };
}

function markUsed(s: Session, qid: string | null): void {
  if (!qid) return;
  if (!s.game.usedQuestionIds.includes(qid)) s.game.usedQuestionIds.push(qid);
}

export function completeSpin(s0: Session, ctx: Ctx = ctxNow()): Session {
  if (s0.game.phase !== 'SPINNING' || !s0.game.plan || !s0.game.spin) throw new GameError('not-spinning');
  const s = draft(s0, ctx.now);
  const g = s.game;
  const plan = g.plan!;
  g.rotation = mod(g.spin!.toRotation, TAU);
  g.spin = null;
  const out = plan.outcome;
  const pid = out.participantId!;
  const q = findQuestion(s, out.questionId);
  const turn = newTurn(s, pid, out.teamId, q, out);
  markUsed(s, q?.id ?? null);
  if (wheelPicksParticipant(s) && !g.cycleDone.includes(pid)) g.cycleDone.push(pid);
  if (turn.mystery) {
    const p = findParticipant(s, pid);
    if (turn.mystery.kind === 'double') turn.doubled = true;
    if (turn.mystery.kind === 'lifeline' && p) p.lifelines[turn.mystery.lifeline] = (p.lifelines[turn.mystery.lifeline] ?? 0) + 1;
    turn.mysteryApplied = true;
  }
  g.turn = turn;
  setPhase(g, 'RESULT_SELECTED');
  return s;
}

export function beginReveal(s0: Session, ctx: Ctx = ctxNow()): Session {
  if (s0.game.phase !== 'RESULT_SELECTED') return s0;
  const s = draft(s0, ctx.now);
  setPhase(s.game, 'QUESTION_REVEAL');
  return s;
}

function setupTimer(s: Session, autoStart: boolean, now: number): void {
  const g = s.game;
  const q = findQuestion(s, g.turn?.questionId);
  const seconds = s.mode === 'challenge' ? s.rules.challengeSeconds : (q?.timeLimit ?? null) || s.rules.timerSeconds;
  g.timer = emptyTimer();
  if (seconds > 0) {
    g.timer.enabled = true;
    g.timer.durationMs = seconds * 1000;
    if (autoStart) {
      g.timer.running = true;
      g.timer.startedAt = now;
    }
  }
}

export function finishReveal(s0: Session, ctx: Ctx = ctxNow()): Session {
  if (s0.game.phase !== 'QUESTION_REVEAL' || !s0.game.turn) return s0;
  const s = draft(s0, ctx.now);
  const g = s.game;
  setPhase(g, 'AWAITING_ANSWER');
  g.turn!.revealedAt = ctx.now;
  const keepTimer = g.timer.enabled && g.turn!.challenge && g.timer.durationMs > 0;
  if (!keepTimer) setupTimer(s, s.mode !== 'challenge' && s.rules.timerAutoStart, ctx.now);
  return s;
}

// ───────────────────────────── timer ─────────────────────────────

export function timerElapsed(tm: TimerState, now: number): number {
  return tm.elapsedBefore + (tm.running && tm.startedAt !== null ? Math.max(0, now - tm.startedAt) : 0);
}

export function timerRemaining(tm: TimerState, now: number): number {
  return Math.max(0, tm.durationMs - timerElapsed(tm, now));
}

function stopTimer(tm: TimerState, now: number): void {
  if (tm.running) tm.elapsedBefore = timerElapsed(tm, now);
  tm.running = false;
  tm.startedAt = null;
}

const TIMER_PHASES = ['AWAITING_ANSWER', 'EVALUATING'] as const;

export function startTimer(s0: Session, ctx: Ctx = ctxNow()): Session {
  assertPhase(s0.game.phase, TIMER_PHASES);
  const s = draft(s0, ctx.now);
  const tm = s.game.timer;
  if (!tm.enabled) {
    const fallback = s.mode === 'challenge' ? s.rules.challengeSeconds : s.rules.timerSeconds || 30;
    tm.enabled = true;
    tm.durationMs = fallback * 1000;
    tm.elapsedBefore = 0;
  }
  if (tm.running || timerRemaining(tm, ctx.now) <= 0) return s;
  tm.running = true;
  tm.expired = false;
  tm.startedAt = ctx.now;
  return s;
}

export function pauseTimer(s0: Session, ctx: Ctx = ctxNow()): Session {
  if (!s0.game.timer.running) return s0;
  const s = draft(s0, ctx.now);
  stopTimer(s.game.timer, ctx.now);
  return s;
}

export function toggleTimer(s0: Session, ctx: Ctx = ctxNow()): Session {
  return s0.game.timer.running ? pauseTimer(s0, ctx) : startTimer(s0, ctx);
}

export function resetTimer(s0: Session, ctx: Ctx = ctxNow()): Session {
  assertPhase(s0.game.phase, TIMER_PHASES);
  const s = draft(s0, ctx.now);
  const tm = s.game.timer;
  tm.elapsedBefore = 0;
  tm.running = false;
  tm.startedAt = null;
  tm.expired = false;
  return s;
}

export function addTime(s0: Session, ms: number, ctx: Ctx = ctxNow()): Session {
  assertPhase(s0.game.phase, TIMER_PHASES);
  const s = draft(s0, ctx.now);
  const tm = s.game.timer;
  if (!tm.enabled) return s;
  tm.durationMs += ms;
  if (tm.expired) {
    tm.expired = false;
    tm.running = true;
    tm.startedAt = ctx.now;
  }
  return s;
}

export function setTimerEnabled(s0: Session, enabled: boolean, ctx: Ctx = ctxNow()): Session {
  assertPhase(s0.game.phase, TIMER_PHASES);
  const s = draft(s0, ctx.now);
  if (!enabled) {
    s.game.timer = emptyTimer();
    return s;
  }
  const q = findQuestion(s, s.game.turn?.questionId);
  const seconds = (q?.timeLimit ?? null) || s.rules.timerSeconds || 30;
  s.game.timer = { ...emptyTimer(), enabled: true, durationMs: seconds * 1000 };
  return s;
}

/** Called by the UI clock. Returns the same session when the timer has not expired. */
export function checkTimer(s0: Session, ctx: Ctx = ctxNow()): Session {
  const tm = s0.game.timer;
  if (!tm.enabled || !tm.running || timerRemaining(tm, ctx.now) > 0) return s0;
  if (!TIMER_PHASES.includes(s0.game.phase as (typeof TIMER_PHASES)[number])) return s0;
  const s = draft(s0, ctx.now);
  const t2 = s.game.timer;
  t2.running = false;
  t2.startedAt = null;
  t2.elapsedBefore = t2.durationMs;
  t2.expired = true;
  const turn = s.game.turn;
  if (turn?.challenge && !turn.challenge.finished) return finishChallengeInternal(s, ctx);
  if (s.rules.timeoutBehavior === 'unanswered' && turn && !turn.evaluation) return applyEvaluation(s, 'timeout', {}, ctx, true);
  return s;
}

// ───────────────────────────── answering ─────────────────────────────

export function setResponse(s0: Session, patch: Partial<TurnResponse>, ctx: Ctx = ctxNow()): Session {
  assertPhase(s0.game.phase, TIMER_PHASES);
  if (!s0.game.turn || s0.game.turn.evaluation) return s0;
  const s = draft(s0, ctx.now);
  const turn = s.game.turn!;
  turn.response = { ...turn.response, ...patch };
  if (s.game.phase === 'EVALUATING') {
    s.game.phase = 'AWAITING_ANSWER';
    turn.evalNote = null;
  }
  return s;
}

export function toggleOption(s0: Session, optionId: string, ctx: Ctx = ctxNow()): Session {
  const turn = s0.game.turn;
  if (!turn || turn.evaluation) return s0;
  if (turn.removedOptions.includes(optionId)) return s0;
  const q = findQuestion(s0, turn.questionId);
  const multi = q?.type === 'multiple';
  const sel = turn.response.selected;
  const selected = multi ? (sel.includes(optionId) ? sel.filter((x) => x !== optionId) : [...sel, optionId]) : [optionId];
  return setResponse(s0, { selected }, ctx);
}

/** Submits the entered response for automatic evaluation (or manual when no key / no match). */
export function submitResponse(s0: Session, ctx: Ctx = ctxNow()): Session {
  assertPhase(s0.game.phase, ['AWAITING_ANSWER']);
  const turn = s0.game.turn;
  if (!turn || turn.evaluation) throw new GameError('already-evaluated');
  const q = findQuestion(s0, turn.questionId);
  if (!q) throw new GameError('no-question');
  const auto = autoEvaluate(q, turn.response);
  if (auto.status === 'manual') {
    const s = draft(s0, ctx.now);
    setPhase(s.game, 'EVALUATING');
    s.game.turn!.evalNote = auto.note;
    stopTimer(s.game.timer, ctx.now);
    return s;
  }
  return applyEvaluation(s0, auto.status, { fraction: auto.fraction, auto: true }, ctx);
}

export function manualEvaluate(s0: Session, result: EvalResult, partialPoints?: number, ctx: Ctx = ctxNow()): Session {
  assertPhase(s0.game.phase, TIMER_PHASES);
  return applyEvaluation(s0, result, { partialPoints, auto: false }, ctx);
}

interface ApplyOpts {
  fraction?: number;
  partialPoints?: number;
  auto?: boolean;
}

function updateStats(p: { correct: number; incorrect: number; partial: number; skipped: number }, result: EvalResult): void {
  if (result === 'correct') p.correct++;
  else if (result === 'incorrect') p.incorrect++;
  else if (result === 'partial') p.partial++;
  else p.skipped++;
}

function applyEvaluation(s0: Session, result: EvalResult, opts: ApplyOpts, ctx: Ctx, alreadyDrafted = false): Session {
  const turn0 = s0.game.turn;
  if (!turn0 || turn0.evaluation) throw new GameError('already-evaluated');
  if (turn0.challenge && !turn0.challenge.finished) return challengeMark(s0, result, ctx, alreadyDrafted);
  const s = alreadyDrafted ? s0 : draft(s0, ctx.now);
  const g = s.game;
  const turn = g.turn!;
  pushUndo(s, t.undoLabel.answer, ctx.now);
  const tm = g.timer;
  const answeredMs = tm.enabled ? timerElapsed(tm, ctx.now) : turn.revealedAt ? ctx.now - turn.revealedAt : null;
  stopTimer(tm, ctx.now);
  const p = findParticipant(s, turn.participantId);
  if (!p) throw new GameError('no-participant');
  const team = findTeam(s, turn.teamId);
  const partialPoints =
    opts.partialPoints !== undefined
      ? opts.partialPoints
      : opts.fraction !== undefined && result === 'partial'
        ? Math.round(turn.basePoints * opts.fraction)
        : undefined;
  const scoreHolder = s.mode === 'team' && team ? team : p;
  const out = computeScore({
    rules: s.rules,
    result,
    basePoints: turn.basePoints,
    partialPoints,
    streakBefore: scoreHolder.streak,
    golden: turn.golden,
    doubled: turn.doubled,
    isDoubleRound: s.rules.lastRoundDouble && g.round === s.rules.rounds && s.rules.rounds > 1,
    answeredMs,
    timeLimitMs: tm.enabled ? tm.durationMs : null,
    currentScore: scoreHolder.score,
    isBonusQuestion: turn.isBonusQuestion,
    mystery: turn.mystery,
  });
  p.score += out.awarded;
  updateStats(p, result);
  if (!turn.isBonusQuestion) {
    p.turns++;
    p.streak = s.mode === 'team' ? (result === 'correct' ? p.streak + 1 : 0) : out.newStreak;
    p.bestStreak = Math.max(p.bestStreak, p.streak);
  }
  if (result === 'correct' && answeredMs !== null) p.fastestCorrectMs = p.fastestCorrectMs === null ? answeredMs : Math.min(p.fastestCorrectMs, answeredMs);
  if (team) {
    team.score += out.awarded;
    updateStats(team, result);
    if (!turn.isBonusQuestion) {
      team.turns++;
      team.streak = s.mode === 'team' ? out.newStreak : result === 'correct' ? team.streak + 1 : 0;
      team.bestStreak = Math.max(team.bestStreak, team.streak);
    }
  }
  const q = findQuestion(s, turn.questionId);
  s.log.push({
    id: uid(),
    at: ctx.now,
    round: g.round,
    participantId: p.id,
    teamId: team?.id ?? null,
    questionId: q?.id ?? null,
    questionText: q ? questionPlain(q, 200) : t.history.verbal,
    category: turn.category,
    difficulty: turn.difficulty,
    result,
    points: out.awarded,
    ms: answeredMs,
    bonus: turn.isBonusQuestion,
  });
  turn.answeredMs = answeredMs;
  turn.evaluation = { result, awarded: out.awarded, breakdown: out.breakdown, auto: !!opts.auto };
  turn.evalNote = null;
  setPhase(g, 'ANSWER_FEEDBACK');
  return s;
}

export function skipQuestion(s0: Session, ctx: Ctx = ctxNow()): Session {
  return manualEvaluate(s0, 'skipped', undefined, ctx);
}

export function revealAnswer(s0: Session, ctx: Ctx = ctxNow()): Session {
  if (!s0.game.turn || s0.game.turn.answerRevealed) return s0;
  const s = draft(s0, ctx.now);
  s.game.turn!.answerRevealed = true;
  return s;
}

export function showHint(s0: Session, ctx: Ctx = ctxNow()): Session {
  if (!s0.game.turn || s0.game.turn.hintShown) return s0;
  const s = draft(s0, ctx.now);
  s.game.turn!.hintShown = true;
  return s;
}

/** Whether the correct answer may be shown publicly right now. */
export function answerVisible(s: Session): boolean {
  const turn = s.game.turn;
  if (!turn) return false;
  if (turn.answerRevealed) return true;
  const ev = turn.evaluation;
  if (!ev) return false;
  if (turn.challenge) return false;
  return ev.result === 'correct' || s.rules.showCorrectOnIncorrect;
}

// ───────────────────────────── challenge mode ─────────────────────────────

function challengeMark(s0: Session, result: EvalResult, ctx: Ctx, alreadyDrafted = false): Session {
  const s = alreadyDrafted ? s0 : draft(s0, ctx.now);
  const g = s.game;
  const turn = g.turn!;
  const ch = turn.challenge!;
  if (g.timer.expired) return finishChallengeInternal(s, ctx);
  pushUndo(s, t.undoLabel.challenge, ctx.now);
  const p = findParticipant(s, turn.participantId)!;
  const q = findQuestion(s, turn.questionId);
  const out = computeScore({
    rules: s.rules,
    result: result === 'timeout' ? 'skipped' : result,
    basePoints: turn.basePoints,
    streakBefore: p.streak,
    golden: false,
    doubled: false,
    isDoubleRound: false,
    answeredMs: null,
    timeLimitMs: null,
    currentScore: p.score,
  });
  p.score += out.awarded;
  updateStats(p, result);
  p.streak = out.newStreak;
  p.bestStreak = Math.max(p.bestStreak, p.streak);
  const team = findTeam(s, turn.teamId);
  if (team) {
    team.score += out.awarded;
    updateStats(team, result);
  }
  if (result === 'correct') ch.correct++;
  else if (result === 'incorrect') ch.incorrect++;
  else if (result === 'partial') ch.correct++;
  else ch.skipped++;
  ch.points += out.awarded;
  s.log.push({
    id: uid(),
    at: ctx.now,
    round: g.round,
    participantId: p.id,
    teamId: team?.id ?? null,
    questionId: q?.id ?? null,
    questionText: q ? questionPlain(q, 200) : t.history.verbal,
    category: q?.category || null,
    difficulty: q?.difficulty ?? null,
    result,
    points: out.awarded,
    ms: null,
    bonus: false,
  });
  // next question without spinning
  turn.response = { selected: [], numeric: '', text: '' };
  turn.removedOptions = [];
  turn.evalNote = null;
  turn.hintShown = false;
  turn.answerRevealed = false;
  if (usesQuestionPool(s)) {
    const pool = poolForSpin(s);
    if (!pool.length) return finishChallengeInternal(s, ctx);
    const nq = pickQuestion(s, pool, ctx.rng);
    markUsed(s, nq.id);
    turn.questionId = nq.id;
    turn.basePoints = basePointsFor(s, nq, { ...emptyOutcome() });
    ch.questionIds.push(nq.id);
  }
  g.phase = 'AWAITING_ANSWER';
  g.turnSeq += 1;
  return s;
}

function finishChallengeInternal(s: Session, ctx: Ctx): Session {
  const g = s.game;
  const turn = g.turn!;
  const ch = turn.challenge!;
  stopTimer(g.timer, ctx.now);
  ch.finished = true;
  const p = findParticipant(s, turn.participantId);
  if (p) p.turns++;
  const team = findTeam(s, turn.teamId);
  if (team) team.turns++;
  turn.evaluation = {
    result: ch.correct > 0 ? 'correct' : ch.incorrect > 0 ? 'incorrect' : 'skipped',
    awarded: ch.points,
    breakdown: [{ label: `${t.breakdown.challenge}: ${t.game.challengeSummary(ch.correct, ch.incorrect, ch.skipped)}`, points: ch.points }],
    auto: true,
  };
  if (g.phase === 'EVALUATING' || g.phase === 'AWAITING_ANSWER') g.phase = 'ANSWER_FEEDBACK';
  return s;
}

export function finishChallenge(s0: Session, ctx: Ctx = ctxNow()): Session {
  const turn = s0.game.turn;
  if (!turn?.challenge || turn.challenge.finished) return s0;
  assertPhase(s0.game.phase, TIMER_PHASES);
  const s = draft(s0, ctx.now);
  return finishChallengeInternal(s, ctx);
}

// ───────────────────────────── turns ─────────────────────────────

function advanceAfterTurn(s: Session, playedParticipant: string | null): void {
  const g = s.game;
  if (wheelPicksParticipant(s)) return;
  if (s.mode === 'team') {
    const team = findTeam(s, g.order[g.cursor]);
    if (team && playedParticipant) {
      const idx = team.memberIds.indexOf(playedParticipant);
      team.memberCursor = idx >= 0 ? idx + 1 : team.memberCursor + 1;
      if (team.memberIds.length) team.memberCursor %= team.memberIds.length;
    }
  }
  g.cursor += 1;
}

export function nextTurn(s0: Session, ctx: Ctx = ctxNow()): Session {
  assertPhase(s0.game.phase, ['ANSWER_FEEDBACK']);
  const s = draft(s0, ctx.now);
  const g = s.game;
  pushUndo(s, t.undoLabel.next, ctx.now);
  const played = g.turn?.participantId ?? null;
  setPhase(g, 'TURN_COMPLETED');
  advanceAfterTurn(s, played);
  enterReady(s, ctx);
  return s;
}

export function canSkipTurn(s: Session): boolean {
  const ph = s.game.phase;
  if (ph === 'READY') return !wheelPicksParticipant(s) && !!currentActor(s).participantId;
  return ['RESULT_SELECTED', 'QUESTION_REVEAL', 'AWAITING_ANSWER', 'EVALUATING'].includes(ph) && !s.game.turn?.evaluation;
}

export function skipTurn(s0: Session, ctx: Ctx = ctxNow()): Session {
  if (!canSkipTurn(s0)) throw new GameError('cannot-skip');
  const s = draft(s0, ctx.now);
  const g = s.game;
  pushUndo(s, t.undoLabel.skipTurn, ctx.now);
  const turn = g.turn;
  const played = turn?.participantId ?? currentActor(s).participantId;
  if (turn?.questionId && !turn.challenge) {
    // the question was not answered: return it to the pool
    g.usedQuestionIds = g.usedQuestionIds.filter((id) => id !== turn.questionId);
  }
  g.phase = 'TURN_COMPLETED';
  advanceAfterTurn(s, played);
  enterReady(s, ctx);
  return s;
}

export function finishGame(s0: Session, ctx: Ctx = ctxNow()): Session {
  if (s0.game.phase === 'FINISHED') return s0;
  const s = draft(s0, ctx.now);
  finishInternal(s, ctx.now);
  return s;
}

const PAUSABLE = ['READY', 'RESULT_SELECTED', 'QUESTION_REVEAL', 'AWAITING_ANSWER', 'EVALUATING', 'ANSWER_FEEDBACK'] as const;

export function pauseGame(s0: Session, ctx: Ctx = ctxNow()): Session {
  if (!PAUSABLE.includes(s0.game.phase as (typeof PAUSABLE)[number])) return s0;
  const s = draft(s0, ctx.now);
  const g = s.game;
  g.pausedFrom = g.phase;
  g.pausedTimerRunning = g.timer.running;
  stopTimer(g.timer, ctx.now);
  setPhase(g, 'PAUSED');
  return s;
}

export function resumeGame(s0: Session, ctx: Ctx = ctxNow()): Session {
  if (s0.game.phase !== 'PAUSED') return s0;
  const s = draft(s0, ctx.now);
  const g = s.game;
  const to = g.pausedFrom ?? 'READY';
  setPhase(g, to);
  g.pausedFrom = null;
  if (g.pausedTimerRunning && g.timer.enabled && timerRemaining(g.timer, ctx.now) > 0) {
    g.timer.running = true;
    g.timer.startedAt = ctx.now;
  }
  g.pausedTimerRunning = false;
  return s;
}

// ───────────────────────────── bonuses ─────────────────────────────

export function lifelineEnabled(s: Session, kind: BonusKind): boolean {
  return !!s.rules.bonuses.enabled && !!s.rules.bonuses[kind];
}

/** Why a lifeline cannot be used now (null = usable). */
export function lifelineBlock(s: Session, kind: BonusKind): string | null {
  if (!lifelineEnabled(s, kind)) return 'disabled';
  const g = s.game;
  const turn = g.turn;
  if (!turn || turn.challenge || turn.isBonusQuestion) return 'state';
  const p = findParticipant(s, turn.participantId);
  if (!p || (p.lifelines[kind] ?? 0) <= 0) return 'empty';
  if (turn.usedBonuses.includes(kind)) return 'used';
  const q = findQuestion(s, turn.questionId);
  const open = g.phase === 'AWAITING_ANSWER' && !turn.evaluation;
  switch (kind) {
    case 'double':
      return open && !turn.doubled ? null : 'state';
    case 'extraTime':
      return open && g.timer.enabled ? null : 'state';
    case 'fifty': {
      if (!open || !q || q.type !== 'single' || q.options.length < 4 || !hasAnswerKey(q) || turn.removedOptions.length) return 'state';
      const wrong = q.options.filter((o) => !o.correct);
      return wrong.length >= 2 ? null : 'state';
    }
    case 'secondChance':
      return g.phase === 'ANSWER_FEEDBACK' && turn.evaluation?.result === 'incorrect' && !turn.secondChanceUsed ? null : 'state';
    case 'changeQuestion': {
      if (!open || !q) return 'state';
      const others = eligibleQuestions(s).filter((x) => x.id !== q.id);
      return others.length ? null : 'state';
    }
    case 'askFriend':
      return open && !turn.askFriend ? null : 'state';
  }
  return 'state';
}

export function useLifeline(s0: Session, kind: BonusKind, ctx: Ctx = ctxNow()): Session {
  if (lifelineBlock(s0, kind)) throw new GameError('lifeline-unavailable');
  let s: Session;
  if (kind === 'secondChance') {
    // Revert the incorrect evaluation using the snapshot taken just before it.
    const top = s0.undo[s0.undo.length - 1];
    if (!top || top.label !== t.undoLabel.answer) throw new GameError('lifeline-unavailable');
    const wrong = s0.game.turn!.response.selected.slice();
    s = undo(s0, ctx).session;
    const g = s.game;
    const turn = g.turn!;
    pushUndo(s, t.undoLabel.lifeline, ctx.now);
    turn.secondChanceUsed = true;
    const q = findQuestion(s, turn.questionId);
    if (q && (q.type === 'single' || q.type === 'truefalse')) {
      turn.removedOptions = [...new Set([...turn.removedOptions, ...wrong.filter((id) => !correctOptionIds(q).includes(id) && q.type === 'single')])];
    }
    turn.response = { selected: [], numeric: '', text: '' };
    turn.evalNote = null;
    g.phase = 'AWAITING_ANSWER';
    if (g.timer.enabled && timerRemaining(g.timer, ctx.now) > 0) {
      g.timer.running = true;
      g.timer.startedAt = ctx.now;
    }
  } else {
    s = draft(s0, ctx.now);
    pushUndo(s, t.undoLabel.lifeline, ctx.now);
  }
  const g = s.game;
  const turn = g.turn!;
  const p = findParticipant(s, turn.participantId)!;
  p.lifelines[kind] = Math.max(0, (p.lifelines[kind] ?? 0) - 1);
  turn.usedBonuses.push(kind);
  switch (kind) {
    case 'double':
      turn.doubled = true;
      break;
    case 'extraTime':
      g.timer.durationMs += EXTRA_TIME_MS;
      if (g.timer.expired) {
        g.timer.expired = false;
        g.timer.running = true;
        g.timer.startedAt = ctx.now;
      }
      break;
    case 'fifty': {
      const q = findQuestion(s, turn.questionId)!;
      const wrong = q.options.filter((o) => !o.correct).map((o) => o.id);
      turn.removedOptions = sample(wrong, 2, ctx.rng);
      turn.response.selected = turn.response.selected.filter((id) => !turn.removedOptions.includes(id));
      break;
    }
    case 'changeQuestion': {
      const q = findQuestion(s, turn.questionId)!;
      let others = eligibleQuestions(s).filter((x) => x.id !== q.id);
      if (s.mode === 'category' && turn.category) {
        const same = others.filter((x) => categoryOf(x) === turn.category);
        if (same.length) others = same;
      }
      if (s.mode === 'difficulty' && turn.difficulty) {
        const same = others.filter((x) => difficultyOf(x) === turn.difficulty);
        if (same.length) others = same;
      }
      const nq = pickRandom(others, ctx.rng);
      markUsed(s, nq.id);
      turn.questionId = nq.id;
      if (s.mode !== 'difficulty') turn.basePoints = basePointsFor(s, nq, { ...emptyOutcome(), points: null });
      turn.response = { selected: [], numeric: '', text: '' };
      turn.removedOptions = [];
      turn.hintShown = false;
      turn.answerRevealed = false;
      g.phase = 'QUESTION_REVEAL';
      g.timer = emptyTimer();
      break;
    }
    case 'askFriend':
      turn.askFriend = true;
      break;
    case 'secondChance':
      break;
  }
  return s;
}

export function canOfferBonusQuestion(s: Session): boolean {
  const turn = s.game.turn;
  return (
    s.game.phase === 'ANSWER_FEEDBACK' &&
    bonusOn(s, 'bonusQuestion') &&
    !!turn &&
    !turn.challenge &&
    !turn.isBonusQuestion &&
    !turn.bonusQuestionOffered &&
    turn.evaluation?.result === 'correct' &&
    usesQuestionPool(s) &&
    eligibleQuestions(s).length > 0
  );
}

export function offerBonusQuestion(s0: Session, ctx: Ctx = ctxNow()): Session {
  if (!canOfferBonusQuestion(s0)) throw new GameError('bonus-unavailable');
  const s = draft(s0, ctx.now);
  pushUndo(s, t.undoLabel.bonusQuestion, ctx.now);
  const g = s.game;
  const prev = g.turn!;
  const q = pickRandom(eligibleQuestions(s), ctx.rng);
  markUsed(s, q.id);
  const turn = newTurn(s, prev.participantId, prev.teamId, q, emptyOutcome());
  turn.isBonusQuestion = true;
  turn.basePoints = s.rules.bonuses.bonusQuestionPoints;
  turn.golden = false;
  turn.mystery = null;
  turn.bonusQuestionOffered = true;
  g.turn = turn;
  g.timer = emptyTimer();
  setPhase(g, 'QUESTION_REVEAL');
  return s;
}

// ───────────────────────────── teacher tools ─────────────────────────────

export function adjustScore(s0: Session, participantId: string, delta: number, ctx: Ctx = ctxNow()): Session {
  if (!Number.isFinite(delta) || delta === 0) return s0;
  const s = draft(s0, ctx.now);
  pushUndo(s, t.undoLabel.adjust, ctx.now);
  const p = findParticipant(s, participantId);
  if (!p) throw new GameError('no-participant');
  const apply = (holder: { score: number }) => {
    holder.score += delta;
    if (s.rules.minZero && holder.score < 0) holder.score = 0;
  };
  apply(p);
  const team = findTeam(s, p.teamId);
  if (team && s.mode === 'team') apply(team);
  return s;
}

export function setAbsent(s0: Session, participantId: string, absent: boolean, ctx: Ctx = ctxNow()): Session {
  const s = draft(s0, ctx.now);
  const p = findParticipant(s, participantId);
  if (!p) return s0;
  p.absent = absent;
  if (s.game.phase === 'READY') enterReady(s, ctx);
  return s;
}

export function addParticipantToGame(s0: Session, entry: RosterEntry, ctx: Ctx = ctxNow()): Session {
  const s = draft(s0, ctx.now);
  let teamId: string | null = null;
  if (s.mode === 'team' && s.teams.length) {
    const smallest = s.teams.slice().sort((a, b) => a.memberIds.length - b.memberIds.length)[0];
    smallest.memberIds.push(entry.id);
    teamId = smallest.id;
  }
  const lifelines = s.rules.bonuses.enabled ? s.rules.bonuses.usesPerParticipant : 0;
  s.participants.push(toSessionParticipant(entry, teamId, lifelines));
  if (s.mode !== 'team' && s.game.phase !== 'SETUP') s.game.order.push(entry.id);
  if (s.game.phase === 'READY') enterReady(s, ctx);
  return s;
}

export function renameParticipant(s0: Session, participantId: string, name: string, ctx: Ctx = ctxNow()): Session {
  const clean = name.trim();
  if (!clean) return s0;
  const s = draft(s0, ctx.now);
  const p = findParticipant(s, participantId);
  if (p) p.name = clean;
  if (s.game.plan) s.game.plan.segments.forEach((seg) => seg.kind === 'participant' && seg.ref === participantId && (seg.label = clean));
  return s;
}

/** Adds question snapshots to a running game (when questions run out). */
export function addQuestionsToGame(s0: Session, questions: Question[], ctx: Ctx = ctxNow()): Session {
  const s = draft(s0, ctx.now);
  const have = new Set(s.questions.map((q) => q.id));
  questions.forEach((q) => !have.has(q.id) && s.questions.push(clone(q)));
  s.game.manualQuestionMode = false;
  if (s.game.phase === 'READY') enterReady(s, ctx);
  return s;
}

export function reuseQuestions(s0: Session, ctx: Ctx = ctxNow()): Session {
  const s = draft(s0, ctx.now);
  s.rules = { ...s.rules, repetition: s.rules.repetition === 'none' ? 'afterAll' : s.rules.repetition };
  s.game.usedQuestionIds = [];
  if (s.game.phase === 'READY') enterReady(s, ctx);
  return s;
}

export function switchToManualQuestions(s0: Session, ctx: Ctx = ctxNow()): Session {
  const s = draft(s0, ctx.now);
  s.game.manualQuestionMode = true;
  if (s.game.phase === 'READY') enterReady(s, ctx);
  return s;
}

/** Fresh replay with the same participants, teams, questions and rules. */
export function resetForReplay(s0: Session, ctx: Ctx = ctxNow()): Session {
  const lifelines = s0.rules.bonuses.enabled ? s0.rules.bonuses.usesPerParticipant : 0;
  const s: Session = {
    ...s0,
    status: 'active',
    savedToHistory: false,
    updatedAt: ctx.now,
    participants: s0.participants.map((p) => toSessionParticipant(p, p.teamId, lifelines)),
    teams: s0.teams.map((tm) => ({ ...tm, memberCursor: 0, score: 0, turns: 0, correct: 0, incorrect: 0, partial: 0, skipped: 0, streak: 0, bestStreak: 0 })),
    game: initialGameState(),
    log: [],
    undo: [],
  };
  return startGame(s, ctx);
}
