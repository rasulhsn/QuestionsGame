import type { Collection, ParticipantGroup, Question, Session } from '../types';
import { db } from '../db/db';
import { safeWrite } from '../db/repo';
import { repairSession } from '../db/validate';
import { envelope, exportImages, importImages, parseEnvelope, sanitizeCollection, sanitizeImages, sanitizeQuestion, ImportError, type ExportedImage } from './questionsIO';
import { downloadText, todayStamp } from '../lib/download';
import { cleanText } from '../lib/text';
import { usePrefs } from '../store/prefs';
import { t } from '../i18n/az';
import { colorFor } from '../lib/colors';

export interface BackupData {
  questions: Question[];
  collections: Collection[];
  groups: ParticipantGroup[];
  sessions: Session[];
  images: ExportedImage[];
}

export async function exportBackup(): Promise<void> {
  const [questions, collections, groups, sessions, imgs] = await Promise.all([
    db.questions.toArray(),
    db.collections.toArray(),
    db.groups.toArray(),
    db.sessions.toArray(),
    db.images.toArray(),
  ]);
  const images = await exportImages(imgs.map((i) => i.id));
  const data: BackupData = { questions, collections, groups, sessions, images };
  downloadText(JSON.stringify(envelope('backup', data)), t.io.backupFile(todayStamp()));
  usePrefs.getState().set({ lastBackupAt: Date.now() });
}

export function sanitizeGroup(raw: unknown): ParticipantGroup | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !Array.isArray(r.participants)) return null;
  const participants = r.participants
    .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object' && typeof (p as { id?: unknown }).id === 'string')
    .slice(0, 200)
    .map((p, i) => ({
      id: cleanText(p.id, 80),
      name: cleanText(p.name, 80).trim() || t.common.unnamed,
      avatar: Number.isInteger(p.avatar) ? (p.avatar as number) : i,
      color: typeof p.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(p.color) ? p.color : colorFor(i),
      absent: p.absent === true,
    }));
  const ids = new Set(participants.map((p) => p.id));
  const teams = (Array.isArray(r.teams) ? r.teams : [])
    .filter((tm): tm is Record<string, unknown> => !!tm && typeof tm === 'object')
    .map((tm, i) => ({
      id: typeof tm.id === 'string' ? cleanText(tm.id, 80) : `team-${i}`,
      name: cleanText(tm.name, 60) || `${t.game.team} ${i + 1}`,
      color: typeof tm.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(tm.color) ? tm.color : colorFor(i),
      memberIds: Array.isArray(tm.memberIds) ? tm.memberIds.filter((m): m is string => typeof m === 'string' && ids.has(m)) : [],
    }));
  return {
    id: cleanText(r.id, 80),
    name: cleanText(r.name, 80).trim() || t.common.unnamed,
    participants,
    teams,
    isDemo: r.isDemo === true,
    createdAt: Number(r.createdAt) || Date.now(),
    updatedAt: Number(r.updatedAt) || Date.now(),
  };
}

export interface BackupPreview {
  data: BackupData;
  errors: string[];
}

export function previewBackup(text: string): BackupPreview {
  const env = parseEnvelope(text, 'backup');
  const d = env.data as Partial<Record<keyof BackupData, unknown>>;
  if (!Array.isArray(d.questions) || !Array.isArray(d.sessions)) throw new ImportError(t.io.badSchema);
  const images = sanitizeImages(d.images);
  const imageIds = new Set(images.map((i) => i.id));
  const errors: string[] = [];
  const questions: Question[] = [];
  d.questions.forEach((raw, i) => {
    const q = sanitizeQuestion(raw, imageIds);
    if (typeof q === 'string') errors.push(t.io.rowError(i + 1, q));
    else questions.push(q);
  });
  const sessions = d.sessions.map(repairSession).filter((s): s is Session => !!s);
  return {
    data: {
      questions,
      collections: (Array.isArray(d.collections) ? d.collections : []).map(sanitizeCollection).filter((c): c is Collection => !!c),
      groups: (Array.isArray(d.groups) ? d.groups : []).map(sanitizeGroup).filter((g): g is ParticipantGroup => !!g),
      sessions,
      images,
    },
    errors,
  };
}

export async function restoreBackup(data: BackupData, mode: 'merge' | 'replace'): Promise<void> {
  await safeWrite(async () => {
    if (mode === 'replace') {
      await db.transaction('rw', [db.questions, db.collections, db.groups, db.sessions, db.images], async () => {
        await Promise.all([db.questions.clear(), db.collections.clear(), db.groups.clear(), db.sessions.clear(), db.images.clear()]);
      });
    }
    await importImages(data.images);
    await db.transaction('rw', [db.questions, db.collections, db.groups, db.sessions], async () => {
      await db.collections.bulkPut(data.collections);
      await db.groups.bulkPut(data.groups);
      await db.questions.bulkPut(data.questions);
      await db.sessions.bulkPut(data.sessions);
    });
  });
}

export async function clearAllData(): Promise<void> {
  await safeWrite(() =>
    db.transaction('rw', [db.questions, db.collections, db.groups, db.sessions, db.images, db.meta], async () => {
      await Promise.all([db.questions.clear(), db.collections.clear(), db.groups.clear(), db.sessions.clear(), db.images.clear(), db.meta.clear()]);
    }),
  );
}
