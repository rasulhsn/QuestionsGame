import { motion } from 'motion/react';
import { Crown, EyeOff, Flame } from 'lucide-react';
import type { PublicState } from '../sync/publicState';
import { rankByScore } from '../engine/stats';
import { Avatar } from '../components/Avatar';
import { t, formatNumber } from '../i18n/az';
import { cx } from '../components/ui';

const MEDAL = ['#FFCA45', '#C9D3E8', '#E39A5B'];

export interface BoardRow {
  id: string;
  name: string;
  score: number;
  color: string;
  avatar: number | null;
  streak: number;
  correct: number;
  absent: boolean;
}

export function boardRows(ps: PublicState): BoardRow[] {
  if (ps.mode === 'team' && ps.teams.length) {
    return ps.teams.map((tm) => ({ id: tm.id, name: tm.name, score: tm.score, color: tm.color, avatar: null, streak: 0, correct: tm.correct, absent: false }));
  }
  return ps.participants.map((p) => ({ id: p.id, name: p.name, score: p.score, color: p.color, avatar: p.avatar, streak: p.streak, correct: p.correct, absent: p.absent }));
}

export function Leaderboard({ ps, limit, compact, title = true }: { ps: PublicState; limit?: number; compact?: boolean; title?: boolean }) {
  const ranked = rankByScore(boardRows(ps));
  const activeId = ps.mode === 'team' ? ps.actor.teamId : ps.actor.participantId;
  const shown = limit ? ranked.slice(0, limit) : ranked;
  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {title && (
        <h2 className="flex items-center gap-2 px-1 font-display text-lg font-extrabold">
          <Crown className="size-5 text-gold" />
          {t.terms.leaderboard}
          {ps.hideScores && (
            <span className="ml-auto flex items-center gap-1 text-xs font-bold text-muted">
              <EyeOff className="size-3.5" /> {t.game.hiddenScores}
            </span>
          )}
        </h2>
      )}
      <ol className="scroll-thin flex min-h-0 flex-col gap-1.5 overflow-y-auto pr-1" aria-label={t.terms.leaderboard}>
        {shown.map((r) => {
          const top = r.rank <= 3 && r.item.score > 0 && !ps.hideScores;
          const active = r.item.id === activeId;
          return (
            <motion.li
              layout
              key={r.item.id}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className={cx(
                'flex items-center gap-2.5 rounded-2xl px-2.5',
                compact ? 'py-1.5' : 'py-2',
                active ? 'bg-white/14 ring-1 ring-cyan/60' : 'bg-white/5',
                r.item.absent && 'opacity-45',
              )}
            >
              <span
                className={cx('grid size-7 shrink-0 place-items-center rounded-full text-sm font-extrabold tabular-nums', top ? 'text-ink' : 'bg-white/8 text-muted')}
                style={top ? { background: MEDAL[r.rank - 1] } : undefined}
                aria-label={`${t.game.rank}: ${r.rank}${r.tied ? ` (${t.results.tie})` : ''}`}
              >
                {r.rank}
              </span>
              {r.item.avatar !== null ? (
                <Avatar index={r.item.avatar} color={r.item.color} size={compact ? 28 : 34} name={r.item.name} />
              ) : (
                <span className="size-6 shrink-0 rounded-full" style={{ background: r.item.color }} aria-hidden />
              )}
              <span className={cx('min-w-0 flex-1 truncate font-bold', compact ? 'text-sm' : 'text-[15px]')}>{r.item.name}</span>
              {r.item.streak >= 3 && (
                <span className="flex items-center text-xs font-extrabold text-warn" title={t.game.streak(r.item.streak)}>
                  <Flame className="size-4" />
                  {r.item.streak}
                </span>
              )}
              {!ps.hideScores && (
                <motion.span key={r.item.score} initial={{ scale: 1.35, color: '#FFCA45' }} animate={{ scale: 1, color: '#FFFFFF' }} className="min-w-10 text-right font-display text-lg font-extrabold tabular-nums">
                  {formatNumber(r.item.score)}
                </motion.span>
              )}
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}
