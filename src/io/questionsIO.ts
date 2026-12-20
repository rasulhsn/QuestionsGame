// Import/export of questions (JSON with schema versioning, Excel) — all in the browser.
import type { Collection, Difficulty, NoKeyMethod, Question, QuestionType } from '../types';
import { emptyQuestion, hasAnswerKey, questionSignature } from '../engine/question';
import { cleanText } from '../lib/text';
import { uid } from '../lib/id';
import { safeCell } from '../lib/sanitize';
import { blobToDataUrl, dataUrlToBlob, downloadBlob, downloadText, todayStamp } from '../lib/download';
import { db } from '../db/db';
import { safeWrite } from '../db/repo';
import { t } from '../i18n/az';
import { splitAccepted } from '../lib/numeric';

export const FORMAT = 'bilik-carxi';
export const FORMAT_VERSION = 1;
export const MAX_IMPORT_BYTES = 60 * 1024 * 1024;

const TYPES: QuestionType[] = ['single', 'multiple', 'truefalse', 'numeric', 'text', 'open', 'math'];
const DIFFS: Difficulty[] = ['easy', 'medium', 'hard', 'expert'];
const NOKEY: NoKeyMethod[] = ['manual', 'numeric', 'text', 'option', 'verbal'];
const IMAGE_RE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

export interface ExportedImage {
  id: string;
  type: string;
  dataUrl: string;
}

export interface Envelope<T> {
  format: typeof FORMAT;
  kind: 'questions' | 'backup' | 'session';
  version: number;
  exportedAt: string;
  data: T;
}

export function envelope<T>(kind: Envelope<T>['kind'], data: T): Envelope<T> {
  return { format: FORMAT, kind, version: FORMAT_VERSION, exportedAt: new Date().toISOString(), data };
}

export class ImportError extends Error {}

export function parseEnvelope(text: string, kind: Envelope<unknown>['kind']): Envelope<unknown> {
  let obj: unknown;
  try {
    obj = JSON.parse(text);
  } catch {
    throw new ImportError(t.io.badJson);
  }
  const e = obj as Partial<Envelope<unknown>>;
  if (!e || typeof e !== 'object' || e.format !== FORMAT || e.kind !== kind || !e.data) throw new ImportError(t.io.badSchema);
  if (typeof e.version !== 'number' || e.version > FORMAT_VERSION) throw new ImportError(t.io.newerVersion);
  return e as Envelope<unknown>;
}

// ───────── validation ─────────

function num(v: unknown, def: number | null): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.replace(',', '.')) : NaN;
  return Number.isFinite(n) ? n : def;
}

/** Turns untrusted input into a clean question, or returns an error message. */
export function sanitizeQuestion(raw: unknown, imageIds: Set<string>): Question | string {
  if (!raw || typeof raw !== 'object') return t.io.errMissingText;
  const r = raw as Record<string, unknown>;
  const type = r.type as QuestionType;
  if (!TYPES.includes(type)) return t.io.errBadType;
  const q = emptyQuestion(type);
  q.id = typeof r.id === 'string' && r.id.length <= 80 ? cleanText(r.id, 80) : uid();
  q.text = cleanText(r.text, 5000).trim();
  const imageId = typeof r.imageId === 'string' && imageIds.has(r.imageId) ? r.imageId : null;
  q.imageId = imageId;
  if (!q.text && !imageId) return t.io.errMissingText;
  if (type === 'single' || type === 'multiple') {
    if (!Array.isArray(r.options)) return t.io.errOptions;
    const opts = r.options
      .slice(0, 8)
      .map((o): Record<string, unknown> => (o && typeof o === 'object' ? (o as Record<string, unknown>) : { text: o }))
      .map((o) => ({ id: typeof o.id === 'string' ? cleanText(o.id, 80) : uid(), text: cleanText(o.text, 500).trim(), correct: o.correct === true }))
      .filter((o) => o.text);
    if (opts.length < 2) return t.io.errOptions;
    if (type === 'single' && opts.filter((o) => o.correct).length > 1) opts.forEach((o, i) => (o.correct = i === opts.findIndex((x) => x.correct)));
    const ids = new Set<string>();
    opts.forEach((o) => {
      if (ids.has(o.id)) o.id = uid();
      ids.add(o.id);
    });
    q.options = opts;
  }
  q.tfAnswer = r.tfAnswer === true ? true : r.tfAnswer === false ? false : null;
  q.numericAnswer = cleanText(r.numericAnswer ?? '', 200).trim();
  q.numericTolerance = Math.max(0, num(r.numericTolerance, 0) ?? 0);
  q.unit = cleanText(r.unit ?? '', 20);
  q.textAnswers = Array.isArray(r.textAnswers) ? r.textAnswers.map((a) => cleanText(a, 200).trim()).filter(Boolean).slice(0, 30) : [];
  q.caseSensitive = r.caseSensitive === true;
  q.ignoreDiacritics = r.ignoreDiacritics === true;
  q.mathAnswer = cleanText(r.mathAnswer ?? '', 500);
  q.noKeyMethod = NOKEY.includes(r.noKeyMethod as NoKeyMethod) ? (r.noKeyMethod as NoKeyMethod) : 'manual';
  q.partialScoring = r.partialScoring === true;
  const pts = num(r.points, null);
  q.points = pts !== null ? Math.max(0, Math.min(1000, Math.round(pts))) : null;
  const tl = num(r.timeLimit, null);
  q.timeLimit = tl !== null ? Math.max(0, Math.min(600, Math.round(tl))) : null;
  q.difficulty = DIFFS.includes(r.difficulty as Difficulty) ? (r.difficulty as Difficulty) : null;
  q.subject = cleanText(r.subject ?? '', 60);
  q.grade = cleanText(r.grade ?? '', 20);
  q.category = cleanText(r.category ?? '', 60);
  q.tags = Array.isArray(r.tags) ? r.tags.map((x) => cleanText(x, 40).trim()).filter(Boolean).slice(0, 20) : [];
  q.explanation = cleanText(r.explanation ?? '', 3000);
  q.hint = cleanText(r.hint ?? '', 1000);
  q.collectionIds = Array.isArray(r.collectionIds) ? r.collectionIds.filter((x): x is string => typeof x === 'string').map((x) => cleanText(x, 80)) : [];
  q.isDemo = r.isDemo === true;
  q.createdAt = num(r.createdAt, Date.now()) ?? Date.now();
  q.updatedAt = num(r.updatedAt, Date.now()) ?? Date.now();
  return q;
}

export function sanitizeCollection(raw: unknown): Collection | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || typeof r.name !== 'string' || !r.name.trim()) return null;
  return {
    id: cleanText(r.id, 80),
    name: cleanText(r.name, 80).trim(),
    description: cleanText(r.description ?? '', 300),
    color: typeof r.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(r.color) ? r.color : '#7955FF',
    isDemo: r.isDemo === true,
    createdAt: num(r.createdAt, Date.now()) ?? Date.now(),
    updatedAt: num(r.updatedAt, Date.now()) ?? Date.now(),
  };
}

export function sanitizeImages(raw: unknown): ExportedImage[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((i): i is ExportedImage => !!i && typeof i === 'object' && typeof (i as ExportedImage).id === 'string' && typeof (i as ExportedImage).dataUrl === 'string')
    .filter((i) => IMAGE_RE.test(i.dataUrl) && i.dataUrl.length < 14_000_000)
    .map((i) => ({ id: cleanText(i.id, 80), type: i.dataUrl.slice(5, i.dataUrl.indexOf(';')), dataUrl: i.dataUrl }));
}

export async function exportImages(ids: string[]): Promise<ExportedImage[]> {
  const out: ExportedImage[] = [];
  for (const id of [...new Set(ids)]) {
    const img = await db.images.get(id);
    if (img) out.push({ id, type: img.type, dataUrl: await blobToDataUrl(img.blob) });
  }
  return out;
}

export async function importImages(images: ExportedImage[]): Promise<void> {
  for (const i of images) {
    const blob = await dataUrlToBlob(i.dataUrl);
    const bmp = await createImageBitmap(blob).catch(() => null);
    await db.images.put({ id: i.id, blob, type: blob.type, width: bmp?.width ?? 0, height: bmp?.height ?? 0, size: blob.size, createdAt: Date.now() });
    bmp?.close?.();
  }
}

// ───────── JSON ─────────

export interface QuestionsPayload {
  questions: Question[];
  collections: Collection[];
  images: ExportedImage[];
}

export async function exportQuestionsJson(questions: Question[]): Promise<void> {
  const colIds = new Set(questions.flatMap((q) => q.collectionIds));
  const collections = (await db.collections.toArray()).filter((c) => colIds.has(c.id));
  const images = await exportImages(questions.map((q) => q.imageId).filter((x): x is string => !!x));
  const payload: QuestionsPayload = { questions, collections, images };
  downloadText(JSON.stringify(envelope('questions', payload), null, 1), `${t.io.questionsFile(todayStamp())}.json`);
}

export interface ImportPreview {
  fresh: Question[];
  duplicates: Question[];
  errors: string[];
  collections: Collection[];
  images: ExportedImage[];
}

async function classify(questions: Question[]): Promise<{ fresh: Question[]; duplicates: Question[] }> {
  const existing = await db.questions.toArray();
  const ids = new Set(existing.map((q) => q.id));
  const sigs = new Set(existing.map(questionSignature));
  const fresh: Question[] = [];
  const duplicates: Question[] = [];
  const seen = new Set<string>();
  questions.forEach((q) => {
    const sig = questionSignature(q);
    if (ids.has(q.id) || sigs.has(sig) || seen.has(sig)) duplicates.push(q);
    else fresh.push(q);
    seen.add(sig);
  });
  return { fresh, duplicates };
}

export async function previewQuestionsJson(text: string): Promise<ImportPreview> {
  const env = parseEnvelope(text, 'questions');
  const data = env.data as Partial<QuestionsPayload>;
  if (!Array.isArray(data.questions)) throw new ImportError(t.io.badSchema);
  const images = sanitizeImages(data.images);
  const imageIds = new Set(images.map((i) => i.id));
  const errors: string[] = [];
  const qs: Question[] = [];
  data.questions.forEach((raw, i) => {
    const r = sanitizeQuestion(raw, imageIds);
    if (typeof r === 'string') errors.push(t.io.rowError(i + 1, r));
    else qs.push(r);
  });
  const collections = (Array.isArray(data.collections) ? data.collections : []).map(sanitizeCollection).filter((c): c is Collection => !!c);
  return { ...(await classify(qs)), errors, collections, images };
}

/** Applies an import. `replace` removes personal questions first (demo data is kept). */
export async function applyQuestionImport(p: ImportPreview, mode: 'merge' | 'replace'): Promise<number> {
  const toAdd = mode === 'replace' ? [...p.fresh, ...p.duplicates] : p.fresh;
  const usedImages = new Set(toAdd.map((q) => q.imageId).filter(Boolean));
  await safeWrite(async () => {
    await importImages(p.images.filter((i) => usedImages.has(i.id)));
    await db.transaction('rw', db.questions, db.collections, async () => {
      if (mode === 'replace') await db.questions.filter((q) => !q.isDemo).delete();
      const known = new Set((await db.collections.toArray()).map((c) => c.id));
      await db.collections.bulkPut(p.collections.filter((c) => !known.has(c.id)));
      const now = Date.now();
      await db.questions.bulkPut(toAdd.map((q) => ({ ...q, isDemo: false, id: mode === 'merge' ? q.id : q.id, updatedAt: now })));
    });
  });
  return toAdd.length;
}

// ───────── Excel ─────────

const TYPE_ALIASES: Record<string, QuestionType> = {};
Object.entries(t.io.excelTypeNames).forEach(([k, v]) => (TYPE_ALIASES[v.toLocaleLowerCase('az')] = k as QuestionType));
Object.entries(t.qtype).forEach(([k, v]) => k !== 'image' && (TYPE_ALIASES[v.toLocaleLowerCase('az')] = k as QuestionType));
TYPES.forEach((k) => (TYPE_ALIASES[k] = k));
Object.assign(TYPE_ALIASES, { 'çoxseçimli': 'multiple', 'test': 'single', 'doğru-yanlış': 'truefalse', 'rəqəm': 'numeric', 'ədəd': 'numeric', 'şifahi': 'open' });

const DIFF_ALIASES: Record<string, Difficulty> = { asan: 'easy', orta: 'medium', çətin: 'hard', ekspert: 'expert', easy: 'easy', medium: 'medium', hard: 'hard', expert: 'expert' };

function cell(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return String(v).replace('.', ',');
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return cleanText(String(v), 5000).trim();
}

function rowToQuestion(row: unknown[]): Question | string {
  const [text, typeRaw, ...rest] = row.map(cell);
  const opts = rest.slice(0, 8);
  const [answer, points, time, diff, subject, grade, category, tags, hint, explanation] = rest.slice(8);
  if (!text) return t.io.errMissingText;
  const type = TYPE_ALIASES[(typeRaw || (opts.some(Boolean) ? 'single' : 'open')).toLocaleLowerCase('az')];
  if (!type) return t.io.errBadType;
  const q = emptyQuestion(type);
  q.text = text;
  if (type === 'single' || type === 'multiple') {
    const filled = opts.map((o, i) => ({ o, i })).filter((x) => x.o);
    if (filled.length < 2) return t.io.errOptions;
    const letters = answer
      .toLocaleUpperCase('az')
      .split(/[,;\s]+/)
      .filter(Boolean);
    q.options = filled.map(({ o, i }) => ({ id: uid(), text: o, correct: letters.includes('ABCDEFGH'[i]) || (!!answer && answer.toLocaleLowerCase('az') === o.toLocaleLowerCase('az')) }));
    if (type === 'single' && q.options.filter((o) => o.correct).length > 1) return t.io.errOptions;
  } else if (type === 'truefalse') {
    const a = answer.toLocaleLowerCase('az');
    q.tfAnswer = ['doğru', 'd', 'true', 'bəli', '1'].includes(a) ? true : ['yanlış', 'y', 'false', 'xeyr', '0'].includes(a) ? false : null;
  } else if (type === 'numeric') {
    q.numericAnswer = answer;
    if (answer && !splitAccepted(answer).length) return t.io.errNumeric;
  } else if (type === 'text') {
    q.textAnswers = answer ? answer.split(';').map((s) => s.trim()).filter(Boolean) : [];
  } else if (type === 'math') {
    q.mathAnswer = answer.replace(/^\$|\$$/g, '');
  }
  const p = Number(points.replace(',', '.'));
  q.points = points && Number.isFinite(p) ? Math.max(0, Math.round(p)) : null;
  const tl = Number(time.replace(',', '.'));
  q.timeLimit = time && Number.isFinite(tl) ? Math.max(0, Math.round(tl)) : null;
  q.difficulty = DIFF_ALIASES[diff.toLocaleLowerCase('az')] ?? null;
  q.subject = subject.slice(0, 60);
  q.grade = grade.slice(0, 20);
  q.category = category.slice(0, 60);
  q.tags = tags ? tags.split(/[,;]/).map((s) => s.trim()).filter(Boolean) : [];
  q.hint = hint;
  q.explanation = explanation;
  return q;
}

export async function previewQuestionsExcel(file: File): Promise<ImportPreview> {
  const { readSheet } = await import('read-excel-file/browser');
  let rows: unknown[][];
  try {
    rows = (await readSheet(file)) as unknown[][];
  } catch {
    throw new ImportError(t.io.readError);
  }
  const header = (rows[0] ?? []).map(cell).map((h) => h.toLocaleLowerCase('az'));
  const body = header[0] === t.io.excelHeaders[0].toLocaleLowerCase('az') || header.includes('sual') ? rows.slice(1) : rows;
  const errors: string[] = [];
  const qs: Question[] = [];
  body.forEach((row, i) => {
    if (!row.some((c) => c !== null && c !== '')) return;
    const r = rowToQuestion(row);
    if (typeof r === 'string') errors.push(t.io.rowError(i + 2, r));
    else qs.push(r);
  });
  return { ...(await classify(qs)), errors, collections: [], images: [] };
}

function answerForExcel(q: Question): string {
  if (!hasAnswerKey(q)) return '';
  switch (q.type) {
    case 'single':
    case 'multiple':
      return q.options.map((o, i) => (o.correct ? 'ABCDEFGH'[i] : '')).filter(Boolean).join(',');
    case 'truefalse':
      return q.tfAnswer ? t.tf.true : t.tf.false;
    case 'numeric':
      return q.numericAnswer;
    case 'text':
      return q.textAnswers.join('; ');
    case 'math':
      return q.mathAnswer;
    default:
      return '';
  }
}

export async function exportQuestionsExcel(questions: Question[], fileName = `${t.io.questionsFile(todayStamp())}.xlsx`): Promise<void> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const header = t.io.excelHeaders.map((h) => ({ value: h, fontWeight: 'bold' as const }));
  const rows = questions.map((q) => {
    const opts = Array.from({ length: 8 }, (_, i) => safeCell(q.options[i]?.text ?? ''));
    return [
      safeCell(q.text),
      t.io.excelTypeNames[q.type],
      ...opts,
      safeCell(answerForExcel(q)),
      q.points ?? null,
      q.timeLimit ?? null,
      q.difficulty ? t.difficulty[q.difficulty] : '',
      safeCell(q.subject),
      safeCell(q.grade),
      safeCell(q.category),
      safeCell(q.tags.join(', ')),
      safeCell(q.hint),
      safeCell(q.explanation),
    ];
  });
  const guide = t.io.guideRows.map((r) => [r]);
  const blob = await writeXlsxFile([
    { sheet: t.io.sheetQuestions, data: [header, ...rows], columns: [{ width: 50 }, { width: 16 }, ...Array(8).fill({ width: 14 }), { width: 16 }, { width: 8 }, { width: 10 }, { width: 10 }, { width: 14 }, { width: 8 }, { width: 16 }, { width: 16 }, { width: 30 }, { width: 40 }] },
    { sheet: t.io.sheetGuide, data: guide, columns: [{ width: 100 }] },
  ]).toBlob();
  downloadBlob(blob, fileName);
}

export async function downloadExcelTemplate(): Promise<void> {
  const sample = [
    (() => {
      const q = emptyQuestion('single');
      q.text = '12 × 8 neçədir?';
      q.options = ['86', '92', '96', '108'].map((text, i) => ({ id: uid(), text, correct: i === 2 }));
      q.difficulty = 'easy';
      q.subject = 'Riyaziyyat';
      q.category = 'Vurma';
      return q;
    })(),
    (() => {
      const q = emptyQuestion('numeric');
      q.text = '200 ədədinin 25%-i neçədir?';
      q.numericAnswer = '50';
      q.category = 'Faizlər';
      return q;
    })(),
    (() => {
      const q = emptyQuestion('truefalse');
      q.text = 'Kvadratın bütün tərəfləri bərabərdir.';
      q.tfAnswer = true;
      return q;
    })(),
    (() => {
      const q = emptyQuestion('open');
      q.text = 'Pifaqor teoremini izah edin.';
      return q;
    })(),
  ];
  await exportQuestionsExcel(sample, t.io.templateFile);
}
