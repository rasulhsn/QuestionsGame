import { useLiveQuery } from 'dexie-react-hooks';
import { BarChart3, History, Trophy } from 'lucide-react';
import { db } from '../db/db';
import { rankByScore, sessionStats } from '../engine/stats';
import { navigate, routes } from '../store/router';
import { t, formatDate, formatDuration } from '../i18n/az';
import { Button, EmptyState, Panel, SectionTitle, Spinner } from '../components/ui';
import { Avatar } from '../components/Avatar';

export default function HistoryPage() {
  const finished = useLiveQuery(() => db.sessions.where('status').equals('finished').toArray(), []);
  if (!finished) return <Spinner />;
  const list = finished.filter((s) => !s.archived).sort((a, b) => (b.game.finishedAt ?? b.updatedAt) - (a.game.finishedAt ?? a.updatedAt));

  return (
    <div className="flex flex-col gap-6">
      <SectionTitle title={t.history.title} subtitle={t.history.subtitle} />
      {list.length === 0 ? (
        <Panel className="p-2">
          <EmptyState icon={<History className="size-8" />} title={t.history.empty} action={<Button variant="primary" onClick={() => navigate(routes.newGame)}>{t.terms.newGame}</Button>} />
        </Panel>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((s) => {
            const st = sessionStats(s);
            const top = rankByScore(s.participants).filter((r) => r.rank === 1 && r.item.score > 0);
            return (
              <li key={s.id} className="glass flex flex-col gap-3 rounded-3xl p-4">
                <div>
                  <p className="truncate font-display text-lg font-extrabold">{s.name}</p>
                  <p className="text-sm text-muted">
                    {formatDate(s.game.finishedAt ?? s.updatedAt)} · {t.modes[s.mode]}
                  </p>
                </div>
                {top.length > 0 && (
                  <div className="flex items-center gap-2">
                    <Trophy className="size-5 shrink-0 text-gold" />
                    <div className="flex -space-x-2">
                      {top.slice(0, 3).map((r) => (
                        <Avatar key={r.item.id} index={r.item.avatar} color={r.item.color} size={26} name={r.item.name} />
                      ))}
                    </div>
                    <span className="min-w-0 truncate text-sm font-bold">{top.map((r) => r.item.name).join(', ')}</span>
                  </div>
                )}
                <dl className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-2xl bg-white/5 p-2">
                    <dt className="text-xs text-muted">{t.history.totalParticipants}</dt>
                    <dd className="font-display text-lg font-extrabold">{st.participants}</dd>
                  </div>
                  <div className="rounded-2xl bg-white/5 p-2">
                    <dt className="text-xs text-muted">{t.history.accuracy}</dt>
                    <dd className="font-display text-lg font-extrabold">{st.accuracy}%</dd>
                  </div>
                  <div className="rounded-2xl bg-white/5 p-2">
                    <dt className="text-xs text-muted">{t.history.duration}</dt>
                    <dd className="font-display text-lg font-extrabold">{formatDuration(st.durationMs)}</dd>
                  </div>
                </dl>
                <div className="flex gap-2">
                  <Button className="flex-1" variant="primary" icon={<BarChart3 className="size-5" />} onClick={() => navigate(routes.stats(s.id))}>
                    {t.history.details}
                  </Button>
                  <Button variant="soft" icon={<Trophy className="size-5" />} onClick={() => navigate(routes.results(s.id))} aria-label={t.history.viewResults} title={t.history.viewResults} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
