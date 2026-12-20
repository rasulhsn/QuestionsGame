import { db, isQuotaError } from './db';
import type { Collection, ParticipantGroup, Question, Session, StoredImage } from '../types';
import { uid } from '../lib/id';
import { t } from '../i18n/az';
import { notify } from '../store/ui';
import { normalizeQuestion } from '../engine/question';

export class StorageError extends Error {}

/** Runs a write and reports storage problems in Azerbaijani. */
export async function safeWrite<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    console.error(e);
    notify(isQuotaError(e) ? t.errors.quota : t.errors.storage, 'error');
    throw new StorageError(String(e));
  }
}

// ── questions ──
export const questionsRepo = {
  save: (q: Question) => safeWrite(() => db.questions.put({ ...normalizeQuestion(q), updatedAt: Date.now() })),
  saveMany: (qs: Question[]) => safeWrite(() => db.questions.bulkPut(qs)),
  remove: (ids: string[]) =>
    safeWrite(async () => {
      const qs = await db.questions.bulkGet(ids);
      const imageIds = qs.map((q) => q?.imageId).filter((x): x is string => !!x);
      await db.transaction('rw', db.questions, db.images, async () => {
        await db.questions.bulkDelete(ids);
        for (const img of imageIds) {
          const still = await db.questions.filter((q) => q.imageId === img).count();
          if (!still) await db.images.delete(img);
        }
      });
    }),
  duplicate: async (q: Question, suffix = '') => {
    const now = Date.now();
    const copy: Question = { ...structuredClone(q), id: uid(), text: q.text + suffix, isDemo: false, createdAt: now, updatedAt: now };
    copy.options = copy.options.map((o) => ({ ...o, id: uid() }));
    await questionsRepo.save(copy);
    return copy;
  },
  setCollection: (ids: string[], collectionId: string, add: boolean) =>
    safeWrite(() =>
      db.transaction('rw', db.questions, async () => {
        const qs = (await db.questions.bulkGet(ids)).filter((q): q is Question => !!q);
        qs.forEach((q) => {
          const set = new Set(q.collectionIds);
          if (add) set.add(collectionId);
          else set.delete(collectionId);
          q.collectionIds = [...set];
          q.updatedAt = Date.now();
        });
        await db.questions.bulkPut(qs);
      }),
    ),
};

// ── collections ──
export const collectionsRepo = {
  save: (c: Collection) => safeWrite(() => db.collections.put({ ...c, updatedAt: Date.now() })),
  remove: (id: string) =>
    safeWrite(() =>
      db.transaction('rw', db.collections, db.questions, async () => {
        await db.collections.delete(id);
        const qs = await db.questions.where('collectionIds').equals(id).toArray();
        qs.forEach((q) => (q.collectionIds = q.collectionIds.filter((x) => x !== id)));
        await db.questions.bulkPut(qs);
      }),
    ),
  create: async (name: string, description = '', color = '#7955FF') => {
    const now = Date.now();
    const c: Collection = { id: uid(), name: name.trim(), description, color, createdAt: now, updatedAt: now };
    await collectionsRepo.save(c);
    return c;
  },
};

// ── participant groups ──
export const groupsRepo = {
  save: (g: ParticipantGroup) => safeWrite(() => db.groups.put({ ...g, updatedAt: Date.now() })),
  remove: (id: string) => safeWrite(() => db.groups.delete(id)),
};

// ── sessions ──
let writeChain: Promise<unknown> = Promise.resolve();

export const sessionsRepo = {
  /** Serialized writes so rapid actions are persisted in order. */
  save: (s: Session) => {
    const run = () => safeWrite(() => db.sessions.put(s));
    const p = writeChain.then(run, run);
    writeChain = p.catch(() => undefined);
    return p;
  },
  get: (id: string) => db.sessions.get(id),
  remove: (id: string) => safeWrite(() => db.sessions.delete(id)),
  flush: () => writeChain,
};

// ── images ──
const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return t.editor.imageBadType;
  if (file.size > MAX_IMAGE_BYTES) return t.editor.imageTooBig;
  return null;
}

/** Downscales large images locally and stores them in IndexedDB. */
export async function storeImage(file: Blob, maxSide = 1600): Promise<StoredImage> {
  const bitmap = await createImageBitmap(file);
  let { width, height } = bitmap;
  const scale = Math.min(1, maxSide / Math.max(width, height));
  let blob: Blob = file;
  if (scale < 1 || (file.size > 600_000 && file.type !== 'image/gif')) {
    width = Math.round(width * scale);
    height = Math.round(height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    blob = await new Promise<Blob>((res, rej) =>
      canvas.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/webp', 0.86),
    );
    if (blob.type !== 'image/webp') {
      blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', 0.86));
    }
  }
  bitmap.close?.();
  const img: StoredImage = { id: uid(), blob, type: blob.type, width, height, size: blob.size, createdAt: Date.now() };
  await safeWrite(() => db.images.put(img));
  return img;
}

// ── meta ──
export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  try {
    const row = await db.meta.get(key);
    return (row?.value as T) ?? fallback;
  } catch {
    return fallback;
  }
}

export function setMeta(key: string, value: unknown) {
  return safeWrite(() => db.meta.put({ key, value }));
}
