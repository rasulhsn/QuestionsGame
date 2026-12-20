// Public stage: everything students may see. Renders only from PublicState.
import { useEffect, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, Clock, Gift, MinusCircle, PauseCircle, SkipForward, Sparkles, XCircle } from 'lucide-react';
import type { PublicState } from '../sync/publicState';
import type { EvalResult } from '../types';
import { WheelStage } from '../wheel/WheelStage';
import { QuestionCard } from '../components/QuestionCard';
import { Avatar } from '../components/Avatar';
import { t, formatSigned } from '../i18n/az';
import { cx } from '../components/ui';
import { burst, celebrate } from '../effects/confetti';

export const WHEEL_PHASES = ['READY', 'SPINNING', 'RESULT_SELECTED'] as const;

export function visiblePhase(ps: PublicState) {
  return ps.phase === 'PAUSED' ? (ps.pausedFrom ?? 'READY') : ps.phase;
}

export function showsWheel(ps: PublicState): boolean {
  return (WHEEL_PHASES as readonly string[]).includes(visiblePhase(ps));
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Same encouraging message in every window for a given turn. */
export function feedbackMessage(result: EvalResult, key: string): string {
  const list = t.feedback[result];
  return list[hash(key) % list.length];
}

const RESULT_STYLE: Record<EvalResult, { color: string; icon: ReactNode; label: string }> = {
  correct: { color: '#20D99A', icon: <CheckCircle2 className="size-10" />, label: t.terms.correctAnswer },
  incorrect: { color: '#FF5277', icon: <XCircle className="size-10" />, label: t.terms.incorrectAnswer },
  partial: { color: '#FFCA45', icon: <MinusCircle className="size-10" />, label: t.game.markPartial },
  skipped: { color: '#A8B2D8', icon: <SkipForward className="size-10" />, label: t.breakdown.skipped },
  timeout: { color: '#FF9F45', icon: <Clock className="size-10" />, label: t.terms.timeUp },
};

export function actorInfo(ps: PublicState) {
  const p = ps.participants.find((x) => x.id === ps.actor.participantId) ?? null;
  const team = ps.teams.find((x) => x.id === ps.actor.teamId) ?? null;
  return { p, team };
}

export function TurnBadge({ ps, size = 'md' }: { ps: PublicState; size?: 'md' | 'lg' }) {
  const { p, team } = actorInfo(ps);
  if (!p && !team) return null;
  return (
    <AnimatePresence mode="popLayout">
      <motion.div
        key={(p?.id ?? '') + (team?.id ?? '')}
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 12 }}
        className="flex min-w-0 items-center gap-3"
      >
        {p && <Avatar index={p.avatar} color={p.color} size={size === 'lg' ? 64 : 48} name={p.name} ring />}
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-widest text-cyan">{team ? `${t.game.teamTurn}: ${team.name}` : t.terms.currentTurn}</p>
          <p className={cx('line-clamp-2 break-words font-display font-extrabold leading-tight', size === 'lg' ? 'text-3xl' : 'text-xl')}>{p?.name ?? team?.name}</p>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

export function FeedbackPanel({ ps, compact }: { ps: PublicState; compact?: boolean }) {
  const fb = ps.feedback;
  if (!fb || !ps.question) return null;
  const st = RESULT_STYLE[fb.result];
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9, y: 16 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 22 }}
      className="glass-strong flex flex-col gap-3 rounded-3xl p-4 sm:p-5"
      style={{ boxShadow: `0 0 0 2px ${st.color}55, 0 20px 60px -20px ${st.color}88` }}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-4">
        <span style={{ color: st.color }}>{st.icon}</span>
        <div className="min-w-0 flex-1">
          <p className={cx('font-display font-extrabold', compact ? 'text-2xl' : 'text-3xl')} style={{ color: st.color }}>
            {feedbackMessage(fb.result, ps.question.turnId)}
          </p>
          <p className="text-muted">{st.label}</p>
        </div>
        {!ps.hideScores && (
          <motion.span
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.25, type: 'spring', stiffness: 300, damping: 14 }}
            className="font-display text-4xl font-extrabold tabular-nums"
            style={{ color: fb.awarded > 0 ? '#FFCA45' : fb.awarded < 0 ? '#FF5277' : '#A8B2D8' }}
          >
            {formatSigned(fb.awarded)}
          </motion.span>
        )}
      </div>
      {!ps.hideScores && fb.breakdown.length > 1 && (
        <ul className="flex flex-col gap-1 border-t border-white/10 pt-2 text-sm">
          {fb.breakdown.map((b, i) => (
            <li key={i} className="flex justify-between gap-4">
              <span className="text-muted">{b.label}</span>
              <span className="font-bold tabular-nums">{formatSigned(b.points)}</span>
            </li>
          ))}
        </ul>
      )}
    </motion.div>
  );
}

function SelectedFlash({ ps }: { ps: PublicState }) {
  const seg = ps.wheel.winnerIndex !== null ? ps.wheel.segments[ps.wheel.winnerIndex] : null;
  if (!seg) return null;
  const p = seg.kind === 'participant' ? ps.participants.find((x) => x.id === seg.ref) : null;
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 18 }}
      className="pointer-events-none absolute inset-x-0 bottom-[6%] z-10 flex justify-center"
      aria-live="assertive"
    >
      <div className="glass-strong flex items-center gap-3 rounded-full px-6 py-3 shadow-[0_0_60px_-10px_var(--color-gold)]">
        <Sparkles className="size-6 text-gold" />
        {p && <Avatar index={p.avatar} color={p.color} size={40} name={p.name} />}
        <span className="font-display text-2xl font-extrabold sm:text-3xl">
          {t.game.selected} {p ? p.name : seg.kind === 'mystery' ? '?' : seg.label}
        </span>
      </div>
    </motion.div>
  );
}

/** Wheel or question area. `overlay` is placed at the wheel hub (spin button). */
export function StageCenter({
  ps,
  onSpinEnd,
  ticks,
  overlay,
  onSelect,
  locked = true,
  below,
}: {
  ps: PublicState;
  onSpinEnd?: () => void;
  ticks: boolean;
  overlay?: ReactNode;
  onSelect?: (id: string) => void;
  locked?: boolean;
  below?: ReactNode;
}) {
  const phase = visiblePhase(ps);
  const wheel = showsWheel(ps);
  const { p } = actorInfo(ps);
  const celebrated = useRef<string | null>(ps.feedback && ps.question ? ps.question.turnId : null);

  // celebrate once per evaluated turn (not on reload)
  useEffect(() => {
    if (!ps.feedback || !ps.question) return;
    const key = ps.question.turnId;
    if (celebrated.current === key) return;
    celebrated.current = key;
    if (ps.feedback.result === 'correct') {
      if (ps.question.golden || ps.feedback.awarded >= 30) celebrate(false);
      else burst({ count: 70, spread: 80 });
    }
  }, [ps.feedback, ps.question]);

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col">
      <AnimatePresence mode="wait" initial={false}>
        {wheel ? (
          <motion.div key="wheel" className="relative min-h-0 flex-1" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
            <WheelStage
              segments={ps.wheel.segments}
              rotation={ps.wheel.rotation}
              spin={ps.spin}
              highlight={phase === 'RESULT_SELECTED' ? ps.wheel.winnerIndex : null}
              theme={ps.theme}
              idleSpeed={phase === 'READY' ? 0.05 : 0}
              onSpinEnd={onSpinEnd}
              ticks={ticks}
              className="relative h-full w-full [container-type:size]"
            >
              {overlay && <div className="pointer-events-none absolute inset-0 grid place-items-center">{overlay}</div>}
            </WheelStage>
            {phase === 'RESULT_SELECTED' && <SelectedFlash ps={ps} />}
            {ps.wheel.segments.length === 0 && (
              <div className="absolute inset-0 grid place-items-center">
                <p className="glass rounded-2xl px-6 py-4 text-lg">{t.game.noWheelItems}</p>
              </div>
            )}
          </motion.div>
        ) : ps.question ? (
          <motion.div
            key={'q-' + ps.question.turnId}
            className="scroll-thin flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-1"
            initial={{ opacity: 0, y: 40, rotateX: -18 }}
            animate={{ opacity: 1, y: 0, rotateX: 0 }}
            exit={{ opacity: 0, y: -30 }}
            transition={{ type: 'spring', stiffness: 170, damping: 22 }}
            style={{ transformPerspective: 1200 }}
          >
            {ps.question.mystery && phase !== 'QUESTION_REVEAL' && (
              <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className="flex items-center gap-3 rounded-2xl border border-[#E15BFF]/40 bg-[#E15BFF]/12 px-4 py-3 font-bold">
                <Gift className="size-6 text-[#E15BFF]" />
                {t.game.mysteryReveal} {mysteryText(ps)}
              </motion.div>
            )}
            {ps.question.challenge && (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/6 px-4 py-2 font-bold">
                <span className="text-cyan">{t.game.challengeTitle}</span>
                <span className="ml-auto">{t.game.challengeSummary(ps.question.challenge.correct, ps.question.challenge.incorrect, ps.question.challenge.skipped)}</span>
              </div>
            )}
            <div className="glass-strong rounded-3xl p-5 sm:p-7">
              <QuestionCard
                question={ps.question}
                answer={ps.answer}
                selected={ps.response.selected}
                evaluated={!!ps.feedback}
                participantName={p?.name}
                onSelect={onSelect}
                locked={locked || !!ps.feedback}
                goldenMultiplier={ps.goldenMultiplier}
                response={ps.response.numeric || ps.response.text ? { numeric: ps.response.numeric, text: ps.response.text } : undefined}
              />
            </div>
            {phase === 'EVALUATING' && ps.evalNote && (
              <p className="rounded-2xl bg-warn/12 px-4 py-3 text-center font-bold text-warn">{t.game.resultPending}…</p>
            )}
            <FeedbackPanel ps={ps} />
            {below}
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {ps.phase === 'PAUSED' && (
          <motion.div
            key="pause"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-20 grid place-items-center rounded-3xl bg-ink/80 backdrop-blur-md"
          >
            <div className="flex flex-col items-center gap-3 text-center">
              <PauseCircle className="size-20 text-cyan" />
              <p className="font-display text-5xl font-extrabold">{t.game.paused}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function mysteryText(ps: PublicState): string {
  const m = ps.question?.mystery;
  if (!m) return '';
  if (m.kind === 'points') return t.mystery.points(m.points);
  if (m.kind === 'double') return t.mystery.double;
  return t.mystery.lifeline(t.bonus[m.lifeline]);
}
