import { useMemo, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, CheckCircle2, Clock, Download, FileSpreadsheet, MinusCircle, SkipForward, Table2, Trophy, XCircle } from 'lucide-react';
import type { Session } from '../types';
import { db } from '../db/db';
import { accuracy, sessionStats, type Tally } from '../engine/stats';
import { exportLogCsv, exportResultsCsv, exportResultsExcel } from '../io/results';
import { navigate, routes } from '../store/router';
import { notify } from '../store/ui';
import { t, formatDate, formatDuration, formatNumber } from '../i18n/az';
import { Button, EmptyState, Panel, Spinner, cx } from '../components/ui';
import { Avatar } from '../components/Avatar';
import { MathText } from '../components/MathText';

// Status colours (fixed reference status steps; validated for CVD separation and
// >=3:1 contrast on the dark panel). Always paired with an icon and a text label.
const STATUS = {
  correct: { color: '#0aac23', icon: CheckCircle2, label: t.history.correct },
  partial: { color: '#fbb315', icon: MinusCircle, label: t.history.partial },
  incorrect: { color: '#dc3c3d', icon: XCircle, label: t.history.incorrect },
  skipped: { color: '#8a90ad', icon: SkipForward, label: t.history.skipped },
} as const;
type StatusKey = keyof typeof STATUS;
const ORDER: StatusKey[] = ['correct', 'partial', 'incorrect', 'skipped'];
const BAR = '#25D9FF'; // single-series bars: one hue

export default function StatsPage({ id }: { id: string }) {
  const s = useLiveQuery(() => db.sessions.get(id), [id]);
  if (s === undefined) return <Spinner />;
  if (!s) return <EmptyState icon={<Trophy className="size-8" />} title={t.game.notFound} action={<Button onClick={() => navigate(routes.history)}>{t.history.back}</Button>} />;
  return <Stats s={s} />;
}

function Stats({ s }: { s: Session }) {
  const st = useMemo(() => sessionStats(s), [s]);
  const fullText = (q: { questionId: string | null; text: string }) => s.questions.find((x) => x.id === q.questionId)?.text ?? q.text;
  const maxScore = Math.max(1, ...st.individual.map((r) => Math.abs(r.item.score)));
  const safe = (fn: () => Promise<void> | void) => async () => {
    try {
      await fn();
    } catch {
      notify(t.errors.generic, 'error');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <Button variant="ghost" size="sm" icon={<ArrowLeft className="size-4" />} onClick={() => navigate(routes.history)}>
            {t.history.back}
          </Button>
          <h1 className="mt-2 font-display text-3xl font-extrabold">{t.history.resultsOf(s.name)}</h1>
          <p className="text-muted">
            {formatDate(s.game.finishedAt ?? s.updatedAt)} · {t.modes[s.mode]}
            {s.className ? ` · ${s.className}` : ''}
          </p>
        </div>
        <Button icon={<Trophy className="size-5" />} onClick={() => navigate(routes.results(s.id))}>
          {t.history.viewResults}
        </Button>
        <Button icon={<FileSpreadsheet className="size-5" />} onClick={safe(() => exportResultsExcel(s))}>
          {t.history.exportExcel}
        </Button>
        <Button icon={<Download className="size-5" />} onClick={safe(() => exportResultsCsv(s))}>
          {t.history.exportCsv}
        </Button>
        <Button variant="ghost" icon={<Download className="size-5" />} onClick={safe(() => exportLogCsv(s))}>
          {t.history.perQuestion} (CSV)
        </Button>
      </div>

      {/* headline numbers */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label={t.history.totalParticipants} value={formatNumber(st.participants)} />
        <Tile label={t.history.totalQuestions} value={formatNumber(st.questionsAsked)} />
        <Tile label={t.history.accuracy} value={`${st.accuracy}%`} />
        <Tile label={t.history.duration} value={formatDuration(st.durationMs)} icon={<Clock className="size-5" />} />
      </div>

      {/* outcome distribution: one segmented bar */}
      <Panel className="flex flex-col gap-4 p-5">
        <h2 className="font-display text-xl font-extrabold">{t.history.stats}</h2>
        <OutcomeBar tally={st.totals} />
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel className="flex flex-col gap-3 p-5">
          <h2 className="font-display text-xl font-extrabold">{t.history.byCategory}</h2>
          <AccuracyBars rows={st.byCategory.map((c) => ({ label: c.label || t.history.noCategory, tally: c.tally }))} />
        </Panel>
        <Panel className="flex flex-col gap-3 p-5">
          <h2 className="font-display text-xl font-extrabold">{t.history.byDifficulty}</h2>
          <AccuracyBars rows={st.byDifficulty.map((d) => ({ label: d.label, tally: d.tally }))} />
        </Panel>
      </div>

      <Panel className="flex flex-col gap-3 p-5">
        <h2 className="font-display text-xl font-extrabold">{t.history.individual}</h2>
        <ul className="flex flex-col gap-1.5">
          {st.individual.map((r) => {
            const tally: Tally = { attempts: r.item.correct + r.item.incorrect + r.item.partial + r.item.skipped, correct: r.item.correct, incorrect: r.item.incorrect, partial: r.item.partial, skipped: r.item.skipped };
            return (
              <li
                key={r.item.id}
                className="grid grid-cols-[2rem_minmax(8rem,14rem)_1fr_auto] items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-white/5"
                title={`${r.item.name}: ${r.item.score} ${t.common.points} · ${t.history.correct} ${r.item.correct} · ${t.history.incorrect} ${r.item.incorrect} · ${t.history.accuracy} ${accuracy(tally)}%`}
              >
                <span className="text-right font-display font-extrabold tabular-nums text-muted">{r.rank}</span>
                <span className="flex min-w-0 items-center gap-2 font-bold">
                  <Avatar index={r.item.avatar} color={r.item.color} size={26} name={r.item.name} />
                  <span className="truncate">{r.item.name}</span>
                </span>
                <span className="h-3 rounded-r bg-white/5">
                  <span className="block h-full rounded-r-[4px]" style={{ width: `${(Math.max(0, r.item.score) / maxScore) * 100}%`, background: BAR }} />
                </span>
                <span className="w-14 text-right font-display font-extrabold tabular-nums">{r.item.score}</span>
              </li>
            );
          })}
        </ul>
      </Panel>

      <Panel className="flex flex-col gap-3 p-5">
        <h2 className="font-display text-xl font-extrabold">{t.history.mostMissed}</h2>
        {st.mostMissed.length === 0 ? (
          <p className="text-muted">{t.history.noMissed}</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {st.mostMissed.map((q, i) => (
              <li key={(q.questionId ?? 'v') + i} className="flex items-start gap-3 rounded-2xl bg-white/5 p-3">
                <span className="font-display font-extrabold text-muted">{i + 1}.</span>
                <span className="min-w-0 flex-1">{q.questionId ? <MathText text={fullText(q)} /> : t.history.verbal}</span>
                <span className="flex shrink-0 items-center gap-1 text-sm font-bold">
                  <XCircle className="size-4" style={{ color: STATUS.incorrect.color }} />
                  {q.incorrect} / {q.attempts}
                </span>
              </li>
            ))}
          </ol>
        )}
      </Panel>

      <PerQuestionTable rows={st.perQuestion.map((q) => ({ ...q, text: fullText(q) }))} />
    </div>
  );
}

function Tile({ label, value, icon }: { label: string; value: string; icon?: ReactNode }) {
  return (
    <Panel className="p-4">
      <p className="flex items-center gap-2 text-sm text-muted">
        {icon}
        {label}
      </p>
      <p className="font-display text-3xl font-extrabold tabular-nums">{value}</p>
    </Panel>
  );
}

function OutcomeBar({ tally }: { tally: Tally }) {
  const total = Math.max(1, tally.attempts);
  const parts = ORDER.map((k) => ({ k, n: tally[k] })).filter((p) => p.n > 0);
  return (
    <div className="flex flex-col gap-3">
      {/* 2px surface gap between segments; rounded outer ends */}
      <div className="flex h-7 gap-[2px] overflow-hidden rounded-[4px]" role="img" aria-label={ORDER.map((k) => `${STATUS[k].label}: ${tally[k]}`).join(', ')}>
        {parts.map((p) => (
          <div
            key={p.k}
            className="h-full transition-[filter] hover:brightness-125"
            style={{ width: `${(p.n / total) * 100}%`, background: STATUS[p.k].color }}
            title={`${STATUS[p.k].label}: ${p.n} (${Math.round((p.n / total) * 100)}%)`}
          />
        ))}
        {!parts.length && <div className="h-full w-full bg-white/5" />}
      </div>
      <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {ORDER.map((k) => {
          const Icon = STATUS[k].icon;
          return (
            <li key={k} className="flex items-center gap-2">
              <Icon className="size-4" style={{ color: STATUS[k].color }} aria-hidden />
              <span className="text-muted">{STATUS[k].label}</span>
              <span className="font-bold tabular-nums">
                {tally[k]} <span className="font-normal text-muted">({Math.round((tally[k] / total) * 100)}%)</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function AccuracyBars({ rows }: { rows: { label: string; tally: Tally }[] }) {
  if (!rows.length) return <p className="text-muted">{t.common.noData}</p>;
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((r) => {
        const acc = accuracy(r.tally);
        return (
          <li
            key={r.label}
            className="grid grid-cols-[minmax(6rem,10rem)_1fr_auto] items-center gap-3 rounded-xl px-1 py-1 hover:bg-white/5"
            title={`${r.label}: ${t.history.accuracy} ${acc}% · ${t.history.correct} ${r.tally.correct} · ${t.history.incorrect} ${r.tally.incorrect} · ${t.history.attempts} ${r.tally.attempts}`}
          >
            <span className="truncate text-sm font-bold">{r.label}</span>
            <span className="h-3 rounded-r bg-white/5">
              <span className="block h-full rounded-r-[4px]" style={{ width: `${acc}%`, background: BAR }} />
            </span>
            <span className="w-24 text-right text-sm tabular-nums">
              <span className="font-bold">{acc}%</span> <span className="text-muted">· {r.tally.attempts}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function PerQuestionTable({ rows }: { rows: ReturnType<typeof sessionStats>['perQuestion'] }) {
  const [open, setOpen] = useState(false);
  return (
    <Panel className="flex flex-col gap-3 p-5">
      <div className="flex items-center gap-3">
        <h2 className="mr-auto font-display text-xl font-extrabold">{t.history.perQuestion}</h2>
        <Button size="sm" variant="ghost" icon={<Table2 className="size-4" />} onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? t.common.less : t.common.showAll}
        </Button>
      </div>
      {open && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="py-2 pr-3">{t.common.question}</th>
                <th className="px-2 py-2">{t.game.category}</th>
                <th className="px-2 py-2 text-right">{t.history.attempts}</th>
                {ORDER.map((k) => (
                  <th key={k} className="px-2 py-2 text-right">
                    {STATUS[k].label}
                  </th>
                ))}
                <th className="py-2 pl-2 text-right">{t.history.accuracy}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((q, i) => (
                <tr key={(q.questionId ?? 'v') + i} className={cx('border-t border-white/7')}>
                  <td className="max-w-md py-2 pr-3">{q.questionId ? <MathText text={q.text} /> : t.history.verbal}</td>
                  <td className="px-2 py-2 text-muted">{q.category ?? '—'}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{q.attempts}</td>
                  {ORDER.map((k) => (
                    <td key={k} className="px-2 py-2 text-right tabular-nums">
                      {q[k]}
                    </td>
                  ))}
                  <td className="py-2 pl-2 text-right font-bold tabular-nums">{accuracy(q)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
