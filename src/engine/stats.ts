import type { Difficulty, EvalResult, Session, SessionParticipant, SessionTeam } from '../types';
import { compareAz, t } from '../i18n/az';

export interface Ranked<T> {
  item: T;
  rank: number;
  tied: boolean;
}

/** Standard competition ranking: equal scores share a rank (1, 1, 3 …). */
export function rankByScore<T extends { score: number; name: string }>(items: T[]): Ranked<T>[] {
  const sorted = items.slice().sort((a, b) => b.score - a.score || compareAz(a.name, b.name));
  const counts = new Map<number, number>();
  sorted.forEach((i) => counts.set(i.score, (counts.get(i.score) ?? 0) + 1));
  let rank = 0;
  let prev: number | null = null;
  return sorted.map((item, idx) => {
    if (prev === null || item.score !== prev) rank = idx + 1;
    prev = item.score;
    return { item, rank, tied: (counts.get(item.score) ?? 0) > 1 };
  });
}

export interface Achievement {
  key: 'mostCorrect' | 'longestStreak' | 'fastest' | 'mostActive';
  title: string;
  value: string;
  winners: SessionParticipant[];
}

function winnersBy(list: SessionParticipant[], value: (p: SessionParticipant) => number | null, higherIsBetter = true) {
  const vals = list.map((p) => ({ p, v: value(p) })).filter((x): x is { p: SessionParticipant; v: number } => x.v !== null);
  if (!vals.length) return { best: null as number | null, winners: [] as SessionParticipant[] };
  const best = higherIsBetter ? Math.max(...vals.map((x) => x.v)) : Math.min(...vals.map((x) => x.v));
  return { best, winners: vals.filter((x) => x.v === best).map((x) => x.p) };
}

/** Only produces awards that are backed by enough data. */
export function achievements(s: Session): Achievement[] {
  const ps = s.participants.filter((p) => p.turns > 0);
  const out: Achievement[] = [];
  if (ps.length < 2) return out;
  const mc = winnersBy(ps, (p) => p.correct);
  if (mc.best && mc.best > 0 && mc.winners.length < ps.length) {
    out.push({ key: 'mostCorrect', title: t.results.mostCorrect, value: t.results.mostCorrectValue(mc.best), winners: mc.winners });
  }
  const ls = winnersBy(ps, (p) => p.bestStreak);
  if (ls.best && ls.best >= 2 && ls.winners.length < ps.length) {
    out.push({ key: 'longestStreak', title: t.results.longestStreak, value: t.results.longestStreakValue(ls.best), winners: ls.winners });
  }
  const fa = winnersBy(ps, (p) => p.fastestCorrectMs, false);
  if (fa.best !== null && fa.winners.length <= 2) {
    out.push({
      key: 'fastest',
      title: t.results.fastest,
      value: t.results.fastestValue(new Intl.NumberFormat('az-AZ', { maximumFractionDigits: 1 }).format(fa.best / 1000)),
      winners: fa.winners,
    });
  }
  const answered = (p: SessionParticipant) => p.correct + p.incorrect + p.partial;
  const ma = winnersBy(ps, answered);
  const min = Math.min(...ps.map(answered));
  if (ma.best && ma.best > min && ma.winners.length <= 3) {
    out.push({ key: 'mostActive', title: t.results.mostActive, value: t.results.mostActiveValue(ma.best), winners: ma.winners });
  }
  return out;
}

export interface Tally {
  attempts: number;
  correct: number;
  incorrect: number;
  partial: number;
  skipped: number;
}

function emptyTally(): Tally {
  return { attempts: 0, correct: 0, incorrect: 0, partial: 0, skipped: 0 };
}

function add(tally: Tally, r: EvalResult): void {
  tally.attempts++;
  if (r === 'correct') tally.correct++;
  else if (r === 'incorrect') tally.incorrect++;
  else if (r === 'partial') tally.partial++;
  else tally.skipped++;
}

export function accuracy(tl: Tally): number {
  return tl.attempts ? Math.round(((tl.correct + tl.partial * 0.5) / tl.attempts) * 100) : 0;
}

export interface QuestionStat extends Tally {
  questionId: string | null;
  text: string;
  category: string | null;
  difficulty: Difficulty | null;
}

export interface SessionStats {
  totals: Tally;
  participants: number;
  questionsAsked: number;
  durationMs: number;
  accuracy: number;
  perQuestion: QuestionStat[];
  mostMissed: QuestionStat[];
  byCategory: { label: string; tally: Tally }[];
  byDifficulty: { level: Difficulty | null; label: string; tally: Tally }[];
  individual: Ranked<SessionParticipant>[];
  teams: Ranked<SessionTeam>[];
}

export function sessionStats(s: Session): SessionStats {
  const totals = emptyTally();
  const perQ = new Map<string, QuestionStat>();
  const cat = new Map<string, Tally>();
  const diff = new Map<string, Tally>();
  s.log.forEach((e) => {
    add(totals, e.result);
    const key = e.questionId ?? `verbal-${e.id}`;
    const q = perQ.get(key) ?? { questionId: e.questionId, text: e.questionText, category: e.category, difficulty: e.difficulty, ...emptyTally() };
    add(q, e.result);
    perQ.set(key, q);
    const c = e.category || t.history.noCategory;
    const ct = cat.get(c) ?? emptyTally();
    add(ct, e.result);
    cat.set(c, ct);
    const d = e.difficulty ?? 'none';
    const dt = diff.get(d) ?? emptyTally();
    add(dt, e.result);
    diff.set(d, dt);
  });
  const perQuestion = [...perQ.values()];
  const order: (Difficulty | 'none')[] = ['easy', 'medium', 'hard', 'expert', 'none'];
  return {
    totals,
    participants: s.participants.length,
    questionsAsked: perQuestion.length,
    durationMs: s.game.activeMs || (s.game.finishedAt && s.game.startedAt ? s.game.finishedAt - s.game.startedAt : 0),
    accuracy: accuracy(totals),
    perQuestion,
    mostMissed: perQuestion
      .filter((q) => q.incorrect > 0)
      .sort((a, b) => b.incorrect - a.incorrect || accuracy(a) - accuracy(b))
      .slice(0, 5),
    byCategory: [...cat.entries()].map(([label, tally]) => ({ label, tally })).sort((a, b) => compareAz(a.label, b.label)),
    byDifficulty: order
      .filter((d) => diff.has(d))
      .map((d) => ({ level: d === 'none' ? null : d, label: d === 'none' ? t.history.noDifficulty : t.difficulty[d], tally: diff.get(d)! })),
    individual: rankByScore(s.participants),
    teams: rankByScore(s.teams),
  };
}
