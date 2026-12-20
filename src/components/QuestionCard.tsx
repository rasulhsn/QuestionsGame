import { useState } from 'react';
import { motion } from 'motion/react';
import { Check, Crown, Gift, Lightbulb, Maximize2, Sparkles, Users, X, ZoomIn } from 'lucide-react';
import type { Question } from '../types';
import type { PublicQuestion, PublicState } from '../sync/publicState';
import { MathText } from './MathText';
import { cx, Badge, Dialog } from './ui';
import { t, letter } from '../i18n/az';
import { useImageUrl } from '../lib/images';
import { hasAnswerKey, answerText, correctOptionIds } from '../engine/question';

export const OPTION_ACCENTS = ['#7955FF', '#25D9FF', '#FFCA45', '#FF5277', '#20D99A', '#FF8A3D', '#4C8DFF', '#E15BFF'];

export function previewFromQuestion(q: Question): { question: PublicQuestion; answer: PublicState['answer'] } {
  return {
    question: {
      turnId: q.id,
      number: null,
      text: q.text,
      type: q.type,
      options: q.type === 'single' || q.type === 'multiple' ? q.options.map((o) => ({ id: o.id, text: o.text })) : [],
      imageId: q.imageId,
      unit: q.unit,
      removed: [],
      hint: q.hint || null,
      hasKey: hasAnswerKey(q),
      golden: false,
      mystery: null,
      doubled: false,
      askFriend: false,
      isBonus: false,
      basePoints: q.points ?? 10,
      category: q.category || null,
      difficulty: q.difficulty,
      challenge: null,
      usedBonuses: [],
    },
    answer: hasAnswerKey(q)
      ? { text: answerText(q, 'ABCDEFGH', t.tf.true, t.tf.false), optionIds: q.type === 'truefalse' ? [String(q.tfAnswer)] : correctOptionIds(q), explanation: q.explanation || null }
      : null,
  };
}

export function QuestionImage({ imageId, compact }: { imageId: string; compact?: boolean }) {
  const url = useImageUrl(imageId);
  const [zoom, setZoom] = useState(false);
  if (!url) return <div className={cx('animate-pulse rounded-2xl bg-white/5', compact ? 'h-28' : 'h-48')} />;
  return (
    <>
      <button type="button" onClick={() => setZoom(true)} className="group relative mx-auto block overflow-hidden rounded-2xl border border-white/10 bg-white" aria-label={t.common.preview}>
        <img src={url} alt="" className={cx('mx-auto object-contain', compact ? 'max-h-32' : 'max-h-[34vh]')} />
        <span className="absolute right-2 top-2 rounded-lg bg-black/60 p-1.5 text-white opacity-80 transition group-hover:opacity-100">
          <ZoomIn className="size-5" />
        </span>
      </button>
      <Dialog open={zoom} onClose={() => setZoom(false)} title={t.common.preview} size="full" icon={<Maximize2 className="size-5" />}>
        <div className="flex items-center justify-center rounded-2xl bg-white p-2">
          <img src={url} alt="" className="max-h-[78vh] w-auto object-contain" />
        </div>
      </Dialog>
    </>
  );
}

type OptionState = 'idle' | 'selected' | 'correct' | 'wrong' | 'removed' | 'dim';

export function AnswerButton({
  index,
  label,
  text,
  state,
  onClick,
  disabled,
  large,
}: {
  index: number;
  label: string;
  text: string;
  state: OptionState;
  onClick?: () => void;
  disabled?: boolean;
  large?: boolean;
}) {
  const accent = OPTION_ACCENTS[index % OPTION_ACCENTS.length];
  const interactive = !!onClick && !disabled && state !== 'removed';
  const bg =
    state === 'correct'
      ? 'linear-gradient(135deg, rgba(32,217,154,0.95), rgba(14,160,110,0.95))'
      : state === 'wrong'
        ? 'linear-gradient(135deg, rgba(255,82,119,0.9), rgba(200,40,80,0.9))'
        : state === 'selected'
          ? `linear-gradient(135deg, ${accent}, ${accent}cc)`
          : 'linear-gradient(180deg, rgba(20,30,72,0.95), rgba(13,20,52,0.95))';
  return (
    <motion.button
      type="button"
      layout
      disabled={!interactive}
      onClick={onClick}
      aria-pressed={state === 'selected'}
      aria-label={`${t.a11y.optionLetter(label)}: ${text}`}
      whileTap={interactive ? { scale: 0.97 } : undefined}
      animate={state === 'wrong' ? { x: [0, -8, 8, -5, 5, 0] } : state === 'correct' ? { scale: [1, 1.04, 1] } : {}}
      transition={{ duration: 0.45 }}
      className={cx(
        'group relative flex w-full items-center gap-4 overflow-hidden rounded-2xl border-2 text-left transition-[border-color,filter,opacity]',
        large ? 'min-h-20 px-4 py-3 sm:min-h-24' : 'min-h-16 px-3 py-2.5',
        interactive && 'cursor-pointer hover:brightness-125',
        state === 'removed' && 'opacity-25',
        state === 'dim' && 'opacity-55',
      )}
      style={{ background: bg, borderColor: state === 'idle' || state === 'dim' ? `${accent}88` : state === 'selected' ? '#ffffff' : 'transparent', boxShadow: state === 'selected' ? `0 0 30px -4px ${accent}` : undefined }}
    >
      <span
        className={cx('flex shrink-0 items-center justify-center rounded-xl font-display font-black', large ? 'size-12 text-2xl sm:size-14 sm:text-3xl' : 'size-10 text-xl')}
        style={{ background: state === 'idle' || state === 'dim' ? `${accent}26` : 'rgba(255,255,255,0.22)', color: state === 'idle' || state === 'dim' ? accent : '#fff' }}
      >
        {state === 'correct' ? <Check className="size-7" strokeWidth={3} /> : state === 'wrong' ? <X className="size-7" strokeWidth={3} /> : label}
      </span>
      <span className={cx('min-w-0 flex-1 font-display font-bold text-white', large ? 'text-2xl sm:text-3xl' : 'text-lg', state === 'removed' && 'line-through')}>
        <MathText text={text} />
      </span>
    </motion.button>
  );
}

export interface QuestionCardProps {
  question: PublicQuestion;
  answer: PublicState['answer'];
  selected: string[];
  evaluated: boolean;
  participantName?: string;
  onSelect?: (optionId: string) => void;
  locked?: boolean;
  compact?: boolean;
  goldenMultiplier?: number;
  response?: { numeric: string; text: string };
}

export function QuestionCard({ question: q, answer, selected, evaluated, participantName, onSelect, locked, compact, goldenMultiplier = 2, response }: QuestionCardProps) {
  const correctIds = answer?.optionIds ?? [];
  const stateFor = (id: string): OptionState => {
    if (q.removed.includes(id)) return 'removed';
    const sel = selected.includes(id);
    if (answer && correctIds.length) {
      if (correctIds.includes(id)) return 'correct';
      if (sel && evaluated) return 'wrong';
      return evaluated ? 'dim' : sel ? 'selected' : 'idle';
    }
    return sel ? 'selected' : 'idle';
  };
  const large = !compact;
  const long = q.text.length > 160;
  return (
    <div className={cx('relative flex flex-col gap-4', q.golden && 'rounded-3xl')}>
      <div className="flex flex-wrap items-center gap-2">
        {participantName && (
          <span className="font-display text-base font-extrabold text-cyan sm:text-lg">
            {t.terms.currentTurn}: {participantName}
          </span>
        )}
        <span className="ml-auto flex flex-wrap items-center gap-2">
          {q.isBonus && (
            <Badge color="#E15BFF">
              <Gift className="size-3.5" /> {t.game.bonusQuestionBadge}
            </Badge>
          )}
          {q.golden && (
            <Badge color="#FFCA45">
              <Crown className="size-3.5" /> {t.game.goldenQuestion} ×{goldenMultiplier}
            </Badge>
          )}
          {q.doubled && (
            <Badge color="#25D9FF">
              <Sparkles className="size-3.5" /> {t.game.doubleActive}
            </Badge>
          )}
          {q.category && <Badge>{q.category}</Badge>}
          {q.difficulty && <Badge>{t.difficulty[q.difficulty]}</Badge>}
          <Badge color="#FFCA45">{t.game.worth(q.basePoints)}</Badge>
        </span>
      </div>

      {q.askFriend && (
        <div className="flex items-center gap-2 rounded-2xl border border-cyan/30 bg-cyan/10 px-4 py-2 text-[15px] font-semibold text-cyan">
          <Users className="size-5" /> {t.game.askFriendActive}
        </div>
      )}

      {q.type === null ? (
        <div className="py-4 text-center">
          <p className={cx('font-display font-extrabold text-white', large ? 'text-4xl sm:text-5xl' : 'text-2xl')}>{t.game.verbalQuestion}</p>
          <p className="mx-auto mt-3 max-w-xl text-muted">{t.game.verbalQuestionHint}</p>
        </div>
      ) : (
        <h2 className={cx('font-display font-extrabold leading-tight text-white', large ? (long ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl xl:text-5xl') : 'text-xl')}>
          <MathText text={q.text} />
        </h2>
      )}

      {q.imageId && <QuestionImage imageId={q.imageId} compact={compact} />}

      {(q.type === 'single' || q.type === 'multiple') && (
        <div className={cx('grid gap-3', q.options.length > 2 && 'sm:grid-cols-2')}>
          {q.options.map((o, i) => (
            <AnswerButton key={o.id} index={i} label={letter(i)} text={o.text} state={stateFor(o.id)} onClick={onSelect && !locked ? () => onSelect(o.id) : undefined} large={large} />
          ))}
        </div>
      )}

      {q.type === 'truefalse' && (
        <div className="grid grid-cols-2 gap-4">
          {(['true', 'false'] as const).map((v, i) => (
            <AnswerButton key={v} index={i === 0 ? 4 : 3} label={i === 0 ? 'D' : 'Y'} text={v === 'true' ? t.tf.true : t.tf.false} state={stateFor(v)} onClick={onSelect && !locked ? () => onSelect(v) : undefined} large={large} />
          ))}
        </div>
      )}

      {response && (q.type === 'numeric' || q.type === 'text' || q.type === 'math') && (response.numeric || response.text) && (
        <div className="rounded-2xl border border-white/12 bg-black/25 px-5 py-3">
          <p className="text-xs font-bold uppercase tracking-wider text-faint">{t.game.studentAnswer}</p>
          <p className="font-display text-3xl font-extrabold text-white">
            {q.type === 'numeric' ? response.numeric : <MathText text={q.type === 'math' && !response.text.includes('$') ? `$${response.text}$` : response.text} />}
            {q.type === 'numeric' && q.unit ? <span className="ml-2 text-xl text-muted">{q.unit}</span> : null}
          </p>
        </div>
      )}

      {q.hint && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex items-start gap-3 rounded-2xl border border-gold/30 bg-gold/10 px-4 py-3 text-[17px] text-gold-2">
          <Lightbulb className="mt-0.5 size-5 shrink-0" />
          <MathText text={q.hint} />
        </motion.div>
      )}

      {answer && (q.type === 'numeric' || q.type === 'text' || q.type === 'math' || (!correctIds.length && answer.text)) && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-success/40 bg-success/12 px-5 py-3">
          <p className="text-xs font-bold uppercase tracking-wider text-success">{t.game.answerIs}</p>
          <p className="font-display text-2xl font-extrabold text-white">
            <MathText text={answer.text} />
          </p>
        </motion.div>
      )}
      {answer?.explanation && (
        <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-3 text-[16px] leading-relaxed text-[#D9DEF5]">
          <span className="font-bold text-white">{t.game.explanation}: </span>
          <MathText text={answer.explanation} />
        </div>
      )}
    </div>
  );
}
