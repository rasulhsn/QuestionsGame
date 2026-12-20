import type { Question, TurnResponse } from '../types';
import { correctOptionIds, hasAnswerKey } from './question';
import { numericMatches, parseNumeric } from '../lib/numeric';
import { textMatches } from '../lib/text';

export type AutoStatus = 'correct' | 'incorrect' | 'partial' | 'manual';

export interface AutoEvaluation {
  status: AutoStatus;
  /** 0..1 share of points for partial answers. */
  fraction: number;
  note: 'noMatch' | 'noKey' | null;
}

function normalizeLatex(s: string): string {
  return s
    .replace(/\$/g, '')
    .replace(/\\left|\\right/g, '')
    .replace(/\\,|\\;|\\!|\\ /g, '')
    .replace(/\s+/g, '')
    .replace(/\\cdot|\\times/g, '*')
    .replace(/[{}]/g, '')
    .toLowerCase();
}

/**
 * Evaluates a response against the answer key. Never returns "incorrect" for
 * questions without a key: those always require manual evaluation.
 */
export function autoEvaluate(q: Question, r: TurnResponse): AutoEvaluation {
  if (!hasAnswerKey(q)) return { status: 'manual', fraction: 0, note: 'noKey' };
  switch (q.type) {
    case 'single': {
      if (r.selected.length !== 1) return { status: 'manual', fraction: 0, note: null };
      const ok = correctOptionIds(q).includes(r.selected[0]);
      return { status: ok ? 'correct' : 'incorrect', fraction: ok ? 1 : 0, note: null };
    }
    case 'multiple': {
      const correct = new Set(correctOptionIds(q));
      const selected = new Set(r.selected);
      let hits = 0;
      let wrong = 0;
      selected.forEach((id) => (correct.has(id) ? hits++ : wrong++));
      if (hits === correct.size && wrong === 0) return { status: 'correct', fraction: 1, note: null };
      if (q.partialScoring) {
        const fraction = Math.max(0, (hits - wrong) / correct.size);
        if (fraction > 0) return { status: 'partial', fraction, note: null };
      }
      return { status: 'incorrect', fraction: 0, note: null };
    }
    case 'truefalse': {
      if (r.selected.length !== 1) return { status: 'manual', fraction: 0, note: null };
      const ok = (r.selected[0] === 'true') === q.tfAnswer;
      return { status: ok ? 'correct' : 'incorrect', fraction: ok ? 1 : 0, note: null };
    }
    case 'numeric': {
      if (parseNumeric(r.numeric) === null) return { status: 'manual', fraction: 0, note: 'noMatch' };
      const ok = numericMatches(r.numeric, q.numericAnswer, q.numericTolerance);
      return { status: ok ? 'correct' : 'incorrect', fraction: ok ? 1 : 0, note: null };
    }
    case 'text': {
      const ok = textMatches(r.text, q.textAnswers, { caseSensitive: q.caseSensitive, ignoreDiacritics: q.ignoreDiacritics });
      // A non-matching text may still be a valid synonym: the teacher decides.
      return ok ? { status: 'correct', fraction: 1, note: null } : { status: 'manual', fraction: 0, note: 'noMatch' };
    }
    case 'math': {
      const resp = normalizeLatex(r.text);
      if (resp && resp === normalizeLatex(q.mathAnswer)) return { status: 'correct', fraction: 1, note: null };
      // numeric equivalence when both sides are plain numbers
      const a = parseNumeric(r.text.replace(/\$/g, ''));
      const b = parseNumeric(q.mathAnswer.replace(/\$/g, ''));
      if (a !== null && b !== null && Math.abs(a - b) < 1e-9) return { status: 'correct', fraction: 1, note: null };
      return { status: 'manual', fraction: 0, note: 'noMatch' };
    }
    default:
      return { status: 'manual', fraction: 0, note: 'noKey' };
  }
}

/** Whether the teacher has entered enough of a response to submit it. */
export function responseReady(q: Question | null, r: TurnResponse): boolean {
  if (!q) return false;
  switch (q.type) {
    case 'single':
    case 'truefalse':
      return r.selected.length === 1;
    case 'multiple':
      return r.selected.length > 0;
    case 'numeric':
      return r.numeric.trim().length > 0;
    case 'text':
    case 'math':
      return r.text.trim().length > 0;
    default:
      return false;
  }
}
