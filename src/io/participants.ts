import { t } from '../i18n/az';
import { cleanText } from '../lib/text';

const MAX_FILE = 5 * 1024 * 1024;

function stripHeader(names: string[]): string[] {
  if (!names.length) return names;
  const first = names[0].toLocaleLowerCase('az').trim();
  return t.io.participantsHeaderNames.includes(first) ? names.slice(1) : names;
}

export function parseNameList(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => cleanText(l, 80).replace(/^\s*\d+[.)]\s*/, '').trim())
    .filter(Boolean);
}

function parseCsv(text: string): string[] {
  return text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line) => {
      const first = line.match(/^\s*"((?:[^"]|"")*)"|^([^,;\t]*)/);
      return cleanText((first?.[1] ?? first?.[2] ?? '').replace(/""/g, '"'), 80).trim();
    })
    .filter(Boolean);
}

export async function readParticipantFile(file: File): Promise<string[]> {
  if (file.size > MAX_FILE) throw new Error(t.io.fileTooBig(5));
  const name = file.name.toLowerCase();
  if (name.endsWith('.csv') || name.endsWith('.txt')) return stripHeader(parseCsv(await file.text()));
  if (name.endsWith('.xlsx')) {
    const { readSheet } = await import('read-excel-file/browser');
    const rows = await readSheet(file);
    const names = rows.map((r) => cleanText(r[0] == null ? '' : String(r[0]), 80).trim()).filter(Boolean);
    return stripHeader(names);
  }
  throw new Error(t.io.badType);
}
