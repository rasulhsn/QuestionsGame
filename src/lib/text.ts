// Azerbaijani-aware text normalization and comparison.

const DIACRITIC_MAP: Record<string, string> = {
  ə: 'e', Ə: 'e', ı: 'i', I: 'i', İ: 'i', ş: 's', Ş: 's', ç: 'c', Ç: 'c',
  ö: 'o', Ö: 'o', ü: 'u', Ü: 'u', ğ: 'g', Ğ: 'g',
};

export interface NormalizeOptions {
  caseSensitive?: boolean;
  ignoreDiacritics?: boolean;
}

export function normalizeAnswer(input: string, opts: NormalizeOptions = {}): string {
  let s = (input ?? '').normalize('NFC');
  // unify apostrophes, quotes and dashes
  s = s.replace(/[\u2018\u2019\u02BC\u0060\u00B4]/g, "'").replace(/[\u201C\u201D\u00AB\u00BB]/g, '"').replace(/[\u2013\u2014\u2212]/g, '-');
  // Azerbaijani schwa written with the look-alike "ä" or Cyrillic "ә" is common on some keyboards
  s = s.replace(/[äә]/g, 'ə').replace(/[ÄӘ]/g, 'Ə');
  s = s.replace(/\s+/g, ' ').trim();
  // strip surrounding punctuation
  s = s.replace(/^[\s.,;:!?"'()«»[\]-]+|[\s.,;:!?"'()«»[\]-]+$/g, '');
  if (!opts.caseSensitive) s = s.toLocaleLowerCase('az');
  if (opts.ignoreDiacritics) {
    s = Array.from(s, (ch) => DIACRITIC_MAP[ch] ?? ch).join('');
    if (!opts.caseSensitive) s = s.toLowerCase();
  }
  return s;
}

export function textMatches(response: string, accepted: string[], opts: NormalizeOptions = {}): boolean {
  const r = normalizeAnswer(response, opts);
  if (!r) return false;
  return accepted.some((a) => {
    const n = normalizeAnswer(a, opts);
    return n.length > 0 && n === r;
  });
}

/** Strip control characters and clamp length for untrusted text input. */
export function cleanText(value: unknown, max = 5000): string {
  if (typeof value !== 'string') return value == null ? '' : String(value).slice(0, max);
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, max);
}

export function parseList(value: string, sep: RegExp = /[,;\n]/): string[] {
  return value
    .split(sep)
    .map((s) => s.trim())
    .filter(Boolean);
}
