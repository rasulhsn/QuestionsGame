import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, Flag, Mic, PackageOpen, Pencil, Plus, RefreshCw, UserCheck, UserX } from 'lucide-react';
import type { Session } from '../types';
import * as G from '../engine/game';
import { db } from '../db/db';
import { useGame } from '../store/game';
import { notify, promptDialog } from '../store/ui';
import { t, formatSigned } from '../i18n/az';
import { Button, Dialog, Input, NumberInput, cx } from '../components/ui';
import { Avatar } from '../components/Avatar';
import { QuestionFilterBar, applyFilters, emptyFilters, type QFilters } from '../components/QuestionFilters';
import { QuestionRow } from '../components/QuestionRow';
import { newEntry } from '../components/ParticipantEditor';
import { Leaderboard } from './Leaderboard';
import type { PublicState } from '../sync/publicState';

export function OutOfQuestionsDialog({ s, open, onFinish, onAdd, onClose }: { s: Session; open: boolean; onFinish: () => void; onAdd: () => void; onClose: () => void }) {
  const run = useGame((st) => st.run);
  const waiting = G.remainingInRound(s);
  return (
    <Dialog open={open} onClose={onClose} title={t.game.outOfQuestionsTitle} icon={<PackageOpen className="size-6" />} size="md">
      <p className="mb-3">{t.game.outOfQuestionsText}</p>
      {waiting > 0 && <p className="mb-4 rounded-2xl bg-warn/12 p-3 text-sm text-warn">{t.game.outOfQuestionsUnfair(waiting)}</p>}
      <div className="flex flex-col gap-2">
        <Button icon={<Plus className="size-5" />} onClick={onAdd}>
          {t.game.optAddQuestions}
        </Button>
        <Button
          icon={<RefreshCw className="size-5" />}
          onClick={() => {
            run(G.reuseQuestions);
            onClose();
          }}
        >
          {t.game.optReuse}
        </Button>
        <Button
          icon={<Mic className="size-5" />}
          onClick={() => {
            run(G.switchToManualQuestions);
            onClose();
          }}
        >
          {t.game.optManual}
        </Button>
        <Button variant="danger" icon={<Flag className="size-5" />} onClick={onFinish}>
          {t.game.optFinish}
        </Button>
      </div>
    </Dialog>
  );
}

export function AddQuestionsDialog({ s, open, onClose }: { s: Session; open: boolean; onClose: () => void }) {
  const run = useGame((st) => st.run);
  const all = useLiveQuery(() => db.questions.toArray(), []);
  const [filters, setFilters] = useState<QFilters>(emptyFilters());
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const inGame = useMemo(() => new Set(s.questions.map((q) => q.id)), [s.questions]);
  const available = (all ?? []).filter((q) => !inGame.has(q.id));
  const visible = applyFilters(available, filters);
  const add = () => {
    const qs = available.filter((q) => picked.has(q.id));
    if (!qs.length) return;
    if (run((x) => G.addQuestionsToGame(x, qs))) notify(t.game.addQuestionsDone(qs.length), 'success');
    setPicked(new Set());
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t.game.addQuestionsTitle}
      icon={<BookOpen className="size-6" />}
      size="xl"
      footer={
        <>
          <span className="mr-auto text-sm text-muted">{t.common.selected(picked.size)}</span>
          <Button variant="ghost" onClick={() => setPicked(new Set(visible.map((q) => q.id)))} disabled={!visible.length}>
            {t.common.selectAll}
          </Button>
          <Button variant="primary" onClick={add} disabled={!picked.size}>
            {t.common.add}
          </Button>
        </>
      }
    >
      {available.length === 0 ? (
        <p className="py-8 text-center text-muted">{t.game.addQuestionsNone}</p>
      ) : (
        <div className="flex flex-col gap-3">
          <QuestionFilterBar all={available} value={filters} onChange={setFilters} compact />
          <ul className="flex flex-col gap-2">
            {visible.slice(0, 200).map((q) => (
              <QuestionRow
                key={q.id}
                q={q}
                selected={picked.has(q.id)}
                onToggle={() =>
                  setPicked((p) => {
                    const n = new Set(p);
                    if (n.has(q.id)) n.delete(q.id);
                    else n.add(q.id);
                    return n;
                  })
                }
              />
            ))}
          </ul>
        </div>
      )}
    </Dialog>
  );
}

export function ParticipantsDialog({ s, open, onClose }: { s: Session; open: boolean; onClose: () => void }) {
  const run = useGame((st) => st.run);
  const [adjustId, setAdjustId] = useState<string | null>(null);
  const [delta, setDelta] = useState(5);
  const [newName, setNewName] = useState('');
  const adjusting = s.participants.find((p) => p.id === adjustId) ?? null;
  const teamName = (id: string | null) => s.teams.find((tm) => tm.id === id)?.name;

  return (
    <>
      <Dialog open={open && !adjusting} onClose={onClose} title={t.game.participantsPanel} size="lg">
        <ul className="flex flex-col gap-2">
          {s.participants.map((p) => (
            <li key={p.id} className={cx('flex flex-wrap items-center gap-3 rounded-2xl bg-white/5 p-2.5', p.absent && 'opacity-60')}>
              <Avatar index={p.avatar} color={p.color} size={40} name={p.name} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{p.name}</p>
                <p className="text-xs text-muted">
                  {teamName(p.teamId) ? `${teamName(p.teamId)} · ` : ''}
                  {p.score} {t.common.points}
                </p>
              </div>
              <Button
                size="sm"
                variant="ghost"
                icon={<Pencil className="size-4" />}
                onClick={async () => {
                  const name = await promptDialog({ title: t.common.rename, label: t.common.name, initial: p.name });
                  if (name?.trim()) run((x) => G.renameParticipant(x, p.id, name.trim().slice(0, 60)));
                }}
              >
                {t.common.rename}
              </Button>
              <Button size="sm" variant="soft" onClick={() => setAdjustId(p.id)}>
                {t.game.adjustScore}
              </Button>
              <Button
                size="sm"
                variant={p.absent ? 'success' : 'ghost'}
                icon={p.absent ? <UserCheck className="size-4" /> : <UserX className="size-4" />}
                onClick={() => run((x) => G.setAbsent(x, p.id, !p.absent))}
              >
                {p.absent ? t.participants.markPresent : t.participants.markAbsent}
              </Button>
            </li>
          ))}
        </ul>
        {s.mode !== 'team' && (
          <form
            className="mt-4 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const name = newName.trim();
              if (!name) return;
              run((x) => G.addParticipantToGame(x, newEntry(name.slice(0, 60), s.participants.length)));
              setNewName('');
            }}
          >
            <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={t.participants.namePlaceholder} aria-label={t.terms.addParticipant} />
            <Button type="submit" icon={<Plus className="size-5" />} disabled={!newName.trim()}>
              {t.common.add}
            </Button>
          </form>
        )}
      </Dialog>

      <Dialog
        open={!!adjusting}
        onClose={() => setAdjustId(null)}
        title={t.game.adjustScoreTitle}
        size="sm"
        footer={
          <Button
            variant="primary"
            disabled={!delta}
            onClick={() => {
              if (adjusting && run((x) => G.adjustScore(x, adjusting.id, delta))) notify(t.game.adjusted, 'success');
              setAdjustId(null);
            }}
          >
            {t.common.save} ({formatSigned(delta)})
          </Button>
        }
      >
        {adjusting && (
          <div className="flex flex-col gap-3">
            <p className="font-bold">
              {adjusting.name}: {adjusting.score} {t.common.points}
            </p>
            <p className="text-sm text-muted">{t.game.adjustScoreHint}</p>
            <div className="flex flex-wrap gap-2">
              {[-10, -5, -1, 1, 5, 10].map((d) => (
                <Button key={d} size="sm" variant={delta === d ? 'primary' : 'soft'} onClick={() => setDelta(d)}>
                  {formatSigned(d)}
                </Button>
              ))}
            </div>
            <NumberInput value={delta} onChange={setDelta} min={-1000} max={1000} aria-label={t.game.adjustScore} />
          </div>
        )}
      </Dialog>
    </>
  );
}

export function FullBoardDialog({ ps, open, onClose }: { ps: PublicState; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title={t.game.fullLeaderboard} size="md">
      <Leaderboard ps={ps} title={false} />
    </Dialog>
  );
}
