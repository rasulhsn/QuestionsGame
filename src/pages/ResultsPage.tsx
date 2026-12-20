import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion } from 'motion/react';
import { Award, BarChart3, Crown, Download, FileSpreadsheet, Flame, Home, Medal, Plus, Printer, RotateCcw, Save, Timer, Trophy, Zap } from 'lucide-react';
import type { Session, SessionParticipant, SessionTeam } from '../types';
import { db } from '../db/db';
import { sessionsRepo } from '../db/repo';
import { achievements, accuracy, rankByScore, sessionStats, type Ranked } from '../engine/stats';
import { replaySession } from '../services/actions';
import { exportResultsCsv, exportResultsExcel } from '../io/results';
import { downloadCertificate, printCertificates, type CertificateInput } from '../io/certificates';
import { navigate, routes } from '../store/router';
import { confirmDialog, notify } from '../store/ui';
import { usePrefs, useReducedMotion } from '../store/prefs';
import { applyThemeToDocument } from '../theme/themes';
import { sound } from '../audio/sound';
import { celebrate } from '../effects/confetti';
import { useGlobalShortcuts } from '../lib/shortcuts';
import { t, formatDate, formatDuration, formatNumber } from '../i18n/az';
import { Avatar } from '../components/Avatar';
import { Button, Dialog, EmptyState, Field, Input, Spinner, cx } from '../components/ui';
import { HeaderTools } from '../components/AppShell';
import { LogoMark } from '../components/Logo';
import { Ambient } from '../effects/Ambient';

const PODIUM = [
  { place: 2, height: '58%', color: '#C9D3E8', delay: 1.0 },
  { place: 1, height: '78%', color: '#FFCA45', delay: 2.0 },
  { place: 3, height: '42%', color: '#E39A5B', delay: 0.2 },
];
const ACH_ICON = { mostCorrect: Trophy, longestStreak: Flame, fastest: Zap, mostActive: Medal } as const;

export default function ResultsPage({ id }: { id: string }) {
  const s = useLiveQuery(() => db.sessions.get(id), [id]);
  useGlobalShortcuts();
  useEffect(() => {
    if (s) applyThemeToDocument(s.theme);
  }, [s?.theme]); // eslint-disable-line react-hooks/exhaustive-deps
  if (s === undefined) return <Spinner />;
  if (!s)
    return (
      <div className="app-bg grid min-h-dvh place-items-center">
        <EmptyState icon={<Trophy className="size-8" />} title={t.game.notFound} action={<Button onClick={() => navigate(routes.home)}>{t.results.home}</Button>} />
      </div>
    );
  return <Results s={s} />;
}

type Entry = { id: string; name: string; score: number; color: string; avatar: number | null };

function Results({ s }: { s: Session }) {
  const reduced = useReducedMotion();
  const stats = useMemo(() => sessionStats(s), [s]);
  const awards = useMemo(() => achievements(s), [s]);
  const teamMode = s.mode === 'team' && s.teams.length > 0;
  const ranked: Ranked<Entry>[] = useMemo(
    () =>
      teamMode
        ? rankByScore(s.teams.map((tm) => ({ id: tm.id, name: tm.name, score: tm.score, color: tm.color, avatar: null })))
        : rankByScore(s.participants.map((p) => ({ id: p.id, name: p.name, score: p.score, color: p.color, avatar: p.avatar }))),
    [s, teamMode],
  );
  const [certOpen, setCertOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [teacher, setTeacher] = useState(() => s.teacherName || usePrefs.getState().teacherName || '');
  const saveTeacher = async () => {
    const v = teacher.trim().slice(0, 80);
    if (v === (s.teacherName ?? '')) return;
    await sessionsRepo.save({ ...s, teacherName: v, updatedAt: Date.now() });
    if (v) usePrefs.getState().set({ teacherName: v });
  };

  // ceremony: sounds and confetti once per visit
  useEffect(() => {
    const delay = reduced ? 200 : 2300;
    const h1 = window.setTimeout(() => {
      sound.play('victory');
      celebrate(true);
    }, delay);
    return () => clearTimeout(h1);
  }, [reduced]);

  const byPlace = (place: number) => ranked.filter((r) => r.rank === place && r.item.score > 0);
  const certInputs = (): CertificateInput[] =>
    stats.individual.map((r) => ({
      name: r.item.name,
      gameTitle: s.name,
      date: s.game.finishedAt ?? s.updatedAt,
      score: r.item.score,
      place: r.rank <= 3 && r.item.score > 0 ? r.rank : null,
      winner: r.rank === 1 && r.item.score > 0,
      teacherName: teacher.trim(),
    }));

  const replay = async () => {
    const ok = await confirmDialog({ title: t.results.playAgain, message: t.results.playAgainConfirm, confirmLabel: t.results.playAgain });
    if (!ok) return;
    const fresh = await replaySession(s);
    navigate(routes.game(fresh.id));
  };

  const save = async () => {
    await sessionsRepo.save({ ...s, savedToHistory: true, updatedAt: Date.now() });
    notify(t.results.savedResults, 'success');
  };

  const run = async (fn: () => Promise<void> | void) => {
    setBusy(true);
    try {
      await fn();
    } catch {
      notify(t.errors.generic, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-bg relative min-h-dvh">
      <Ambient theme={s.theme} />
      <header className="no-print relative z-10 flex items-center gap-3 px-4 py-3 sm:px-6">
        <button type="button" onClick={() => navigate(routes.home)} aria-label={t.nav.home}>
          <LogoMark size={36} />
        </button>
        <div className="min-w-0">
          <p className="truncate font-display text-lg font-extrabold">{s.name}</p>
          <p className="text-xs text-muted">
            {formatDate(s.game.finishedAt ?? s.updatedAt)} · {t.modes[s.mode]}
          </p>
        </div>
        <div className="ml-auto">
          <HeaderTools />
        </div>
      </header>

      <main className="relative z-10 mx-auto flex max-w-6xl flex-col gap-8 px-4 pb-16 sm:px-6">
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="text-center">
          <p className="font-display text-sm font-extrabold uppercase tracking-[0.3em] text-cyan">{t.results.gameOver}</p>
          <h1 className="font-display text-5xl font-extrabold sm:text-6xl">
            <span className="gold-text">{t.results.congrats}</span>
          </h1>
        </motion.div>

        {/* podium */}
        {ranked.length > 0 && ranked[0].item.score > 0 ? (
          <section aria-label={t.terms.winners} className="relative mx-auto grid h-[380px] w-full max-w-3xl grid-cols-3 items-end gap-3 [perspective:1100px] sm:h-[430px]">
            {PODIUM.map((pd) => {
              const entries = byPlace(pd.place);
              const delay = reduced ? 0 : pd.delay;
              return (
                <div key={pd.place} className="flex h-full flex-col items-center justify-end gap-2">
                  <motion.div
                    initial={{ opacity: 0, y: 30, scale: 0.7 }}
                    animate={{ opacity: entries.length ? 1 : 0, y: 0, scale: 1 }}
                    transition={{ delay: delay + 0.45, type: 'spring', stiffness: 200, damping: 15 }}
                    className="flex flex-col items-center gap-1 text-center"
                  >
                    {pd.place === 1 && entries.length > 0 && <Crown className="size-9 text-gold drop-shadow-[0_0_12px_var(--color-gold)]" />}
                    <div className="flex -space-x-3">
                      {entries.slice(0, 3).map((e) =>
                        e.item.avatar !== null ? (
                          <Avatar key={e.item.id} index={e.item.avatar} color={e.item.color} size={pd.place === 1 ? 84 : 66} name={e.item.name} ring />
                        ) : (
                          <span key={e.item.id} className="grid size-16 place-items-center rounded-full ring-4 ring-white/40" style={{ background: e.item.color }}>
                            <Trophy className="size-7 text-white" />
                          </span>
                        ),
                      )}
                    </div>
                    <p className={cx('max-w-full font-display font-extrabold leading-tight', pd.place === 1 ? 'text-2xl' : 'text-lg')}>
                      {entries.map((e) => e.item.name).join(', ')}
                    </p>
                    {entries.length > 1 && <p className="text-xs font-bold text-warn">{t.results.tie}</p>}
                    {entries[0] && <p className="font-display text-xl font-extrabold tabular-nums text-gold">{formatNumber(entries[0].item.score)}</p>}
                  </motion.div>
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: entries.length ? pd.height : '18%' }}
                    transition={{ delay, duration: reduced ? 0 : 0.7, ease: [0.2, 0.9, 0.3, 1.2] }}
                    className="relative w-full rounded-t-2xl [transform:rotateX(14deg)] [transform-origin:bottom]"
                    style={{
                      background: `linear-gradient(180deg, ${pd.color}, ${pd.color}99 60%, ${pd.color}55)`,
                      boxShadow: `0 -6px 0 ${pd.color}cc inset, 0 30px 60px -20px ${pd.color}99`,
                      maxHeight: pd.height,
                    }}
                  >
                    <span className="absolute inset-x-0 top-3 text-center font-display text-5xl font-extrabold text-ink/70">{pd.place}</span>
                  </motion.div>
                </div>
              );
            })}
          </section>
        ) : (
          <p className="text-center text-muted">{t.results.noParticipants}</p>
        )}

        {/* actions */}
        <section className="no-print flex flex-wrap justify-center gap-2">
          <Button variant="gold" icon={<RotateCcw className="size-5" />} onClick={replay}>
            {t.results.playAgain}
          </Button>
          <Button icon={<Plus className="size-5" />} onClick={() => navigate(routes.newGame)}>
            {t.results.newGame}
          </Button>
          <Button icon={<Save className="size-5" />} onClick={save} disabled={!!s.savedToHistory}>
            {s.savedToHistory ? t.results.savedResults : t.results.saveResults}
          </Button>
          <Button icon={<FileSpreadsheet className="size-5" />} disabled={busy} onClick={() => run(() => exportResultsExcel(s))}>
            {t.results.downloadExcel}
          </Button>
          <Button icon={<Download className="size-5" />} onClick={() => run(() => exportResultsCsv(s))}>
            {t.results.downloadCsv}
          </Button>
          <Button icon={<Printer className="size-5" />} onClick={() => window.print()}>
            {t.results.print}
          </Button>
          <Button icon={<Award className="size-5" />} onClick={() => setCertOpen(true)}>
            {t.results.certificates}
          </Button>
          <Button icon={<BarChart3 className="size-5" />} onClick={() => navigate(routes.stats(s.id))}>
            {t.nav.history}
          </Button>
          <Button variant="ghost" icon={<Home className="size-5" />} onClick={() => navigate(routes.home)}>
            {t.results.home}
          </Button>
        </section>

        {/* achievements */}
        {awards.length > 0 && (
          <section>
            <h2 className="mb-3 font-display text-2xl font-extrabold">{t.results.achievements}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {awards.map((a, i) => {
                const Icon = ACH_ICON[a.key];
                return (
                  <motion.div
                    key={a.key}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: (reduced ? 0 : 2.6) + i * 0.15 }}
                    className="glass flex flex-col gap-2 rounded-3xl p-4"
                  >
                    <Icon className="size-7 text-gold" />
                    <p className="text-sm font-bold text-muted">{a.title}</p>
                    <p className="font-display text-lg font-extrabold">{a.winners.map((w) => w.name).join(', ')}</p>
                    <p className="text-sm text-cyan">{a.value}</p>
                  </motion.div>
                );
              })}
            </div>
          </section>
        )}

        {/* summary numbers */}
        <section className="grid gap-3 sm:grid-cols-3">
          <Stat icon={<Timer className="size-5" />} label={t.results.duration} value={formatDuration(stats.durationMs)} />
          <Stat icon={<BarChart3 className="size-5" />} label={t.results.accuracy} value={`${stats.accuracy}%`} />
          <Stat icon={<Trophy className="size-5" />} label={t.common.questions} value={formatNumber(stats.questionsAsked)} />
        </section>

        {teamMode && <TeamTable teams={stats.teams} />}
        <BoardTable rows={stats.individual} />
      </main>

      <Dialog open={certOpen} onClose={() => setCertOpen(false)} title={t.results.certificates} icon={<Award className="size-6" />} size="md">
        <div className="flex flex-col gap-2">
          <Field label={t.results.certTeacher} htmlFor="cert-teacher" hint={t.results.certTeacherHint} className="mb-2">
            <Input id="cert-teacher" value={teacher} maxLength={80} autoComplete="name" onChange={(e) => setTeacher(e.target.value)} onBlur={() => void saveTeacher()} placeholder={t.wizard.teacherNamePlaceholder} />
          </Field>
          <Button variant="primary" icon={<Printer className="size-5" />} disabled={busy} onClick={() => run(() => printCertificates(certInputs()))}>
            {t.results.printCertificates}
          </Button>
          <ul className="mt-2 flex max-h-[50vh] flex-col gap-1.5 overflow-y-auto scroll-thin">
            {certInputs().map((c) => (
              <li key={c.name + c.score} className="flex items-center gap-3 rounded-2xl bg-white/5 px-3 py-2">
                <span className="min-w-0 flex-1 truncate font-bold">{c.name}</span>
                {c.place && <span className="text-sm text-gold">{t.results.place(c.place)}</span>}
                <Button size="sm" variant="ghost" icon={<Download className="size-4" />} disabled={busy} onClick={() => run(() => downloadCertificate(c))}>
                  {t.results.downloadCertificate}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      </Dialog>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="glass flex items-center gap-3 rounded-3xl p-4">
      <span className="grid size-11 place-items-center rounded-2xl bg-white/8 text-cyan">{icon}</span>
      <div>
        <p className="text-sm text-muted">{label}</p>
        <p className="font-display text-2xl font-extrabold tabular-nums">{value}</p>
      </div>
    </div>
  );
}

function BoardTable({ rows }: { rows: Ranked<SessionParticipant>[] }) {
  return (
    <section className="glass overflow-hidden rounded-3xl print-page">
      <h2 className="px-5 pt-5 font-display text-2xl font-extrabold">{t.results.fullBoard}</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left">
          <thead className="text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="px-5 py-3">{t.game.rank}</th>
              <th className="px-2 py-3">{t.common.participant}</th>
              <th className="px-2 py-3 text-right">{t.terms.score}</th>
              <th className="px-2 py-3 text-right">{t.game.correctShort}</th>
              <th className="px-2 py-3 text-right">{t.terms.incorrectAnswer}</th>
              <th className="px-2 py-3 text-right">{t.game.streakShort}</th>
              <th className="px-5 py-3 text-right">{t.results.accuracy}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.item.id} className="border-t border-white/7">
                <td className="px-5 py-2.5 font-display font-extrabold tabular-nums">
                  {r.rank}
                  {r.tied && <span className="ml-1 text-xs text-warn">=</span>}
                </td>
                <td className="px-2 py-2.5">
                  <span className="flex items-center gap-2 font-bold">
                    <Avatar index={r.item.avatar} color={r.item.color} size={30} name={r.item.name} />
                    {r.item.name}
                  </span>
                </td>
                <td className="px-2 py-2.5 text-right font-display text-lg font-extrabold tabular-nums">{r.item.score}</td>
                <td className="px-2 py-2.5 text-right tabular-nums">{r.item.correct}</td>
                <td className="px-2 py-2.5 text-right tabular-nums">{r.item.incorrect}</td>
                <td className="px-2 py-2.5 text-right tabular-nums">{r.item.bestStreak}</td>
                <td className="px-5 py-2.5 text-right tabular-nums">{r.item.turns ? `${accuracy({ ...r.item, attempts: r.item.correct + r.item.incorrect + r.item.partial + r.item.skipped })}%` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function TeamTable({ teams }: { teams: Ranked<SessionTeam>[] }) {
  return (
    <section className="glass rounded-3xl p-5">
      <h2 className="mb-3 font-display text-2xl font-extrabold">{t.results.team}</h2>
      <ol className="flex flex-col gap-2">
        {teams.map((r) => (
          <li key={r.item.id} className="flex items-center gap-3 rounded-2xl bg-white/5 px-4 py-3">
            <span className="font-display text-xl font-extrabold tabular-nums">{r.rank}</span>
            <span className="size-5 rounded-full" style={{ background: r.item.color }} />
            <span className="flex-1 font-bold">{r.item.name}</span>
            <span className="text-sm text-muted">
              {r.item.correct} {t.game.correctShort.toLowerCase()}
            </span>
            <span className="font-display text-2xl font-extrabold tabular-nums">{r.item.score}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
