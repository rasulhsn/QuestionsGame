// Protection against spreadsheet formula injection in exported files.
export function safeCell(value: unknown): string | number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const s = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) return `'${s}`;
  return s;
}

export function csvEscape(value: unknown): string {
  const v = safeCell(value);
  const s = String(v);
  return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: unknown[][]): string {
  return '\uFEFF' + rows.map((r) => r.map(csvEscape).join(',')).join('\r\n');
}

export function slugify(s: string): string {
  const map: Record<string, string> = { ə: 'e', ı: 'i', ş: 's', ç: 'c', ö: 'o', ü: 'u', ğ: 'g', İ: 'i' };
  return (
    s
      .toLocaleLowerCase('az')
      .replace(/[əışçöüğİ]/g, (c) => map[c] ?? c)
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'bilik-carxi'
  );
}
