import { useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Archive, ArchiveRestore, Copy, Download, FileUp, Gamepad2, MoreVertical, Pencil, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { Session } from '../types';
import { db } from '../db/db';
import { sessionsRepo } from '../db/repo';
import { openSession, replaySession, sessionStatus } from '../services/actions';
import { exportSession, importSession } from '../io/sessionIO';
import { ImportError } from '../io/questionsIO';
import { resetForReplay } from '../engine/game';
import { navigate, routes } from '../store/router';
import { confirmDialog, notify, promptDialog } from '../store/ui';
import { uid } from '../lib/id';
import { t, formatDate } from '../i18n/az';
import { Badge, Button, EmptyState, IconButton, Panel, SectionTitle, Spinner, cx } from '../components/ui';
import { Avatar } from '../components/Avatar';

const MAX_SESSION_FILE = 50 * 1024 * 1024;

export default function SessionsPage() {
  const sessions = useLiveQuery(() => db.sessions.orderBy('updatedAt').reverse().toArray(), []);
  const [showArchived, setShowArchived] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!sessions) return <Spinner />;
  const active = sessions.filter((s) => s.status === 'active' && !s.archived);
  const drafts = sessions.filter((s) => s.status === 'draft' && !s.archived);
  const archived = sessions.filter((s) => s.archived);

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    if (!/\.json$/i.test(file.name)) return notify(t.io.badType, 'error');
    if (file.size > MAX_SESSION_FILE) return notify(t.io.fileTooBig(50), 'error');
    try {
      const s = await importSession(await file.text());
      notify(t.sessions.imported, 'success');
      if (s.archived) setShowArchived(true);
    } catch (e) {
      notify(e instanceof ImportError ? e.message : t.io.readError, 'error');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <SectionTitle
        title={t.sessions.title}
        subtitle={t.sessions.subtitle}
        actions={
          <>
            <Button icon={<FileUp className="size-5" />} onClick={() => fileRef.current?.click()}>
              {t.sessions.importSession}
            </Button>
            <Button variant="primary" icon={<Plus className="size-5" />} onClick={() => navigate(routes.newGame)}>
              {t.terms.newGame}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                void onImport(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </>
        }
      />

      <Group title={t.sessions.active} empty={t.sessions.empty} list={active} />
      <Group title={t.sessions.drafts} empty={t.sessions.emptyDrafts} list={drafts} />

      <div>
        <Button variant="ghost" icon={<Archive className="size-5" />} onClick={() => setShowArchived((v) => !v)}>
          {showArchived ? t.sessions.hideArchived : t.sessions.showArchived} ({archived.length})
        </Button>
      </div>
      {showArchived && <Group title={t.sessions.archived} empty={t.sessions.emptyArchived} list={archived} />}
    </div>
  );
}

function Group({ title, empty, list }: { title: string; empty: string; list: Session[] }) {
  return (
    <section aria-label={title}>
      <h2 className="mb-3 font-display text-xl font-extrabold">
        {title} <span className="text-muted">({list.length})</span>
      </h2>
      {list.length === 0 ? (
        <Panel className="p-2">
          <EmptyState icon={<Gamepad2 className="size-7" />} title={empty} />
        </Panel>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((s) => (
            <SessionCard key={s.id} s={s} />
          ))}
        </ul>
      )}
    </section>
  );
}

function SessionCard({ s }: { s: Session }) {
  const [menu, setMenu] = useState(false);
  const st = sessionStatus(s);
  const draftCount = s.draft?.roster.length ?? 0;
  const people = s.status === 'draft' ? (s.draft?.roster ?? []) : s.participants;

  const rename = async () => {
    const name = await promptDialog({ title: t.sessions.rename, label: t.sessions.newName, initial: s.name });
    if (name?.trim()) await sessionsRepo.save({ ...s, name: name.trim().slice(0, 120), updatedAt: Date.now() });
  };
  const duplicate = async () => {
    const copy: Session = { ...structuredClone(s), id: uid(), name: `${s.name} ${t.sessions.copySuffix}`, createdAt: Date.now(), updatedAt: Date.now(), archived: false, isDemo: false };
    await sessionsRepo.save(s.status === 'draft' ? copy : resetForReplay(copy));
    notify(t.sessions.duplicated, 'success');
  };
  const reset = async () => {
    const ok = await confirmDialog({ title: t.sessions.resetReplay, message: t.sessions.resetConfirm, confirmLabel: t.sessions.resetReplay });
    if (!ok) return;
    const fresh = await replaySession(s);
    navigate(routes.game(fresh.id));
  };
  const toggleArchive = async () => {
    await sessionsRepo.save({ ...s, archived: !s.archived, updatedAt: Date.now() });
    notify(s.archived ? t.sessions.unarchivedToast : t.sessions.archivedToast, 'success');
  };
  const remove = async () => {
    const ok = await confirmDialog({ title: t.sessions.delete, message: t.sessions.deleteConfirm(s.name), danger: true, confirmLabel: t.common.delete });
    if (!ok) return;
    await sessionsRepo.remove(s.id);
    notify(t.sessions.deleted, 'success');
  };

  return (
    <li className="glass relative flex flex-col gap-3 rounded-3xl p-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg font-extrabold">{s.name}</p>
          <p className="truncate text-sm text-muted">
            {t.modes[s.mode]}
            {s.className ? ` · ${s.className}` : ''}
          </p>
        </div>
        <Badge color={st.color}>{st.label}</Badge>
        <IconButton label={t.common.more} icon={<MoreVertical className="size-5" />} size="sm" onClick={() => setMenu((v) => !v)} aria-expanded={menu} />
      </div>
      <div className="flex items-center gap-3 text-sm text-muted">
        <div className="flex -space-x-2">
          {people.slice(0, 6).map((p) => (
            <Avatar key={p.id} index={p.avatar} color={p.color} size={26} name={p.name} />
          ))}
        </div>
        <span>
          {s.status === 'draft' ? draftCount : s.participants.length} {t.common.participant.toLowerCase()}
        </span>
        {s.status === 'active' && s.mode !== 'challenge' && <span className="ml-auto">{t.sessions.progress(Math.min(s.game.round, s.rules.rounds), s.rules.rounds)}</span>}
      </div>
      <p className="text-xs text-faint">
        {t.sessions.lastPlayed}: {formatDate(s.updatedAt)}
      </p>
      <Button variant={s.status === 'draft' ? 'soft' : 'primary'} icon={<Play className="size-5" />} onClick={() => openSession(s)}>
        {s.status === 'draft' ? t.sessions.openDraft : s.status === 'finished' ? t.history.viewResults : t.sessions.resume}
      </Button>
      {menu && (
        <div className={cx('grid grid-cols-2 gap-1.5 border-t border-white/8 pt-3')}>
          <MenuBtn icon={<Pencil className="size-4" />} onClick={rename}>
            {t.sessions.rename}
          </MenuBtn>
          <MenuBtn icon={<Copy className="size-4" />} onClick={duplicate}>
            {t.sessions.duplicate}
          </MenuBtn>
          {s.status !== 'draft' && (
            <MenuBtn icon={<RotateCcw className="size-4" />} onClick={reset}>
              {t.sessions.resetReplay}
            </MenuBtn>
          )}
          {s.status !== 'draft' && (
            <MenuBtn icon={<Download className="size-4" />} onClick={() => exportSession(s)}>
              {t.sessions.exportSession}
            </MenuBtn>
          )}
          <MenuBtn icon={s.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />} onClick={toggleArchive}>
            {s.archived ? t.sessions.unarchive : t.sessions.archive}
          </MenuBtn>
          <MenuBtn icon={<Trash2 className="size-4" />} onClick={remove} danger>
            {t.sessions.delete}
          </MenuBtn>
        </div>
      )}
    </li>
  );
}

function MenuBtn({ icon, children, onClick, danger }: { icon: ReactNode; children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={cx('flex items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-bold transition hover:bg-white/8', danger && 'text-[#FF9DB1] hover:bg-danger/15')}>
      {icon}
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}
