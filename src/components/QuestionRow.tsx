import { memo } from 'react';
import { Copy, Eye, Image as ImageIcon, KeyRound, Pencil, Square, SquareCheck, Trash2, Timer } from 'lucide-react';
import type { Question } from '../types';
import { t } from '../i18n/az';
import { MathText } from './MathText';
import { Badge, IconButton, cx } from './ui';
import { hasAnswerKey } from '../engine/question';

const DIFF_COLORS = { easy: '#20D99A', medium: '#25D9FF', hard: '#FF9F45', expert: '#FF5277' } as const;

export const QuestionRow = memo(function QuestionRow({
  q,
  index,
  selected,
  onToggle,
  onPreview,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  q: Question;
  index?: number;
  selected: boolean;
  onToggle: () => void;
  onPreview?: () => void;
  onEdit?: () => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
}) {
  return (
    <li className={cx('flex items-start gap-3 rounded-2xl border px-3 py-3 transition', selected ? 'border-violet/60 bg-violet/12' : 'border-white/7 bg-white/[0.025] hover:bg-white/[0.05]')}>
      <button type="button" onClick={onToggle} aria-pressed={selected} aria-label={t.common.select} className="mt-0.5 shrink-0 rounded-lg text-muted hover:text-white">
        {selected ? <SquareCheck className="size-6 text-violet-2" /> : <Square className="size-6" />}
      </button>
      {index !== undefined && <span className="mt-0.5 w-7 shrink-0 text-right font-display text-sm font-bold tabular-nums text-faint">{index}</span>}
      <div className="min-w-0 flex-1">
        <button type="button" onClick={onPreview ?? onToggle} className="block w-full text-left">
          <MathText text={q.text || '—'} className="line-clamp-2 text-[15px] font-semibold text-white" />
        </button>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <Badge>{t.qtypeShort[q.type]}</Badge>
          {q.difficulty && <Badge color={DIFF_COLORS[q.difficulty]}>{t.difficulty[q.difficulty]}</Badge>}
          {q.category && <Badge color="#9B82FF">{q.category}</Badge>}
          {q.points ? <Badge color="#FFCA45">{t.bank.points(q.points)}</Badge> : null}
          {q.timeLimit ? (
            <Badge>
              <Timer className="size-3" /> {t.bank.seconds(q.timeLimit)}
            </Badge>
          ) : null}
          {q.imageId && (
            <Badge color="#25D9FF">
              <ImageIcon className="size-3" /> {t.bank.hasImage}
            </Badge>
          )}
          {!hasAnswerKey(q) && (
            <Badge color="#FF9F45">
              <KeyRound className="size-3" /> {t.bank.noAnswerKey}
            </Badge>
          )}
          {q.isDemo && <Badge>{t.common.demo}</Badge>}
        </div>
      </div>
      <div className="flex shrink-0 items-center">
        {onPreview && <IconButton size="sm" label={t.common.preview} icon={<Eye className="size-4" />} onClick={onPreview} />}
        {onEdit && <IconButton size="sm" label={t.common.edit} icon={<Pencil className="size-4" />} onClick={onEdit} />}
        {onDuplicate && <IconButton size="sm" label={t.common.duplicate} icon={<Copy className="size-4" />} onClick={onDuplicate} className="hidden sm:inline-flex" />}
        {onDelete && <IconButton size="sm" label={t.common.delete} icon={<Trash2 className="size-4" />} onClick={onDelete} className="hover:text-danger" />}
      </div>
    </li>
  );
});
