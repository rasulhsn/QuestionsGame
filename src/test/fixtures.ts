import type { GameMode, Question, RosterEntry } from '../types';
import { emptyQuestion } from '../engine/question';
import { defaultRules } from '../engine/rules';
import { createSession, type SetupInput } from '../engine/setup';
import type { Ctx } from '../engine/game';

/** Deterministic RNG for tests (mulberry32). */
export function seeded(seed = 42): (max: number) => number {
  let a = seed >>> 0;
  return (max: number) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    const f = ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    return Math.floor(f * max);
  };
}

export function clock(start = 1_000_000, rngSeed = 7) {
  let now = start;
  const rng = seeded(rngSeed);
  return {
    ctx: (): Ctx => ({ now, rng }),
    advance: (ms: number) => {
      now += ms;
    },
    get now() {
      return now;
    },
  };
}

export function roster(n: number): RosterEntry[] {
  return Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `Şagird ${i + 1}`, avatar: i, color: '#7955FF', absent: false }));
}

export function mcq(id: string, correctIndex = 2, extra: Partial<Question> = {}): Question {
  const q = emptyQuestion('single');
  q.id = id;
  q.text = `Sual ${id}`;
  q.options = ['A', 'B', 'C', 'D'].map((x, i) => ({ id: `${id}-${x}`, text: x, correct: i === correctIndex }));
  return { ...q, ...extra };
}

export function questions(n: number): Question[] {
  return Array.from({ length: n }, (_, i) => mcq(`q${i + 1}`));
}

export function setup(mode: GameMode, p: number, q: number, patch: Partial<SetupInput> = {}): SetupInput {
  const rules = defaultRules(mode);
  rules.timerSeconds = 0;
  return {
    name: 'Test',
    className: '',
    subject: '',
    mode,
    theme: 'stars',
    roster: roster(p),
    teams: [],
    questions: questions(q),
    rules,
    ...patch,
  };
}

export function make(mode: GameMode, p: number, q: number, patch: Partial<SetupInput> = {}, c = clock()) {
  return createSession(setup(mode, p, q, patch), c.ctx());
}
