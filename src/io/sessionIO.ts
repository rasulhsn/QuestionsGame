import type { Session } from '../types';
import { envelope, exportImages, importImages, parseEnvelope, sanitizeImages, ImportError, type ExportedImage } from './questionsIO';
import { repairSession } from '../db/validate';
import { downloadText } from '../lib/download';
import { slugify } from '../lib/sanitize';
import { db } from '../db/db';
import { safeWrite } from '../db/repo';
import { uid } from '../lib/id';
import { t } from '../i18n/az';

export async function exportSession(s: Session): Promise<void> {
  const images = await exportImages(s.questions.map((q) => q.imageId).filter((x): x is string => !!x));
  downloadText(JSON.stringify(envelope('session', { session: { ...s, undo: [] }, images })), slugify(s.name) + '-oyun.json');
}

export async function importSession(text: string): Promise<Session> {
  const env = parseEnvelope(text, 'session');
  const d = env.data as { session?: unknown; images?: unknown };
  const s = repairSession(d.session);
  if (!s) throw new ImportError(t.io.badSchema);
  const images: ExportedImage[] = sanitizeImages(d.images);
  const exists = await db.sessions.get(s.id);
  const session: Session = { ...s, id: exists ? uid() : s.id, isDemo: false, updatedAt: Date.now() };
  await safeWrite(async () => {
    await importImages(images);
    await db.sessions.put(session);
  });
  return session;
}
