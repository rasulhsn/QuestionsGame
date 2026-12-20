import { describe, expect, it } from 'vitest';
import * as G from './game';
import { clock, make, mcq, roster } from '../test/fixtures';
import { segmentAtPointer } from '../wheel/math';
import { checkSetup, createSession, balancedTeams } from './setup';
import type { Session } from '../types';

function spinAndReveal(s: Session, c: ReturnType<typeof clock>): Session {
  s = G.startSpin(s, c.ctx());
  c.advance(s.game.spin!.durationMs);
  s = G.completeSpin(s, c.ctx());
  s = G.beginReveal(s, c.ctx());
  return G.finishReveal(s, c.ctx());
}

function answerCorrect(s: Session, c: ReturnType<typeof clock>): Session {
  const q = G.findQuestion(s, s.game.turn!.questionId)!;
  s = G.toggleOption(s, q.options.find((o) => o.correct)!.id, c.ctx());
  return G.submitResponse(s, c.ctx());
}

describe('classic game flow', () => {
  it('runs a full round with fixed order and scoring', () => {
    const c = clock();
    let s = make('classic', 3, 10, {}, c);
    expect(s.game.phase).toBe('READY');
    const order: string[] = [];
    for (let i = 0; i < 3; i++) {
      order.push(G.currentActor(s).participantId!);
      s = spinAndReveal(s, c);
      expect(s.game.phase).toBe('AWAITING_ANSWER');
      s = answerCorrect(s, c);
      expect(s.game.phase).toBe('ANSWER_FEEDBACK');
      s = G.nextTurn(s, c.ctx());
    }
    expect(order).toEqual(['p1', 'p2', 'p3']);
    expect(s.game.round).toBe(2);
    expect(s.participants.every((p) => p.score === 10 && p.turns === 1)).toBe(true);
    expect(s.game.usedQuestionIds).toHaveLength(3);
  });

  it('wheel winner always matches the pointer after the spin', () => {
    const c = clock(5, 99);
    let s = make('classic', 4, 30, {}, c);
    for (let i = 0; i < 20; i++) {
      const plan = s.game.plan!;
      s = G.startSpin(s, c.ctx());
      const idx = segmentAtPointer(s.game.spin!.toRotation, plan.segments.length);
      expect(idx).toBe(plan.winnerIndex);
      expect(plan.segments[idx].ref).toBe(plan.outcome.questionId);
      s = G.completeSpin(s, c.ctx());
      expect(s.game.turn!.questionId).toBe(plan.outcome.questionId);
      s = G.skipQuestion(G.finishReveal(G.beginReveal(s, c.ctx()), c.ctx()), c.ctx());
      s = G.nextTurn(s, c.ctx());
      if (s.game.phase !== 'READY' || !s.game.plan) break;
    }
  });

  it('prevents duplicate scoring when the answer is submitted twice', () => {
    const c = clock();
    let s = make('classic', 2, 5, {}, c);
    s = spinAndReveal(s, c);
    s = answerCorrect(s, c);
    const score = s.participants[0].score;
    expect(() => G.submitResponse(s, c.ctx())).toThrow();
    expect(() => G.manualEvaluate(s, 'correct', undefined, c.ctx())).toThrow();
    expect(s.participants[0].score).toBe(score);
  });

  it('undo restores scores, participant, streak and question availability', () => {
    const c = clock();
    let s = make('classic', 2, 5, {}, c);
    const before = structuredClone(s);
    s = spinAndReveal(s, c);
    s = answerCorrect(s, c);
    s = G.nextTurn(s, c.ctx());
    expect(G.currentActor(s).participantId).toBe('p2');
    s = G.undo(s, c.ctx()).session; // undo next turn
    expect(s.game.phase).toBe('ANSWER_FEEDBACK');
    s = G.undo(s, c.ctx()).session; // undo evaluation
    expect(s.participants[0].score).toBe(0);
    expect(s.participants[0].streak).toBe(0);
    expect(s.log).toHaveLength(0);
    s = G.undo(s, c.ctx()).session; // undo spin
    expect(s.game.phase).toBe('READY');
    expect(s.game.usedQuestionIds).toEqual(before.game.usedQuestionIds);
    // same predetermined winner: undo cannot reroll
    expect(s.game.plan!.outcome.questionId).toBe(before.game.plan!.outcome.questionId);
  });

  it('flags question exhaustion and supports reuse', () => {
    const c = clock();
    let s = make('classic', 3, 2, { }, c);
    for (let i = 0; i < 2; i++) {
      s = spinAndReveal(s, c);
      s = answerCorrect(s, c);
      s = G.nextTurn(s, c.ctx());
    }
    expect(s.game.phase).toBe('READY');
    expect(s.game.outOfQuestions).toBe(true);
    expect(G.remainingInRound(s)).toBe(1);
    expect(() => G.startSpin(s, c.ctx())).toThrow();
    s = G.reuseQuestions(s, c.ctx());
    expect(s.game.outOfQuestions).toBe(false);
    expect(s.game.plan).not.toBeNull();
  });

  it('switches to manual question mode when asked', () => {
    const c = clock();
    let s = make('classic', 2, 1, {}, c);
    s = spinAndReveal(s, c);
    s = answerCorrect(s, c);
    s = G.nextTurn(s, c.ctx());
    expect(s.game.outOfQuestions).toBe(true);
    s = G.switchToManualQuestions(s, c.ctx());
    expect(s.game.plan!.segments[0].kind).toBe('points');
    s = spinAndReveal(s, c);
    expect(s.game.turn!.questionId).toBeNull();
    s = G.manualEvaluate(s, 'correct', undefined, c.ctx());
    expect(s.participants[1].score).toBeGreaterThan(0);
  });

  it('skips absent participants and finishes after the configured rounds', () => {
    const c = clock();
    let s = make('classic', 3, 20, {}, c);
    s = G.setAbsent(s, 'p2', true, c.ctx());
    const seen: string[] = [];
    while (s.game.phase !== 'FINISHED') {
      seen.push(G.currentActor(s).participantId!);
      s = spinAndReveal(s, c);
      s = G.manualEvaluate(s, 'incorrect', undefined, c.ctx());
      s = G.nextTurn(s, c.ctx());
    }
    expect(seen).toEqual(['p1', 'p3', 'p1', 'p3']);
    expect(s.status).toBe('finished');
  });

  it('recovers a spin after a browser refresh without rerolling', () => {
    const c = clock();
    let s = make('classic', 2, 10, {}, c);
    s = G.startSpin(s, c.ctx());
    const expected = s.game.plan!.outcome.questionId;
    const restored = JSON.parse(JSON.stringify(s)) as Session;
    c.advance(10_000);
    const after = G.completeSpin(restored, c.ctx());
    expect(after.game.turn!.questionId).toBe(expected);
  });

  it('handles a question without an answer key via manual evaluation', () => {
    const c = clock();
    let s = make('classic', 1, 0, { questions: [mcq('x', -1)] }, c);
    s = spinAndReveal(s, c);
    s = G.toggleOption(s, 'x-A', c.ctx());
    s = G.submitResponse(s, c.ctx());
    expect(s.game.phase).toBe('EVALUATING');
    expect(s.participants[0].incorrect).toBe(0);
    s = G.manualEvaluate(s, 'partial', 4, c.ctx());
    expect(s.participants[0].score).toBe(4);
  });
});

describe('timer', () => {
  it('uses elapsed time and expires accurately across pauses', () => {
    const c = clock();
    const base = make('classic', 1, 3, {}, c);
    let s: Session = { ...base, rules: { ...base.rules, timerSeconds: 10, timerAutoStart: true, timeoutBehavior: 'unanswered' } };
    s = spinAndReveal(s, c);
    expect(s.game.timer.running).toBe(true);
    c.advance(4000);
    s = G.pauseTimer(s, c.ctx());
    c.advance(60_000); // paused time does not count
    expect(G.timerRemaining(s.game.timer, c.now)).toBe(6000);
    s = G.startTimer(s, c.ctx());
    c.advance(5999);
    expect(G.checkTimer(s, c.ctx())).toBe(s);
    c.advance(1);
    s = G.checkTimer(s, c.ctx());
    expect(s.game.phase).toBe('ANSWER_FEEDBACK');
    expect(s.game.turn!.evaluation!.result).toBe('timeout');
  });

  it('adds extra time after expiry when the teacher decides', () => {
    const c = clock();
    const base = make('classic', 1, 3, {}, c);
    let s: Session = { ...base, rules: { ...base.rules, timerSeconds: 10, timeoutBehavior: 'extra' } };
    s = spinAndReveal(s, c);
    c.advance(10_000);
    s = G.checkTimer(s, c.ctx());
    expect(s.game.timer.expired).toBe(true);
    expect(s.game.phase).toBe('AWAITING_ANSWER');
    s = G.addTime(s, 10_000, c.ctx());
    expect(G.timerRemaining(s.game.timer, c.now)).toBe(10_000);
  });
});

describe('random participant mode', () => {
  it('gives everyone exactly one turn per cycle', () => {
    const c = clock(1, 3);
    let s = make('random', 7, 40, {}, c);
    const picks: string[] = [];
    for (let i = 0; i < 7; i++) {
      s = spinAndReveal(s, c);
      picks.push(s.game.turn!.participantId);
      s = G.manualEvaluate(s, 'correct', undefined, c.ctx());
      s = G.nextTurn(s, c.ctx());
    }
    expect(new Set(picks).size).toBe(7);
    expect(s.game.round).toBe(2);
  });

  it('keeps selection probability uniform with many participants', () => {
    const counts = new Map<string, number>();
    const c = clock(1, 11);
    for (let i = 0; i < 3000; i++) {
      const s = make('random', 30, 5, {}, c);
      const id = s.game.plan!.outcome.participantId!;
      counts.set(id, (counts.get(id) ?? 0) + 1);
      expect(s.game.plan!.segments.length).toBeLessThanOrEqual(12);
      expect(s.game.plan!.segments[s.game.plan!.winnerIndex].ref).toBe(id);
    }
    expect(counts.size).toBe(30);
    counts.forEach((v) => expect(v).toBeGreaterThan(50));
  });
});

describe('team mode', () => {
  it('alternates teams and rotates members fairly', () => {
    const c = clock();
    const r = roster(4);
    const teams = [
      { id: 'A', name: 'A', color: '#fff', memberIds: ['p1', 'p2'] },
      { id: 'B', name: 'B', color: '#000', memberIds: ['p3', 'p4'] },
    ];
    let s = make('team', 4, 20, { roster: r, teams, rules: { ...make('team', 1, 1).rules, rounds: 2, timerSeconds: 0 } }, c);
    const seen: string[] = [];
    while (s.game.phase !== 'FINISHED') {
      const a = G.currentActor(s);
      seen.push(`${a.teamId}:${a.participantId}`);
      s = spinAndReveal(s, c);
      s = G.manualEvaluate(s, 'correct', undefined, c.ctx());
      s = G.nextTurn(s, c.ctx());
    }
    expect(seen).toEqual(['A:p1', 'B:p3', 'A:p2', 'B:p4']);
    expect(s.teams.map((tm) => tm.score)).toEqual([20, 20]);
  });

  it('balances teams', () => {
    const teams = balancedTeams(roster(7), 3, ['a', 'b', 'c'], ['#000']);
    expect(teams.map((tm) => tm.memberIds.length).sort()).toEqual([2, 2, 3]);
  });
});

describe('category and difficulty modes', () => {
  it('removes exhausted categories from the wheel', () => {
    const c = clock();
    const qs = [mcq('a1', 0, { category: 'Cəbr' }), mcq('h1', 0, { category: 'Həndəsə' }), mcq('h2', 0, { category: 'Həndəsə' })];
    let s = make('category', 1, 0, { questions: qs, rules: { ...make('category', 1, 1).rules, rounds: 5 } }, c);
    const cats = () => new Set(s.game.plan!.segments.map((x) => x.ref));
    expect(cats()).toEqual(new Set(['Cəbr', 'Həndəsə']));
    for (let i = 0; i < 2; i++) {
      s = spinAndReveal(s, c);
      expect(G.findQuestion(s, s.game.turn!.questionId)!.category).toBe(s.game.turn!.category);
      s = G.manualEvaluate(s, 'correct', undefined, c.ctx());
      s = G.nextTurn(s, c.ctx());
    }
    expect(cats().size).toBe(1);
  });

  it('uses difficulty points', () => {
    const c = clock();
    const qs = [mcq('e', 0, { difficulty: 'hard' })];
    let s = make('difficulty', 1, 0, { questions: qs }, c);
    s = spinAndReveal(s, c);
    expect(s.game.turn!.basePoints).toBe(30);
  });
});

describe('quick and challenge modes', () => {
  it('quick game works without questions', () => {
    const c = clock();
    let s = make('quick', 3, 0, {}, c);
    expect(s.game.plan!.segments[0].kind).toBe('participant');
    s = spinAndReveal(s, c);
    expect(s.game.turn!.questionId).toBeNull();
    s = G.manualEvaluate(s, 'correct', undefined, c.ctx());
    expect(s.participants.find((p) => p.id === s.game.turn!.participantId)!.score).toBe(10);
  });

  it('challenge mode counts answers until time runs out', () => {
    const c = clock();
    let s = make('challenge', 1, 10, { rules: { ...make('challenge', 1, 1).rules, challengeSeconds: 30 } }, c);
    s = spinAndReveal(s, c);
    expect(s.game.timer.running).toBe(false);
    s = G.startTimer(s, c.ctx());
    s = G.manualEvaluate(s, 'correct', undefined, c.ctx());
    s = G.manualEvaluate(s, 'correct', undefined, c.ctx());
    s = G.manualEvaluate(s, 'incorrect', undefined, c.ctx());
    expect(s.game.phase).toBe('AWAITING_ANSWER');
    c.advance(30_000);
    s = G.checkTimer(s, c.ctx());
    expect(s.game.phase).toBe('ANSWER_FEEDBACK');
    expect(s.game.turn!.challenge!.correct).toBe(2);
    expect(s.participants[0].score).toBe(20);
    expect(s.participants[0].turns).toBe(1);
  });
});

describe('bonuses', () => {
  function withBonuses(c: ReturnType<typeof clock>) {
    const rules = make('classic', 1, 1).rules;
    rules.bonuses = { ...rules.bonuses, enabled: true, golden: false, mystery: false, usesPerParticipant: 1 };
    rules.timerSeconds = 30;
    return make('classic', 2, 10, { rules }, c);
  }

  it('50/50 removes exactly two incorrect options', () => {
    const c = clock();
    let s = spinAndReveal(withBonuses(c), c);
    s = G.useLifeline(s, 'fifty', c.ctx());
    const q = G.findQuestion(s, s.game.turn!.questionId)!;
    expect(s.game.turn!.removedOptions).toHaveLength(2);
    s.game.turn!.removedOptions.forEach((id) => expect(q.options.find((o) => o.id === id)!.correct).toBe(false));
    expect(G.lifelineBlock(s, 'fifty')).not.toBeNull();
  });

  it('double points doubles the award', () => {
    const c = clock();
    let s = spinAndReveal(withBonuses(c), c);
    s = G.useLifeline(s, 'double', c.ctx());
    s = answerCorrect(s, c);
    expect(s.game.turn!.evaluation!.awarded).toBe(20);
  });

  it('second chance reverts an incorrect evaluation once', () => {
    const c = clock();
    let s = spinAndReveal(withBonuses(c), c);
    const q = G.findQuestion(s, s.game.turn!.questionId)!;
    s = G.toggleOption(s, q.options.find((o) => !o.correct)!.id, c.ctx());
    s = G.submitResponse(s, c.ctx());
    expect(s.participants[0].incorrect).toBe(1);
    s = G.useLifeline(s, 'secondChance', c.ctx());
    expect(s.game.phase).toBe('AWAITING_ANSWER');
    expect(s.participants[0].incorrect).toBe(0);
    expect(s.participants[0].lifelines.secondChance).toBe(0);
    s = answerCorrect(s, c);
    expect(s.participants[0].score).toBe(10);
  });

  it('extra time adds 15 seconds', () => {
    const c = clock();
    let s = spinAndReveal(withBonuses(c), c);
    s = G.useLifeline(s, 'extraTime', c.ctx());
    expect(s.game.timer.durationMs).toBe(45_000);
  });
});

describe('setup validation', () => {
  it('warns when questions are insufficient for all rounds', () => {
    const c = clock();
    const input = { ...make('classic', 1, 1), };
    void input;
    const chk = checkSetup({
      name: '', className: '', subject: '', mode: 'classic', theme: 'stars', roster: roster(5), teams: [],
      questions: Array.from({ length: 7 }, (_, i) => mcq(`q${i}`)), rules: { ...make('classic', 1, 1).rules, rounds: 2 },
    });
    expect(chk.insufficient).toEqual({ have: 7, need: 10, maxRounds: 1 });
    expect(chk.errors).toHaveLength(0);
    void c;
  });

  it('blocks classic mode without questions and quick mode allows it', () => {
    const base = { name: '', className: '', subject: '', theme: 'stars' as const, roster: roster(2), teams: [], questions: [], rules: make('quick', 1, 0).rules };
    expect(checkSetup({ ...base, mode: 'classic' }).errors.length).toBeGreaterThan(0);
    expect(checkSetup({ ...base, mode: 'quick' }).errors).toHaveLength(0);
    expect(createSession({ ...base, mode: 'quick' }).game.phase).toBe('READY');
  });
});
