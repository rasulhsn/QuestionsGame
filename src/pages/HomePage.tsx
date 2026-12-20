import { useLiveQuery } from 'dexie-react-hooks';
import { motion } from 'motion/react';
import { BookOpen, ChevronRight, Clock, Play, PlusCircle, ShieldAlert, Sparkles, Trophy, Users } from 'lucide-react';
import { db } from '../db/db';
import { t, formatDate } from '../i18n/az';
import { Button, Badge, Panel, IconButton } from '../components/ui';
import { WheelStage } from '../wheel/WheelStage';
import { navigate, routes } from '../store/router';
import { usePrefs } from '../store/prefs';
import { openSession, sessionStatus, startDemoGame } from '../services/actions';
import { Avatar } from '../components/Avatar';
import type { WheelSegment } from '../types';
import { useState } from 'react';
import { X } from 'lucide-react';

const HERO_SEGMENTS: WheelSegment[] = ['Cəbr', 'Həndəsə', 'Məntiq', 'Kəsrlər', 'Faizlər', 'Tənliklər', 'Bonus', '?'].map((label, i) => ({
  id: `h${i}`,
  label,
  kind: label === '?' ? 'mystery' : 'category',
  ref: label,
}));

export default function HomePage() {
  const theme = usePrefs((s) => s.defaultTheme);
  const lastBackupAt = usePrefs((s) => s.lastBackupAt);
  const dismissedAt = usePrefs((s) => s.backupReminderDismissedAt);
  const setPrefs = usePrefs((s) => s.set);
  const [demoLoading, setDemoLoading] = useState(false);
  const sessions = useLiveQuery(() => db.sessions.orderBy('updatedAt').reverse().limit(30).toArray(), []);
  const groups = useLiveQuery(() => db.groups.toArray(), []);
  const questionCount = useLiveQuery(() => db.questions.count(), []);
  const personalCount = useLiveQuery(() => db.questions.filter((q) => !q.isDemo).count(), []);

  const visible = (sessions ?? []).filter((s) => !s.archived);
  const unfinished = visible.find((s) => s.status === 'active');
  const recent = visible.slice(0, 5);
  const finishedCount = (sessions ?? []).filter((s) => s.status === 'finished').length;
  const DAY = 86_400_000;
  const needsBackup =
    (personalCount ?? 0) + (groups?.filter((g) => !g.isDemo).length ?? 0) > 0 &&
    (!lastBackupAt || Date.now() - lastBackupAt > 14 * DAY) &&
    (!dismissedAt || Date.now() - dismissedAt > 7 * DAY);

  return (
    <div className="flex flex-col gap-10">
      <section className="grid items-center gap-8 lg:grid-cols-[1.05fr_1fr]">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="flex flex-col gap-6">
          <Badge color="#FFCA45" className="self-start text-sm">
            <Sparkles className="size-4" /> {t.home.heroBadge}
          </Badge>
          <div>
            <h1 className="font-display text-6xl font-black leading-[0.95] tracking-tight sm:text-7xl xl:text-8xl">
              <span className="text-gradient">{t.app.name}</span>
            </h1>
            <p className="mt-4 font-display text-2xl font-extrabold text-white sm:text-3xl">{t.app.tagline}</p>
            <p className="mt-3 max-w-xl text-lg leading-relaxed text-muted">{t.app.subtitle}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button variant="gold" size="xl" icon={<PlusCircle className="size-6" />} onClick={() => navigate(routes.newGame)}>
              {t.terms.newGame}
            </Button>
            {unfinished && (
              <Button variant="primary" size="xl" icon={<Play className="size-6" />} onClick={() => openSession(unfinished)}>
                {t.terms.continueGame}
              </Button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="soft"
              size="lg"
              loading={demoLoading}
              icon={<Sparkles className="size-5 text-gold" />}
              onClick={async () => {
                setDemoLoading(true);
                try {
                  await startDemoGame();
                } finally {
                  setDemoLoading(false);
                }
              }}
            >
              {t.home.demoGame}
            </Button>
            <Button variant="ghost" size="lg" icon={<BookOpen className="size-5" />} onClick={() => navigate(routes.bank)}>
              {t.home.openBank}
            </Button>
          </div>
          <p className="text-sm text-faint">{t.home.demoHint}</p>
        </motion.div>

        <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.7, delay: 0.1 }} className="relative mx-auto aspect-square w-full max-w-[560px]">
          <div className="absolute inset-[12%] rounded-full bg-[radial-gradient(circle,rgba(121,85,255,0.45),transparent_70%)] blur-2xl" aria-hidden />
          <WheelStage segments={HERO_SEGMENTS} rotation={0} spin={null} highlight={null} theme={theme} idleSpeed={0.18} ticks={false} ariaLabel={t.a11y.wheel} />
        </motion.div>
      </section>

      {needsBackup && (
        <Panel className="flex flex-wrap items-center gap-4 px-5 py-4">
          <ShieldAlert className="size-6 shrink-0 text-warn" />
          <p className="min-w-60 flex-1 text-[15px] text-[#D9DEF5]">{t.home.backupReminder}</p>
          <Button variant="soft" onClick={() => navigate(routes.settings)}>
            {t.home.backupNow}
          </Button>
          <IconButton label={t.common.close} icon={<X className="size-4" />} size="sm" onClick={() => setPrefs({ backupReminderDismissedAt: Date.now() })} />
        </Panel>
      )}

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          { label: t.home.statsQuestions, value: questionCount ?? 0, icon: BookOpen, color: '#25D9FF', to: routes.bank },
          { label: t.home.statsGroups, value: groups?.length ?? 0, icon: Users, color: '#7955FF', to: routes.participants },
          { label: t.home.statsGames, value: finishedCount, icon: Trophy, color: '#FFCA45', to: routes.history },
        ].map((s) => (
          <button key={s.label} type="button" onClick={() => navigate(s.to)} className="glass group flex items-center gap-4 rounded-3xl p-5 text-left transition hover:-translate-y-0.5 hover:border-white/20">
            <span className="flex size-14 items-center justify-center rounded-2xl" style={{ background: `${s.color}22`, color: s.color }}>
              <s.icon className="size-7" />
            </span>
            <span className="flex-1">
              <span className="block font-display text-3xl font-black tabular-nums text-white">{s.value}</span>
              <span className="text-sm font-semibold text-muted">{s.label}</span>
            </span>
            <ChevronRight className="size-5 text-faint transition group-hover:translate-x-1 group-hover:text-white" />
          </button>
        ))}
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel className="p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-xl font-extrabold">
              <Clock className="size-5 text-cyan" /> {t.home.recent}
            </h2>
            <Button variant="ghost" size="sm" onClick={() => navigate(routes.sessions)} iconRight={<ChevronRight className="size-4" />}>
              {t.common.showAll}
            </Button>
          </div>
          {recent.length === 0 ? (
            <p className="py-6 text-center text-muted">{t.home.noRecent}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {recent.map((s) => {
                const st = sessionStatus(s);
                return (
                  <li key={s.id}>
                    <button type="button" onClick={() => openSession(s)} className="flex w-full items-center gap-4 rounded-2xl border border-white/6 bg-white/[0.03] px-4 py-3 text-left transition hover:bg-white/[0.07]">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-display font-bold text-white">{s.name}</p>
                        <p className="truncate text-sm text-muted">
                          {t.modes[s.mode]} · {t.common.count.participants(s.participants.length)} · {formatDate(s.updatedAt)}
                        </p>
                      </div>
                      <Badge color={st.color}>{st.label}</Badge>
                      <ChevronRight className="size-5 text-faint" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel className="p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-xl font-extrabold">
              <Users className="size-5 text-violet-2" /> {t.home.groups}
            </h2>
            <Button variant="ghost" size="sm" onClick={() => navigate(routes.participants)} iconRight={<ChevronRight className="size-4" />}>
              {t.home.manageGroups}
            </Button>
          </div>
          {!groups?.length ? (
            <p className="py-6 text-center text-muted">{t.home.noGroups}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {groups.slice(0, 6).map((g) => (
                <li key={g.id} className="flex items-center gap-3 rounded-2xl border border-white/6 bg-white/[0.03] px-4 py-3">
                  <div className="flex -space-x-3">
                    {g.participants.slice(0, 4).map((p) => (
                      <Avatar key={p.id} index={p.avatar} color={p.color} size={32} />
                    ))}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display font-bold">{g.name}</p>
                    <p className="text-sm text-muted">{t.home.playingGroup(g.participants.length)}</p>
                  </div>
                  <Button size="sm" variant="soft" onClick={() => navigate(`${routes.newGame}?group=${g.id}`)} icon={<Play className="size-4" />}>
                    {t.home.startWithGroup}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </section>
    </div>
  );
}
