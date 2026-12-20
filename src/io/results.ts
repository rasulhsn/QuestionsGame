import type { Session } from '../types';
import { rankByScore } from '../engine/stats';
import { safeCell, slugify, toCsv } from '../lib/sanitize';
import { downloadBlob, downloadText, todayStamp } from '../lib/download';
import { formatDate, t } from '../i18n/az';

function resultRows(s: Session): (string | number)[][] {
  const teamName = (id: string | null) => s.teams.find((tm) => tm.id === id)?.name ?? '';
  return rankByScore(s.participants).map(({ item: p, rank }) => [
    rank,
    safeCell(p.name),
    safeCell(teamName(p.teamId)),
    p.score,
    p.correct,
    p.incorrect,
    p.partial,
    p.skipped,
    p.turns,
    p.bestStreak,
  ]);
}

const HEAD = () => [t.io.colRank, t.io.colName, t.io.colTeam, t.io.colScore, t.io.colCorrect, t.io.colIncorrect, t.io.colPartial, t.io.colSkipped, t.io.colTurns, t.io.colBestStreak];

function logRows(s: Session): (string | number)[][] {
  const name = (id: string) => s.participants.find((p) => p.id === id)?.name ?? '';
  return s.log.map((e) => [
    e.round,
    safeCell(name(e.participantId)),
    safeCell(e.questionText),
    safeCell(e.category ?? ''),
    e.difficulty ? t.difficulty[e.difficulty] : '',
    t.result[e.result],
    e.points,
    e.ms !== null ? Math.round(e.ms / 100) / 10 : '',
  ]);
}

const LOG_HEAD = () => [t.io.colRound, t.io.colName, t.io.colQuestion, t.io.colCategory, t.io.colDifficulty, t.io.colResult, t.io.colPoints, t.io.colTime];

export async function exportResultsExcel(s: Session): Promise<void> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const bold = (row: string[]) => row.map((value) => ({ value, fontWeight: 'bold' as const }));
  const info = [
    [{ value: s.name, fontWeight: 'bold' as const }],
    [`${t.common.date}: ${formatDate(s.game.finishedAt ?? s.updatedAt)}`],
    [`${t.wizard.summaryMode}: ${t.modes[s.mode]}`],
    [],
  ];
  const sheets = [
    { sheet: t.io.sheetResults, data: [...info, bold(HEAD()), ...resultRows(s)], columns: [{ width: 8 }, { width: 28 }, { width: 18 }, ...Array(7).fill({ width: 12 })] },
    { sheet: t.io.sheetLog, data: [bold(LOG_HEAD()), ...logRows(s)], columns: [{ width: 8 }, { width: 26 }, { width: 60 }, { width: 16 }, { width: 12 }, { width: 18 }, { width: 8 }, { width: 10 }] },
  ];
  if (s.teams.length) {
    sheets.splice(1, 0, {
      sheet: t.results.team.slice(0, 31),
      data: [bold([t.io.colRank, t.io.colTeam, t.io.colScore, t.io.colCorrect]), ...rankByScore(s.teams).map(({ item, rank }) => [rank, safeCell(item.name), item.score, item.correct])],
      columns: [{ width: 8 }, { width: 26 }, { width: 10 }, { width: 10 }],
    });
  }
  const blob = await writeXlsxFile(sheets).toBlob();
  downloadBlob(blob, `${slugify(t.io.resultsFile(s.name))}-${todayStamp()}.xlsx`);
}

export function exportResultsCsv(s: Session): void {
  downloadText(toCsv([HEAD(), ...resultRows(s)]), `${slugify(t.io.resultsFile(s.name))}-${todayStamp()}.csv`, 'text/csv');
}

export function exportLogCsv(s: Session): void {
  downloadText(toCsv([LOG_HEAD(), ...logRows(s)]), `${slugify(t.io.resultsFile(s.name))}-cavablar-${todayStamp()}.csv`, 'text/csv');
}
