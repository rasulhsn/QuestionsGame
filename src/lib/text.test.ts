import { describe, expect, it } from 'vitest';
import { normalizeAnswer, textMatches } from './text';

describe('Azerbaijani text normalization', () => {
  it('lowercases with Azerbaijani rules (I → ı, İ → i)', () => {
    expect(normalizeAnswer('İLHAM')).toBe('ilham');
    expect(normalizeAnswer('ISTI')).toBe('ıstı');
    expect(normalizeAnswer('BAKI')).toBe('bakı');
  });
  it('collapses whitespace and trims punctuation', () => {
    expect(normalizeAnswer('  Xəzər   dənizi. ')).toBe('xəzər dənizi');
  });
  it('maps look-alike schwa characters', () => {
    expect(normalizeAnswer('Gәncә')).toBe('gəncə');
    expect(normalizeAnswer('Gäncä')).toBe('gəncə');
  });
  it('matches accepted answers case-insensitively', () => {
    expect(textMatches('bakı', ['Bakı'])).toBe(true);
    expect(textMatches('baki', ['Bakı'])).toBe(false);
    expect(textMatches('baki', ['Bakı'], { ignoreDiacritics: true })).toBe(true);
    expect(textMatches('Şəki', ['şəki', 'Nuxa'])).toBe(true);
  });
  it('respects case sensitivity when requested', () => {
    expect(textMatches('bakı', ['Bakı'], { caseSensitive: true })).toBe(false);
  });
  it('never matches an empty response', () => {
    expect(textMatches('   ', ['', 'x'])).toBe(false);
  });
});
