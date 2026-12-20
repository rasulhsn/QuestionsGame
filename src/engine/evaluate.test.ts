import { describe, expect, it } from 'vitest';
import { autoEvaluate } from './evaluate';
import { emptyQuestion } from './question';
import { mcq } from '../test/fixtures';

const resp = (p: Partial<{ selected: string[]; numeric: string; text: string }>) => ({ selected: [], numeric: '', text: '', ...p });

describe('autoEvaluate', () => {
  it('evaluates single choice', () => {
    const q = mcq('a', 2);
    expect(autoEvaluate(q, resp({ selected: ['a-C'] })).status).toBe('correct');
    expect(autoEvaluate(q, resp({ selected: ['a-A'] })).status).toBe('incorrect');
  });
  it('never auto-fails a question without an answer key', () => {
    const q = mcq('b', -1);
    expect(autoEvaluate(q, resp({ selected: ['b-A'] })).status).toBe('manual');
    const open = emptyQuestion('open');
    expect(autoEvaluate(open, resp({})).status).toBe('manual');
  });
  it('supports partial scoring for multiple choice', () => {
    const q = emptyQuestion('multiple');
    q.options = q.options.map((o, i) => ({ ...o, text: String(i), correct: i < 2 }));
    q.partialScoring = true;
    const [a, b, c] = q.options.map((o) => o.id);
    expect(autoEvaluate(q, resp({ selected: [a, b] })).status).toBe('correct');
    const half = autoEvaluate(q, resp({ selected: [a] }));
    expect(half.status).toBe('partial');
    expect(half.fraction).toBe(0.5);
    expect(autoEvaluate(q, resp({ selected: [a, c] })).status).toBe('incorrect');
  });
  it('evaluates numeric answers with comma decimals', () => {
    const q = emptyQuestion('numeric');
    q.numericAnswer = '2,5';
    expect(autoEvaluate(q, resp({ numeric: '2.5' })).status).toBe('correct');
    expect(autoEvaluate(q, resp({ numeric: '5/2' })).status).toBe('correct');
    expect(autoEvaluate(q, resp({ numeric: '3' })).status).toBe('incorrect');
  });
  it('sends non-matching text to manual evaluation', () => {
    const q = emptyQuestion('text');
    q.textAnswers = ['Bakı'];
    expect(autoEvaluate(q, resp({ text: 'BAKI' })).status).toBe('correct');
    expect(autoEvaluate(q, resp({ text: 'Abşeron' })).status).toBe('manual');
  });
  it('evaluates true/false', () => {
    const q = emptyQuestion('truefalse');
    q.tfAnswer = true;
    expect(autoEvaluate(q, resp({ selected: ['true'] })).status).toBe('correct');
    expect(autoEvaluate(q, resp({ selected: ['false'] })).status).toBe('incorrect');
  });
});
