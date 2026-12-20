import { describe, expect, it } from 'vitest';
import { csvEscape, safeCell, toCsv } from '../lib/sanitize';
import { envelope, parseEnvelope, sanitizeImages, sanitizeQuestion, ImportError } from './questionsIO';

describe('spreadsheet formula injection', () => {
  it('prefixes cells that a spreadsheet would treat as formulas', () => {
    expect(safeCell('=HYPERLINK("http://x","y")')).toBe(`'=HYPERLINK("http://x","y")`);
    expect(safeCell('+1+1')).toBe("'+1+1");
    expect(safeCell('-2+3')).toBe("'-2+3");
    expect(safeCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(safeCell('\tcmd')).toBe("'\tcmd");
  });
  it('leaves ordinary text and real numbers untouched', () => {
    expect(safeCell('Aysel Məmmədova')).toBe('Aysel Məmmədova');
    expect(safeCell(-5)).toBe(-5);
    expect(safeCell(null)).toBe('');
  });
  it('escapes CSV and keeps the protection', () => {
    expect(csvEscape('a,b')).toBe('"a,b"');
    expect(csvEscape('=1+2')).toBe("'=1+2");
    expect(toCsv([['Ad', 'Xal'], ['=cmd', 10]])).toBe("\uFEFFAd,Xal\r\n'=cmd,10");
  });
});

describe('import sanitising', () => {
  it('rejects files that are not Bilik Çarxı exports', () => {
    expect(() => parseEnvelope('{"hello":1}', 'questions')).toThrow(ImportError);
    expect(() => parseEnvelope('not json', 'questions')).toThrow(ImportError);
  });
  it('round-trips a valid envelope', () => {
    const text = JSON.stringify(envelope('questions', { questions: [] }));
    expect(parseEnvelope(text, 'questions').kind).toBe('questions');
  });
  it('only accepts raster image data URLs (no SVG, no scripts)', () => {
    const imgs = sanitizeImages([
      { id: 'a', mime: 'image/png', dataUrl: 'data:image/png;base64,iVBORw0KGgo=' },
      { id: 'b', mime: 'image/svg+xml', dataUrl: 'data:image/svg+xml;base64,PHN2Zz48c2NyaXB0Pg==' },
      { id: 'c', mime: 'text/html', dataUrl: 'javascript:alert(1)' },
    ]);
    expect(imgs.map((i) => i.id)).toEqual(['a']);
  });
  it('keeps question text as plain data and drops unknown fields', () => {
    const q = sanitizeQuestion({ type: 'open', text: '<img src=x onerror=alert(1)>', onload: 'x', __proto__: { polluted: true } }, new Set());
    expect(typeof q).toBe('object');
    if (typeof q === 'string') return;
    expect(q.text).toBe('<img src=x onerror=alert(1)>'); // rendered by React as text, never as HTML
    expect('onload' in q).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
  it('rejects a question with an image reference that is not in the file', () => {
    const q = sanitizeQuestion({ type: 'open', text: '', imageId: 'missing' }, new Set());
    expect(typeof q).toBe('string');
  });
});
