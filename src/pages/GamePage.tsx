import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ChevronRight,
  Eye,
  EyeOff,
  Flag,
  Home,
  KeyRound,
  ListOrdered,
  MonitorUp,
  Pause,
  Play,
  SkipForward,
  Undo2,
  Users,
} from 'lucide-react';
import type { Session } from '../types';
import * as G from '../engine/game';
import { answerText } from '../engine/question';
import { useGame, presenterUrl } from '../store/game';
import { navigate, routes } from '../store/router';
import { confirmDialog, notify, useUI } from '../store/ui';
import { usePrefs } from '../store/prefs';
import { useGlobalShortcuts, isTypingTarget } from '../lib/shortcuts';
import { applyThemeToDocument } from '../theme/themes';
import { sound } from '../audio/sound';
import { t } from '../i18n/az';
import { Button, Dialog, EmptyState, IconButton, Spinner, cx } from '../components/ui';
import { HeaderTools } from '../components/AppShell';
import { LogoMark } from '../components/Logo';
import { Avatar } from '../components/Avatar';
import { MathText } from '../components/MathText';
import { Ambient } from '../effects/Ambient';
import { StageCenter, TurnBadge, visiblePhase } from '../game/Stage';
import { TimerRing, useTimerRemaining, useTimerSounds } from '../game/TimerRing';
import { Leaderboard } from '../game/Leaderboard';
import { AnswerControls, Lifelines, QuestionTools } from '../game/AnswerControls';
import { AddQuestionsDialog, FullBoardDialog, OutOfQuestionsDialog, ParticipantsDialog } from '../game/GameDialogs';
import { sessionsRepo } from '../db/repo';

const REVEAL_DELAY = 1500;
const REVEAL_ANIM = 800;

export default function GamePage({ id }: { id: string }) {
  const { session, publicState: ps, status, load, unload } = useGame();
  useGlobalShortcuts();

  useEffect(() => {
    void load(id);
    return () => unload();
  }, [id, load, unload]);

  useEffect(() => {
    if (session) applyThemeToDocument(session.theme);
  }, [session?.theme]); // eslint-disable-line react-hooks/exhaustive-deps

  if (status === 'loading' || status === 'idle') return <Spinner label={t.game.loading} />;
  if (status === 'notFound' || status === 'corrupted' || !session || !ps)
    return (
      <div className="app-bg grid min-h-dvh place-items-center p-6">
        <EmptyState
          icon={<Flag className="size-8" />}
          title={status === 'corrupted' ? t.game.corrupted : t.game.notFound}
          action={
            <div className="flex gap-2">
              {status === 'corrupted' && (
                <Button
                  variant="danger"
                  onClick={async () => {
                    await sessionsRepo.remove(id);
                    navigate(routes.sessions, true);
                  }}
                >
                  {t.game.deleteCorrupted}
                </Button>
              )}
              <Button variant="primary" icon={<Home className="size-5" />} onClick={() => navigate(routes.home)}>
                {t.nav.home}
              </Button>
            </div>
          }
        />
      </div>
    );
  return <GameScreen s={session} />;
}

function GameScreen({ s }: { s: Session }) {
  const ps = useGame((st) => st.publicState)!;
  const run = useGame((st) => st.run);
  const undo = useGame((st) => st.undo);
  const presenter = useGame((st) => st.presenterConnected);
  const setHideScores = useGame((st) => st.setHideScores);
  const showKeypad = usePrefs((p) => p.showKeypad);
  const g = s.game;
  const phase = g.phase;
  const vPhase = visiblePhase(ps);

  const [participantsOpen, setParticipantsOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [boardOpen, setBoardOpen] = useState(false);
  const [blockedOpen, setBlockedOpen] = useState(false);
  const [oqDismissed, setOqDismissed] = useState(false);
  const [keyPeek, setKeyPeek] = useState(false);

  // ── sequencing: selected → reveal → awaiting ──
  useEffect(() => {
    if (phase === 'RESULT_SELECTED') {
      const h = window.setTimeout(() => run(G.beginReveal, 'reveal'), REVEAL_DELAY);
      return () => clearTimeout(h);
    }
    if (phase === 'QUESTION_REVEAL') {
      const h = window.setTimeout(() => run(G.finishReveal), REVEAL_ANIM);
      return () => clearTimeout(h);
    }
  }, [phase, g.turn?.id, run]);

  // a refresh during the spin: finish as soon as its scheduled end has passed
  useEffect(() => {
    if (phase !== 'SPINNING' || !g.spin) return;
    const end = g.spin.startedAt + g.spin.durationMs;
    const wait = Math.max(0, end - Date.now()) + 600; // fallback in case the renderer never reports the end
    const h = window.setTimeout(() => run(G.completeSpin, 'stop'), wait);
    return () => clearTimeout(h);
  }, [phase, g.spin, run]);

  const onSpinEnd = useCallback(() => {
    run(G.completeSpin, 'stop');
  }, [run]);

  // ── timer: authoritative expiry check + countdown sounds ──
  const remaining = useTimerRemaining(g.timer);
  // in dual-screen mode these are forwarded to the presenter by the sound engine
  useTimerSounds(g.timer, remaining, s.rules.soundEffects && s.rules.timerTicking);
  useEffect(() => {
    if (g.timer.running && remaining <= 0) run(G.checkTimer);
  }, [remaining, g.timer.running, run]);

  // ── feedback sounds and auto-advance ──
  const lastEval = useRef<string | null>(g.turn?.evaluation ? g.turn.id + g.turn.questionId : null);
  useEffect(() => {
    const ev = g.turn?.evaluation;
    if (!ev || !g.turn) return;
    const key = g.turn.id + g.turn.questionId;
    if (lastEval.current === key) return;
    lastEval.current = key;
    if (!s.rules.soundEffects) return;
    // manual marks already played their sound through run(); automatic checks play here
    if (ev.auto) sound.play(ev.result === 'correct' ? 'correct' : ev.result === 'partial' ? 'partial' : 'incorrect');
    if (ev.result === 'correct' && g.turn.golden) sound.play('golden');
  }, [g.turn?.evaluation, g.turn, s.rules.soundEffects]);

  const [autoLeft, setAutoLeft] = useState<number | null>(null);
  useEffect(() => {
    if (phase !== 'ANSWER_FEEDBACK' || !s.rules.autoAdvance) {
      setAutoLeft(null);
      return;
    }
    let left = s.rules.autoAdvanceSeconds;
    setAutoLeft(left);
    const h = window.setInterval(() => {
      left -= 1;
      setAutoLeft(left);
      if (left <= 0) {
        clearInterval(h);
        run(G.nextTurn, 'leaderboard');
      }
    }, 1000);
    return () => clearInterval(h);
  }, [phase, g.turn?.id, s.rules.autoAdvance, s.rules.autoAdvanceSeconds, run]);

  // ── round / finish notifications ──
  const lastRound = useRef(g.round);
  useEffect(() => {
    if (g.round > lastRound.current && phase !== 'FINISHED') {
      notify(t.game.roundComplete(lastRound.current), 'success');
      if (s.rules.soundEffects) sound.play('round');
    }
    lastRound.current = g.round;
  }, [g.round, phase, s.rules.soundEffects]);

  useEffect(() => {
    if (phase !== 'FINISHED') return;
    if (s.rules.soundEffects) sound.play('complete');
    const h = window.setTimeout(() => navigate(routes.results(s.id), true), 900);
    return () => clearTimeout(h);
  }, [phase, s.id, s.rules.soundEffects]);

  useEffect(() => setOqDismissed(false), [g.outOfQuestions]);

  // ── actions ──
  const spin = () => run(G.startSpin, 'spinStart');
  const next = () => run(G.nextTurn, 'leaderboard');
  const skipTurn = async () => {
    if (!G.canSkipTurn(s)) return;
    const ok = await confirmDialog({ title: t.terms.skipTurn, message: t.game.skipTurnConfirm, confirmLabel: t.terms.skipTurn });
    if (ok && run(G.skipTurn)) notify(t.game.turnSkipped, 'info');
  };
  const finish = async () => {
    const left = G.remainingInRound(s);
    const ok = await confirmDialog({
      title: t.terms.finishGame,
      message: left > 0 && phase !== 'FINISHED' ? t.game.finishConfirmIncomplete(left) : t.game.finishConfirm,
      confirmLabel: t.terms.finishGame,
      danger: true,
    });
    if (ok) run(G.finishGame);
  };
  const togglePause = () => (phase === 'PAUSED' ? run(G.resumeGame) : run(G.pauseGame));
  const openPresenter = () => {
    const w = window.open(presenterUrl(s.id), `bilik-carxi-present-${s.id}`, 'popup,width=1280,height=760');
    if (!w) setBlockedOpen(true);
    else notify(t.game.presenterHint, 'info');
  };

  // ── keyboard ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isTypingTarget(e.target) || useUI.getState().dialogDepth > 0) return;
      const cur = useGame.getState().session;
      if (!cur) return;
      const ph = cur.game.phase;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (ph === 'READY') run(G.startSpin, 'spinStart');
        else if (ph === 'ANSWER_FEEDBACK') run(G.nextTurn, 'leaderboard');
      } else if (e.key === 'Enter') {
        if (ph === 'AWAITING_ANSWER' && cur.game.turn?.response && !cur.game.turn.evaluation) {
          e.preventDefault();
          run(G.submitResponse);
        } else if (ph === 'ANSWER_FEEDBACK') {
          e.preventDefault();
          run(G.nextTurn, 'leaderboard');
        }
      } else if (e.key === 'ArrowRight') {
        if (ph === 'ANSWER_FEEDBACK') run(G.nextTurn, 'leaderboard');
      } else if (e.key.toLowerCase() === 'p') {
        if ((ph === 'AWAITING_ANSWER' || ph === 'EVALUATING') && cur.game.timer.enabled && !cur.game.timer.expired) run(G.toggleTimer);
        else if (ph === 'PAUSED') run(G.resumeGame);
        else run(G.pauseGame);
      } else if (/^[1-8]$/.test(e.key) && ph === 'AWAITING_ANSWER') {
        const q = G.findQuestion(cur, cur.game.turn?.questionId);
        if (!q) return;
        const idx = Number(e.key) - 1;
        if (q.type === 'truefalse' && idx < 2) run((x) => G.toggleOption(x, idx === 0 ? 'true' : 'false'));
        else if ((q.type === 'single' || q.type === 'multiple') && q.options[idx]) run((x) => G.toggleOption(x, q.options[idx].id));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [run, undo]);

  const turnQuestion = G.findQuestion(s, g.turn?.questionId);
  const canChooseOptions = phase === 'AWAITING_ANSWER' && !!g.turn && !g.turn.evaluation && (turnQuestion?.type === 'single' || turnQuestion?.type === 'multiple' || turnQuestion?.type === 'truefalse');
  const upcoming = ps.upcoming.map((pid) => ps.participants.find((p) => p.id === pid) ?? ps.teams.find((tm) => tm.id === pid)).filter(Boolean);
  const roundLabel = s.mode === 'challenge' ? '' : `${t.terms.round} ${t.game.roundOf(Math.min(g.round, s.rules.rounds), s.rules.rounds)}`;

  return (
    <div className="app-bg relative grid h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden">
      <Ambient theme={s.theme} density={0.6} />

      {/* top bar */}
      <header className="relative z-10 flex items-center gap-3 border-b border-white/8 bg-ink/40 px-3 py-2 backdrop-blur-md sm:px-4">
        <button type="button" onClick={() => navigate(routes.home)} aria-label={t.nav.home} className="shrink-0 rounded-full">
          <LogoMark size={34} />
        </button>
        <div className="min-w-0 flex-1 lg:flex-none">
          <h1 className="truncate font-display text-lg font-extrabold leading-tight">{s.name}</h1>
          <p className="truncate text-xs text-muted">
            {t.modes[s.mode]}
            {s.className ? ` · ${s.className}` : ''}
          </p>
        </div>
        <div className="ml-2 hidden shrink-0 items-center gap-2 lg:flex">
          {roundLabel && <span className="rounded-full bg-white/8 px-3 py-1 text-sm font-bold">{roundLabel}</span>}
          {ps.remaining !== null && (
            <span className="rounded-full bg-white/8 px-3 py-1 text-sm font-bold">
              {t.terms.remainingQuestions}: <span className="tabular-nums text-cyan">{ps.remaining}</span>
            </span>
          )}
          {ps.manualMode && <span className="rounded-full bg-warn/15 px-3 py-1 text-sm font-bold text-warn">{t.game.manualMode}</span>}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
          <Button size="sm" variant={presenter ? 'success' : 'ghost'} icon={<MonitorUp className="size-4" />} onClick={openPresenter} title={presenter ? t.game.presenterConnected : t.game.openPresenter}>
            <span className="hidden lg:inline">{presenter ? t.game.presenterConnected : t.game.dualScreen}</span>
          </Button>
          <IconButton label={ps.hideScores ? t.game.showScores : t.game.hideScores} icon={ps.hideScores ? <EyeOff className="size-5" /> : <Eye className="size-5" />} onClick={() => setHideScores(!ps.hideScores)} />
          <IconButton label={t.game.participantsPanel} icon={<Users className="size-5" />} onClick={() => setParticipantsOpen(true)} />
          <IconButton label={phase === 'PAUSED' ? t.terms.resume : t.terms.pause} icon={phase === 'PAUSED' ? <Play className="size-5" /> : <Pause className="size-5" />} onClick={togglePause} />
          <span className="hidden sm:contents"><HeaderTools /></span>
          <Button size="sm" variant="danger" icon={<Flag className="size-4" />} onClick={finish}>
            <span className="hidden sm:inline">{t.terms.finishGame}</span>
          </Button>
        </div>
      </header>

      {/* main */}
      <main className="relative z-0 grid min-h-0 grid-cols-1 gap-3 p-3 md:grid-cols-[minmax(0,1fr)_280px] xl:grid-cols-[250px_minmax(0,1fr)_300px]">
        {/* left: turn + upcoming + lifelines */}
        <aside className="glass hidden min-h-0 flex-col gap-4 overflow-y-auto rounded-3xl p-4 xl:flex scroll-thin">
          <TurnBadge ps={ps} />
          {g.turn && s.participants.find((p) => p.id === g.turn!.participantId)?.streak ? (
            <p className="text-sm font-bold text-warn">{t.game.streak(s.participants.find((p) => p.id === g.turn!.participantId)!.streak)}</p>
          ) : null}
          <section>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-muted">{t.game.upcoming}</h3>
            {upcoming.length ? (
              <ol className="flex flex-col gap-1.5">
                {upcoming.slice(0, 6).map((u) =>
                  u && 'avatar' in u ? (
                    <li key={u.id} className="flex items-center gap-2 text-sm">
                      <Avatar index={u.avatar} color={u.color} size={26} name={u.name} />
                      <span className="truncate font-semibold">{u.name}</span>
                    </li>
                  ) : u ? (
                    <li key={u.id} className="flex items-center gap-2 text-sm">
                      <span className="size-4 rounded-full" style={{ background: u.color }} />
                      <span className="truncate font-semibold">{u.name}</span>
                    </li>
                  ) : null,
                )}
              </ol>
            ) : (
              <p className="text-sm text-faint">{s.mode === 'random' ? t.modeHint.random : t.game.noUpcoming}</p>
            )}
          </section>
          <Lifelines s={s} />
        </aside>

        {/* center stage */}
        <section className="relative flex min-h-0 flex-col" aria-label={t.a11y.wheel}>
          <StageCenter
            ps={ps}
            ticks={s.rules.soundEffects && !presenter}
            onSpinEnd={onSpinEnd}
            onSelect={canChooseOptions ? (oid) => run((x) => G.toggleOption(x, oid)) : undefined}
            locked={!canChooseOptions}
            overlay={
              vPhase === 'READY' && phase === 'READY' && ps.wheel.segments.length > 0 ? (
                <motion.button
                  type="button"
                  onClick={spin}
                  whileHover={{ scale: 1.06 }}
                  whileTap={{ scale: 0.94 }}
                  className="pointer-events-auto grid place-items-center rounded-full bg-gradient-to-b from-gold to-gold-2 text-center font-display font-extrabold leading-tight text-ink shadow-[0_0_40px_-4px_var(--color-gold)] ring-4 ring-white/30"
                  style={{ width: 'calc(min(100cqh / 5.44, 100cqw / 4.84) * 1.04)', height: 'calc(min(100cqh / 5.44, 100cqw / 4.84) * 1.04)', fontSize: 'calc(min(100cqh / 5.44, 100cqw / 4.84) * 0.17)' }}
                  aria-label={t.terms.spin}
                >
                  {t.terms.spin}
                </motion.button>
              ) : null
            }
          />
          {vPhase === 'READY' && (
            <div className="pointer-events-none absolute inset-x-0 top-1 flex justify-center xl:hidden">
              <div className="glass rounded-full px-4 py-1.5">
                <TurnBadge ps={ps} />
              </div>
            </div>
          )}
        </section>

        {/* right: timer + leaderboard */}
        <aside className="glass hidden min-h-0 flex-col gap-4 rounded-3xl p-4 md:flex">
          {g.timer.enabled && (vPhase === 'AWAITING_ANSWER' || vPhase === 'EVALUATING' || vPhase === 'ANSWER_FEEDBACK') && (
            <div className="flex justify-center">
              <TimerRing timer={g.timer} size={124} showPaused={phase === 'AWAITING_ANSWER' || phase === 'PAUSED'} />
            </div>
          )}
          <div className="min-h-0 flex-1">
            <Leaderboard ps={ps} compact={s.participants.length > 10} />
          </div>
          <Button size="sm" variant="ghost" icon={<ListOrdered className="size-4" />} onClick={() => setBoardOpen(true)}>
            {t.game.fullLeaderboard}
          </Button>
        </aside>
      </main>

      {/* bottom controls */}
      <footer className={cx('relative z-10 border-t border-white/8 bg-ink/70 px-3 py-3 backdrop-blur-xl sm:px-4', showKeypad && 'max-h-[46dvh] overflow-y-auto')}>
        <div className="flex flex-wrap items-start gap-3">
          <div className="flex min-w-0 flex-[1_1_18rem] flex-col gap-3">
            {phase === 'READY' && (
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="gold" size="lg" icon={<Play className="size-5" />} onClick={spin} disabled={!ps.wheel.segments.length}>
                  {t.terms.spin}
                </Button>
                <span className="text-sm text-muted">{t.game.spinHint}</span>
              </div>
            )}
            {phase === 'SPINNING' && <p className="py-2 font-display text-xl font-extrabold text-cyan">{t.game.spinning}</p>}
            {(phase === 'RESULT_SELECTED' || phase === 'QUESTION_REVEAL') && <p className="py-2 font-display text-xl font-extrabold text-gold">{t.game.reveal}</p>}
            <AnswerControls s={s} />
            <QuestionTools s={s} />
            {phase === 'ANSWER_FEEDBACK' && (
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" size="lg" iconRight={<ArrowRight className="size-5" />} onClick={next}>
                  {t.terms.nextParticipant}
                </Button>
                {autoLeft !== null && autoLeft > 0 && <span className="text-sm text-muted">{t.game.nextIn(autoLeft)}</span>}
                {g.turn && G.lifelineBlock(s, 'secondChance') === null && (
                  <Button variant="soft" onClick={() => run((x) => G.useLifeline(x, 'secondChance'), 'bonus')}>
                    {t.game.secondChanceOffer}
                  </Button>
                )}
                {G.canOfferBonusQuestion(s) && (
                  <Button variant="gold" onClick={() => run(G.offerBonusQuestion, 'bonus')}>
                    {t.game.bonusQuestionOffer}
                  </Button>
                )}
              </div>
            )}
            {phase === 'PAUSED' && (
              <Button variant="primary" size="lg" icon={<Play className="size-5" />} onClick={() => run(G.resumeGame)}>
                {t.terms.resume}
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {presenter && turnQuestion && (
              <Button size="sm" variant={keyPeek ? 'primary' : 'ghost'} icon={<KeyRound className="size-4" />} onClick={() => setKeyPeek((v) => !v)}>
                {t.game.teacherPanel}
              </Button>
            )}
            {G.canSkipTurn(s) && (
              <Button size="sm" variant="ghost" icon={<SkipForward className="size-4" />} onClick={skipTurn}>
                {t.terms.skipTurn}
              </Button>
            )}
            <Button size="sm" variant="ghost" icon={<Undo2 className="size-4" />} onClick={undo} disabled={!G.canUndo(s)} title="Ctrl+Z">
              {t.terms.undo}
            </Button>
          </div>
        </div>
        {presenter && keyPeek && turnQuestion && (
          <div className="mt-3 rounded-2xl border border-gold/40 bg-gold/8 p-3 text-sm">
            <p className="mb-1 text-xs font-bold uppercase tracking-widest text-gold">{t.game.teacherOnly}</p>
            <p>
              <span className="text-muted">{t.game.answerIs}: </span>
              <span className="font-bold">
                <MathText text={answerText(turnQuestion, 'ABCDEFGH', t.tf.true, t.tf.false) || t.game.noKeyAnswer} />
              </span>
            </p>
          </div>
        )}
      </footer>

      <OutOfQuestionsDialog
        s={s}
        open={phase === 'READY' && g.outOfQuestions && !oqDismissed && !addOpen}
        onClose={() => setOqDismissed(true)}
        onAdd={() => setAddOpen(true)}
        onFinish={() => run(G.finishGame)}
      />
      <AddQuestionsDialog s={s} open={addOpen} onClose={() => setAddOpen(false)} />
      <ParticipantsDialog s={s} open={participantsOpen} onClose={() => setParticipantsOpen(false)} />
      <FullBoardDialog ps={ps} open={boardOpen} onClose={() => setBoardOpen(false)} />
      <Dialog open={blockedOpen} onClose={() => setBlockedOpen(false)} title={t.game.openPresenter} icon={<MonitorUp className="size-6" />} size="sm">
        <p>{t.game.presenterBlocked}</p>
        <Button className="mt-4" variant="primary" iconRight={<ChevronRight className="size-5" />} onClick={() => { setBlockedOpen(false); openPresenter(); }}>
          {t.terms.tryAgain}
        </Button>
      </Dialog>
    </div>
  );
}
