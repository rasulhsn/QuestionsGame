import type { Session } from '../types';
import { normalizeRules } from '../engine/rules';
import { emptyLifelines, emptyTimer, initialGameState } from '../engine/game';
import { normalizeQuestion } from '../engine/question';

const MODES = ['classic', 'random', 'team', 'category', 'difficulty', 'quick', 'challenge'];
const PHASES = ['SETUP', 'READY', 'SPINNING', 'RESULT_SELECTED', 'QUESTION_REVEAL', 'AWAITING_ANSWER', 'EVALUATING', 'ANSWER_FEEDBACK', 'TURN_COMPLETED', 'PAUSED', 'FINISHED'];

function isObj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/** Validates and repairs a stored session. Returns null when it is unusable. */
export function repairSession(raw: unknown): Session | null {
  if (!isObj(raw)) return null;
  const s = raw as unknown as Session;
  if (typeof s.id !== 'string' || typeof s.name !== 'string') return null;
  if (!MODES.includes(s.mode)) return null;
  if (!Array.isArray(s.participants) || !Array.isArray(s.questions)) return null;
  if (!isObj(s.game) || !PHASES.includes((s.game as { phase: string }).phase)) return null;
  try {
    const fixed: Session = {
      ...s,
      theme: s.theme ?? 'stars',
      archived: !!s.archived,
      teacherName: typeof s.teacherName === 'string' ? s.teacherName.slice(0, 80) : '',
      rules: normalizeRules(s.rules, s.mode),
      teams: Array.isArray(s.teams) ? s.teams : [],
      log: Array.isArray(s.log) ? s.log : [],
      undo: Array.isArray(s.undo) ? s.undo : [],
      questions: s.questions.filter((q) => isObj(q) && typeof q.id === 'string').map((q) => normalizeQuestion(q)),
      participants: s.participants
        .filter((p) => isObj(p) && typeof p.id === 'string')
        .map((p) => ({
          ...p,
          name: String(p.name ?? ''),
          score: Number.isFinite(p.score) ? p.score : 0,
          lifelines: { ...emptyLifelines(), ...(p.lifelines ?? {}) },
          streak: p.streak ?? 0,
          bestStreak: p.bestStreak ?? 0,
          fastestCorrectMs: p.fastestCorrectMs ?? null,
        })),
      game: { ...initialGameState(), ...s.game, timer: { ...emptyTimer(), ...(s.game.timer ?? {}) } },
      schemaVersion: s.schemaVersion ?? 1,
    };
    return fixed;
  } catch {
    return null;
  }
}
