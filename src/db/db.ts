import Dexie, { type Table } from 'dexie';
import type { Collection, ParticipantGroup, Question, Session, StoredImage } from '../types';

export interface MetaRow {
  key: string;
  value: unknown;
}

export class BilikDB extends Dexie {
  questions!: Table<Question, string>;
  collections!: Table<Collection, string>;
  groups!: Table<ParticipantGroup, string>;
  sessions!: Table<Session, string>;
  images!: Table<StoredImage, string>;
  meta!: Table<MetaRow, string>;

  constructor(name = 'bilik-carxi') {
    super(name);
    this.version(1).stores({
      questions: 'id, type, updatedAt, *collectionIds',
      collections: 'id, name, updatedAt',
      groups: 'id, name, updatedAt',
      sessions: 'id, status, updatedAt',
      images: 'id',
      meta: 'key',
    });
  }
}

export const db = new BilikDB();

export function isQuotaError(e: unknown): boolean {
  const err = e as { name?: string; inner?: { name?: string } } | null;
  return !!err && (err.name === 'QuotaExceededError' || err.inner?.name === 'QuotaExceededError');
}
