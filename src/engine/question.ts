import type { Question, QuestionType } from '../types';
import { uid } from '../lib/id';
import { isValidNumericKey, splitAccepted } from '../lib/numeric';

export function emptyQuestion(type: QuestionType = 'single'): Question {
  const now = Date.now();
  return {
    id: uid(),
    text: '',
    type,
    options:
      type === 'single' || type === 'multiple'
        ? [0, 1, 2, 3].map(() => ({ id: uid(), text: '', correct: false }))
        : [],
    tfAnswer: null,
    numericAnswer: '',
    numericTolerance: 0,
    unit: '',
    textAnswers: [],
    caseSensitive: false,
    ignoreDiacritics: false,
    mathAnswer: '',
    noKeyMethod: 'manual',
    partialScoring: false,
    points: null,
    timeLimit: null,
    difficulty: null,
    subject: '',
    grade: '',
    category: '',
    tags: [],
    imageId: null,
    explanation: '',
    hint: '',
    collectionIds: [],
    createdAt: now,
    updatedAt: now,
  };
}

/** Normalizes a possibly partial question (from old data or imports). */
export function normalizeQuestion(q: Partial<Question> & { id: string }): Question {
  const base = emptyQuestion(q.type ?? 'open');
  return {
    ...base,
    ...q,
    options: Array.isArray(q.options) ? q.options : base.options,
    textAnswers: Array.isArray(q.textAnswers) ? q.textAnswers : [],
    tags: Array.isArray(q.tags) ? q.tags : [],
    collectionIds: Array.isArray(q.collectionIds) ? q.collectionIds : [],
  } as Question;
}

export function hasAnswerKey(q: Question): boolean {
  switch (q.type) {
    case 'single':
    case 'multiple':
      return q.options.some((o) => o.correct);
    case 'truefalse':
      return q.tfAnswer !== null && q.tfAnswer !== undefined;
    case 'numeric':
      return isValidNumericKey(q.numericAnswer);
    case 'text':
      return q.textAnswers.some((a) => a.trim().length > 0);
    case 'math':
      return q.mathAnswer.trim().length > 0;
    case 'open':
    default:
      return false;
  }
}

export function correctOptionIds(q: Question): string[] {
  return q.options.filter((o) => o.correct).map((o) => o.id);
}

/** Human-readable correct answer (may contain $math$). Empty if no key. */
export function answerText(q: Question, letters = 'ABCDEFGH', trueLabel = 'Doğru', falseLabel = 'Yanlış'): string {
  if (!hasAnswerKey(q)) return '';
  switch (q.type) {
    case 'single':
    case 'multiple':
      return q.options
        .map((o, i) => (o.correct ? `${letters[i]}. ${o.text}` : null))
        .filter(Boolean)
        .join('; ');
    case 'truefalse':
      return q.tfAnswer ? trueLabel : falseLabel;
    case 'numeric':
      return splitAccepted(q.numericAnswer).join(' / ') + (q.unit ? ` ${q.unit}` : '');
    case 'text':
      return q.textAnswers.filter(Boolean).join(' / ');
    case 'math':
      return q.mathAnswer.includes('$') ? q.mathAnswer : `$${q.mathAnswer}$`;
    default:
      return '';
  }
}

/** Plain-ish preview text used in lists (strips $ delimiters). */
export function questionPlain(q: Pick<Question, 'text'>, max = 140): string {
  const s = q.text.replace(/\$\$?/g, '').replace(/\s+/g, ' ').trim();
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

/** Content signature to detect duplicate imports. */
export function questionSignature(q: Question): string {
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLocaleLowerCase('az');
  return [q.type, norm(q.text), q.options.map((o) => norm(o.text)).join('|'), q.imageId ? 'img' : ''].join('§');
}

export function validateQuestion(q: Question): string | null {
  if (!q.text.trim() && !q.imageId) return 'text';
  if (q.type === 'single' || q.type === 'multiple') {
    if (q.options.length < 2) return 'optionsMin';
    if (q.options.length > 8) return 'optionsMax';
    if (q.options.some((o) => !o.text.trim())) return 'optionsEmpty';
  }
  if (q.type === 'numeric' && q.numericAnswer.trim() && !isValidNumericKey(q.numericAnswer)) return 'numeric';
  return null;
}
