import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Play, Plus, Trash2, Users } from 'lucide-react';
import { db } from '../db/db';
import { groupsRepo } from '../db/repo';
import type { ParticipantGroup } from '../types';
import { t, compareAz } from '../i18n/az';
import { Button, EmptyState, Input, Panel, SectionTitle, Spinner, cx, Badge } from '../components/ui';
import { ParticipantEditor } from '../components/ParticipantEditor';
import { Avatar } from '../components/Avatar';
import { confirmDialog, notify, promptDialog } from '../store/ui';
import { uid } from '../lib/id';
import { navigate, routes } from '../store/router';

export default function ParticipantsPage() {
  const groups = useLiveQuery(() => db.groups.toArray(), []);
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState<ParticipantGroup | null>(null);
  const [saved, setSaved] = useState(true);
  const timer = useRef<number | null>(null);

  const sorted = (groups ?? []).slice().sort((a, b) => compareAz(a.name, b.name));

  useEffect(() => {
    if (!groups) return;
    if (!selected && sorted.length) setSelected(sorted[0].id);
  }, [groups, selected, sorted]);

  useEffect(() => {
    if (!selected) {
      setDraft(null);
      return;
    }
    if (draft?.id === selected) return;
    const g = groups?.find((x) => x.id === selected);
    if (g) setDraft(structuredClone(g));
  }, [selected, groups, draft?.id]);

  // auto-save edits so a class list is never lost
  const change = (g: ParticipantGroup) => {
    setDraft(g);
    setSaved(false);
    if (timer.current) clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      await groupsRepo.save({ ...g, name: g.name.trim() || t.common.unnamed });
      setSaved(true);
    }, 500);
  };
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const create = async () => {
    const name = await promptDialog({ title: t.participants.newGroup, label: t.participants.groupName, initial: '' });
    if (!name?.trim()) return;
    const now = Date.now();
    const g: ParticipantGroup = { id: uid(), name: name.trim(), participants: [], teams: [], createdAt: now, updatedAt: now };
    await groupsRepo.save(g);
    setDraft(g);
    setSelected(g.id);
  };

  const remove = async () => {
    if (!draft) return;
    const ok = await confirmDialog({ title: t.participants.deleteGroup, message: t.participants.deleteGroupConfirm(draft.name), danger: true, confirmLabel: t.common.delete });
    if (!ok) return;
    if (timer.current) clearTimeout(timer.current);
    await groupsRepo.remove(draft.id);
    notify(t.participants.groupDeleted, 'success');
    setSelected(null);
    setDraft(null);
  };

  if (!groups) return <Spinner />;

  return (
    <div className="flex flex-col gap-6">
      <SectionTitle
        title={t.participants.title}
        subtitle={t.participants.subtitle}
        actions={
          <Button variant="primary" icon={<Plus className="size-5" />} onClick={create}>
            {t.participants.newGroup}
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <Panel className="p-3" as="aside">
          <h2 className="px-2 pb-2 pt-1 text-sm font-bold uppercase tracking-wider text-faint">{t.participants.groups}</h2>
          {sorted.length === 0 ? (
            <p className="px-2 py-6 text-sm text-muted">{t.home.noGroups}</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {sorted.map((g) => (
                <li key={g.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(g.id)}
                    aria-current={selected === g.id ? 'true' : undefined}
                    className={cx('flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition', selected === g.id ? 'bg-white/12' : 'hover:bg-white/6')}
                  >
                    <div className="flex -space-x-2">
                      {g.participants.slice(0, 3).map((p) => (
                        <Avatar key={p.id} index={p.avatar} color={p.color} size={28} />
                      ))}
                      {!g.participants.length && <Users className="size-6 text-faint" />}
                    </div>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-display font-bold">{g.name}</span>
                      <span className="text-xs text-muted">{t.common.count.participants(g.participants.length)}</span>
                    </span>
                    {g.isDemo && <Badge>{t.common.demo}</Badge>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel className="p-4 sm:p-6">
          {!draft ? (
            <EmptyState icon={<Users className="size-8" />} title={t.participants.noGroupSelected} action={<Button variant="primary" icon={<Plus className="size-5" />} onClick={create}>{t.participants.newGroup}</Button>} />
          ) : (
            <div className="flex flex-col gap-5">
              <div className="flex flex-wrap items-end gap-3">
                <label className="flex min-w-60 flex-1 flex-col gap-1.5">
                  <span className="text-sm font-bold text-[#D9DEF5]">{t.participants.groupName}</span>
                  <Input value={draft.name} onChange={(e) => change({ ...draft, name: e.target.value })} placeholder={t.participants.groupNamePlaceholder} className="h-12 font-display text-lg font-bold" maxLength={60} />
                </label>
                <span className={cx('flex h-12 items-center gap-1.5 text-sm font-semibold', saved ? 'text-success' : 'text-muted')} aria-live="polite">
                  {saved ? <Check className="size-4" /> : null}
                  {saved ? t.participants.groupSaved : t.participants.saving}
                </span>
                <Button variant="gold" icon={<Play className="size-5" />} onClick={() => navigate(`${routes.newGame}?group=${draft.id}`)} disabled={!draft.participants.length}>
                  {t.home.startWithGroup}
                </Button>
                <Button variant="ghost" icon={<Trash2 className="size-5" />} onClick={remove} className="hover:text-danger">
                  {t.participants.deleteGroup}
                </Button>
              </div>
              <ParticipantEditor
                roster={draft.participants}
                onChange={(participants) => change({ ...draft, participants })}
                teams={draft.teams}
                onTeamsChange={(teams) => change({ ...draft, teams })}
                showTeams
              />
              <p className="text-xs text-faint">{t.participants.duplicateNameNote}</p>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
