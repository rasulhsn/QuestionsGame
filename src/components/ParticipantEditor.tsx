import { useRef, useState } from 'react';
import { Reorder, useDragControls } from 'motion/react';
import { ArrowDown, ArrowUp, ClipboardPaste, FileUp, GripVertical, Plus, Shuffle, SortAsc, Trash2, UserCheck, UserX, Users, Wand2 } from 'lucide-react';
import type { RosterEntry, TeamTemplate } from '../types';
import { t, compareAz } from '../i18n/az';
import { uid } from '../lib/id';
import { colorFor, PARTICIPANT_COLORS, TEAM_COLORS } from '../lib/colors';
import { shuffle } from '../lib/random';
import { Avatar, AVATAR_COUNT } from './Avatar';
import { Button, Dialog, IconButton, Input, Select, Textarea, cx, Badge } from './ui';
import { notify } from '../store/ui';
import { parseNameList, readParticipantFile } from '../io/participants';
import { balancedTeams } from '../engine/setup';
import { MAX_PARTICIPANTS } from '../engine/rules';

export function newEntry(name: string, index: number): RosterEntry {
  return { id: uid(), name: name.trim(), avatar: (index * 7 + 3) % AVATAR_COUNT, color: colorFor(index), absent: false };
}

function AvatarPicker({ entry, onPick, onClose }: { entry: RosterEntry | null; onPick: (p: Partial<RosterEntry>) => void; onClose: () => void }) {
  return (
    <Dialog open={!!entry} onClose={onClose} title={t.participants.chooseAvatar} description={entry?.name} size="md">
      {entry && (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-6 gap-2 sm:grid-cols-8">
            {Array.from({ length: AVATAR_COUNT }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => onPick({ avatar: i })}
                aria-label={`${t.common.avatar} ${i + 1}`}
                aria-pressed={entry.avatar === i}
                className={cx('rounded-full p-0.5 transition hover:scale-105', entry.avatar === i && 'ring-3 ring-gold')}
              >
                <Avatar index={i} color={entry.color} size={52} />
              </button>
            ))}
          </div>
          <div>
            <p className="mb-2 text-sm font-bold text-[#D9DEF5]">{t.common.color}</p>
            <div className="flex flex-wrap gap-2">
              {PARTICIPANT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={c}
                  aria-pressed={entry.color === c}
                  onClick={() => onPick({ color: c })}
                  className={cx('size-10 rounded-full border-2 transition hover:scale-110', entry.color === c ? 'border-white' : 'border-transparent')}
                  style={{ background: c }}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
}

function Row({
  entry,
  index,
  total,
  teams,
  onChange,
  onRemove,
  onMove,
  onAvatar,
  onTeam,
}: {
  entry: RosterEntry;
  index: number;
  total: number;
  teams?: TeamTemplate[];
  onChange: (p: Partial<RosterEntry>) => void;
  onRemove: () => void;
  onMove: (dir: -1 | 1) => void;
  onAvatar: () => void;
  onTeam?: (teamId: string) => void;
}) {
  const controls = useDragControls();
  const team = teams?.find((tm) => tm.memberIds.includes(entry.id));
  return (
    <Reorder.Item value={entry} dragListener={false} dragControls={controls} className={cx('flex items-center gap-2 rounded-2xl border border-white/8 bg-[#0E1640]/80 py-1.5 pl-1.5 pr-2', entry.absent && 'opacity-60')}>
      <button
        type="button"
        aria-label={t.participants.dragHandle}
        title={t.participants.dragHandle}
        onPointerDown={(e) => controls.start(e)}
        className="flex h-10 w-7 cursor-grab touch-none items-center justify-center text-faint hover:text-white active:cursor-grabbing"
      >
        <GripVertical className="size-4" />
      </button>
      <span className="w-6 text-right font-display text-sm font-bold tabular-nums text-faint">{index + 1}</span>
      <button type="button" onClick={onAvatar} aria-label={t.participants.chooseAvatar} className="rounded-full transition hover:scale-105">
        <Avatar index={entry.avatar} color={entry.color} size={40} dim={entry.absent} />
      </button>
      <Input
        value={entry.name}
        onChange={(e) => onChange({ name: e.target.value })}
        onBlur={(e) => !e.target.value.trim() && onChange({ name: t.common.unnamed })}
        aria-label={t.common.name}
        className="h-10 min-w-0 flex-1 border-transparent bg-transparent px-2 font-semibold focus:bg-[#0B1233]"
        maxLength={60}
      />
      {teams && teams.length > 0 && onTeam && (
        <Select value={team?.id ?? ''} onChange={(e) => onTeam(e.target.value)} aria-label={t.participants.assignTo} className="h-10 w-36 text-sm" style={{ color: team?.color }}>
          <option value="">{t.participants.unassigned}</option>
          {teams.map((tm) => (
            <option key={tm.id} value={tm.id}>
              {tm.name}
            </option>
          ))}
        </Select>
      )}
      {entry.absent && <Badge color="#FF9F45">{t.participants.absent}</Badge>}
      <IconButton
        size="sm"
        label={entry.absent ? t.participants.markPresent : t.participants.markAbsent}
        icon={entry.absent ? <UserCheck className="size-4" /> : <UserX className="size-4" />}
        onClick={() => onChange({ absent: !entry.absent })}
      />
      <IconButton size="sm" label={t.participants.moveUp} icon={<ArrowUp className="size-4" />} onClick={() => onMove(-1)} disabled={index === 0} className="hidden sm:inline-flex" />
      <IconButton size="sm" label={t.participants.moveDown} icon={<ArrowDown className="size-4" />} onClick={() => onMove(1)} disabled={index === total - 1} className="hidden sm:inline-flex" />
      <IconButton size="sm" label={t.common.remove} icon={<Trash2 className="size-4" />} onClick={onRemove} className="hover:text-danger" />
    </Reorder.Item>
  );
}

export function ParticipantEditor({
  roster,
  onChange,
  teams,
  onTeamsChange,
  showTeams = false,
}: {
  roster: RosterEntry[];
  onChange: (r: RosterEntry[]) => void;
  teams?: TeamTemplate[];
  onTeamsChange?: (teams: TeamTemplate[]) => void;
  showTeams?: boolean;
}) {
  const [name, setName] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [picker, setPicker] = useState<string | null>(null);
  const [teamCount, setTeamCount] = useState(Math.max(2, teams?.length || 2));
  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const addNames = (names: string[]) => {
    const room = MAX_PARTICIPANTS - roster.length;
    if (room <= 0) {
      notify(t.participants.maxReached(MAX_PARTICIPANTS), 'warning');
      return;
    }
    const list = names.slice(0, room).map((n, i) => newEntry(n, roster.length + i));
    onChange([...roster, ...list]);
    if (names.length > room) notify(t.participants.maxReached(MAX_PARTICIPANTS), 'warning');
    else if (list.length > 1) notify(t.participants.added(list.length), 'success');
  };

  const update = (id: string, p: Partial<RosterEntry>) => onChange(roster.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= roster.length) return;
    const next = roster.slice();
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const remove = (id: string) => {
    onChange(roster.filter((r) => r.id !== id));
    if (teams && onTeamsChange) onTeamsChange(teams.map((tm) => ({ ...tm, memberIds: tm.memberIds.filter((m) => m !== id) })));
  };
  const assign = (pid: string, teamId: string) => {
    if (!teams || !onTeamsChange) return;
    onTeamsChange(teams.map((tm) => ({ ...tm, memberIds: tm.id === teamId ? [...tm.memberIds.filter((m) => m !== pid), pid] : tm.memberIds.filter((m) => m !== pid) })));
  };
  const pickerEntry = roster.find((r) => r.id === picker) ?? null;
  const active = roster.filter((r) => !r.absent).length;
  const pasted = parseNameList(pasteText);

  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return notify(t.participants.nameRequired, 'warning');
          addNames([name]);
          setName('');
          inputRef.current?.focus();
        }}
      >
        <Input ref={inputRef} value={name} onChange={(e) => setName(e.target.value)} placeholder={t.participants.namePlaceholder} aria-label={t.participants.namePlaceholder} className="min-w-56 flex-1" maxLength={60} />
        <Button type="submit" variant="primary" icon={<Plus className="size-5" />}>
          {t.participants.add}
        </Button>
      </form>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" icon={<ClipboardPaste className="size-4" />} onClick={() => setPasteOpen(true)}>
          {t.participants.paste}
        </Button>
        <Button size="sm" icon={<FileUp className="size-4" />} onClick={() => fileRef.current?.click()}>
          {t.participants.importFile}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.txt,.xlsx"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              const names = await readParticipantFile(f);
              if (!names.length) return notify(t.participants.importNone, 'warning');
              setPasteText(names.join('\n'));
              setPasteOpen(true);
            } catch (err) {
              notify(err instanceof Error && err.message ? err.message : t.io.readError, 'error');
            }
          }}
        />
        <Button size="sm" icon={<Shuffle className="size-4" />} onClick={() => onChange(shuffle(roster))} disabled={roster.length < 2}>
          {t.participants.shuffle}
        </Button>
        <Button size="sm" icon={<SortAsc className="size-4" />} onClick={() => onChange(roster.slice().sort((a, b) => compareAz(a.name, b.name)))} disabled={roster.length < 2}>
          {t.participants.sortAz}
        </Button>
        <span className="ml-auto text-sm font-semibold text-muted">{t.participants.activeCount(active, roster.length)}</span>
      </div>

      {roster.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-3xl border border-dashed border-white/15 px-6 py-10 text-center text-muted">
          <Users className="size-8 text-faint" />
          <p>{t.participants.empty}</p>
        </div>
      ) : (
        <Reorder.Group axis="y" values={roster} onReorder={onChange} className="scroll-thin flex max-h-[min(60vh,640px)] flex-col gap-1.5 overflow-y-auto pr-1">
          {roster.map((r, i) => (
            <Row
              key={r.id}
              entry={r}
              index={i}
              total={roster.length}
              teams={showTeams ? teams : undefined}
              onChange={(p) => update(r.id, p)}
              onRemove={() => remove(r.id)}
              onMove={(d) => move(i, d)}
              onAvatar={() => setPicker(r.id)}
              onTeam={(tid) => assign(r.id, tid)}
            />
          ))}
        </Reorder.Group>
      )}

      {showTeams && onTeamsChange && (
        <div className="rounded-3xl border border-white/10 bg-black/15 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <h3 className="mr-auto text-lg font-extrabold">{t.participants.teamsTitle}</h3>
            <label className="flex items-center gap-2 text-sm font-bold text-[#D9DEF5]">
              {t.participants.teamCount}
              <Select value={teamCount} onChange={(e) => setTeamCount(Number(e.target.value))} className="h-10 w-20">
                {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </label>
            <Button
              variant="primary"
              size="sm"
              icon={<Wand2 className="size-4" />}
              disabled={roster.length < 2}
              onClick={() => onTeamsChange(balancedTeams(roster, teamCount, t.participants.defaultTeamNames, TEAM_COLORS, shuffle(roster)))}
            >
              {t.participants.autoTeams}
            </Button>
          </div>
          <p className="mt-1 text-xs text-muted">{t.participants.autoTeamsHint}</p>
          {!teams?.length ? (
            <p className="mt-4 text-sm text-muted">{t.participants.noTeams}</p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {teams.map((tm) => (
                <div key={tm.id} className="rounded-2xl border p-3" style={{ borderColor: `${tm.color}55`, background: `${tm.color}12` }}>
                  <div className="flex items-center gap-2">
                    <span className="size-4 rounded-full" style={{ background: tm.color }} />
                    <Input
                      value={tm.name}
                      onChange={(e) => onTeamsChange(teams.map((x) => (x.id === tm.id ? { ...x, name: e.target.value } : x)))}
                      aria-label={t.participants.teamName}
                      className="h-9 border-transparent bg-transparent px-1 font-display font-bold"
                      maxLength={40}
                    />
                    <span className="text-sm font-bold text-muted tabular-nums">{tm.memberIds.length}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {tm.memberIds.map((id) => {
                      const p = roster.find((r) => r.id === id);
                      return p ? (
                        <span key={id} className="inline-flex items-center gap-1 rounded-full bg-white/8 py-0.5 pl-0.5 pr-2 text-xs font-semibold">
                          <Avatar index={p.avatar} color={p.color} size={20} />
                          {p.name}
                        </span>
                      ) : null;
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <AvatarPicker entry={pickerEntry} onClose={() => setPicker(null)} onPick={(p) => pickerEntry && update(pickerEntry.id, p)} />

      <Dialog
        open={pasteOpen}
        onClose={() => setPasteOpen(false)}
        title={t.participants.pasteTitle}
        description={t.participants.pasteHint}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPasteOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button
              variant="primary"
              disabled={!pasted.length}
              onClick={() => {
                addNames(pasted);
                setPasteText('');
                setPasteOpen(false);
              }}
            >
              {t.participants.pasteAdd(pasted.length)}
            </Button>
          </>
        }
      >
        <Textarea value={pasteText} onChange={(e) => setPasteText(e.target.value)} placeholder={t.participants.pastePlaceholder} className="min-h-64 font-semibold" aria-label={t.participants.pasteTitle} data-autofocus />
      </Dialog>
    </div>
  );
}
