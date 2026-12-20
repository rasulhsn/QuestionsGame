// Parsing and comparison of numeric answers. Never uses eval().

/**
 * Parses integers, negatives, decimals with comma or period, fractions (3/4),
 * mixed numbers (1 1/2) and numbers followed by a unit (120 sm, 45°, 25%).
 */
export function parseNumeric(raw: string): number | null {
  if (raw == null) return null;
  let s = String(raw).normalize('NFKC').trim();
  if (!s) return null;
  s = s.replace(/[\u2212\u2013\u2014]/g, '-').replace(/\u00A0|\u202F/g, ' ');
  // strip trailing unit or symbols (letters, °, %, ²)
  // "x = 27" → "27"
  s = s.replace(/^\p{L}\s*=\s*/u, '');
  s = s.replace(/\s*[%°'"\p{L}²³µ]+\.?$/u, '');
  s = s.trim();
  if (!s) return null;

  // mixed number: "-1 1/2"
  const mixed = s.match(/^([+-]?)(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixed) {
    const [, sign, whole, num, den] = mixed;
    const d = Number(den);
    if (d === 0) return null;
    const v = Number(whole) + Number(num) / d;
    return sign === '-' ? -v : v;
  }
  // fraction: "3/4", "-3/4", "1,5/3"
  const frac = s.match(/^([+-]?\d+(?:[.,]\d+)?)\s*\/\s*([+-]?\d+(?:[.,]\d+)?)$/);
  if (frac) {
    const n = Number(frac[1].replace(',', '.'));
    const d = Number(frac[2].replace(',', '.'));
    if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0) return null;
    return n / d;
  }
  // thousands separators with spaces: "1 000 000"
  if (/^[+-]?\d{1,3}( \d{3})+([.,]\d+)?$/.test(s)) s = s.replace(/ /g, '');
  // plain number with comma or period decimal separator
  if (/^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/.test(s)) {
    const v = Number(s.replace(',', '.'));
    return Number.isFinite(v) ? v : null;
  }
  return null;
}

export function splitAccepted(answer: string): string[] {
  return (answer ?? '')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function isValidNumericKey(answer: string): boolean {
  const parts = splitAccepted(answer);
  return parts.length > 0 && parts.every((p) => parseNumeric(p) !== null);
}

export function numericMatches(response: string, answer: string, tolerance = 0): boolean {
  const r = parseNumeric(response);
  if (r === null) return false;
  const tol = Math.max(0, Number.isFinite(tolerance) ? tolerance : 0);
  return splitAccepted(answer).some((a) => {
    const v = parseNumeric(a);
    if (v === null) return false;
    const eps = Math.max(tol, 1e-9 * Math.max(1, Math.abs(v)));
    return Math.abs(r - v) <= eps;
  });
}
