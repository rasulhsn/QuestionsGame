import type { GameMode, GameRules, Question, RosterEntry, Session, SessionTeam, TeamTemplate, ThemeId } from '../types';
import { uid, clone } from '../lib/id';
import { initialGameState, startGame, toSessionParticipant, type Ctx, ctxNow } from './game';
import { normalizeRules } from './rules';
import { t } from '../i18n/az';

export const SCHEMA_VERSION = 1;

export interface SetupInput {
  name: string;
  className: string;
  subject: string;
  teacherName?: string;
  mode: GameMode;
  theme: ThemeId;
  roster: RosterEntry[];
  teams: TeamTemplate[];
  questions: Question[];
  rules: GameRules;
  isDemo?: boolean;
}

export interface SetupCheck {
  errors: string[];
  warnings: string[];
  insufficient: { have: number; need: number; maxRounds: number } | null;
}

function categoriesOf(questions: Question[]): string[] {
  return [...new Set(questions.map((q) => q.category.trim()).filter(Boolean))];
}

export function checkSetup(i: SetupInput): SetupCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const active = i.roster.filter((r) => !r.absent);
  if (active.length === 0) errors.push(t.wizard.errNoParticipants);
  if ((i.mode === 'random' || i.mode === 'team') && active.length < 2) errors.push(t.wizard.errNeedTwoParticipants);
  const needsQ = i.mode === 'classic' || i.mode === 'team' || i.mode === 'category';
  if (needsQ && i.questions.length === 0) errors.push(t.wizard.errNoQuestions);
  if (i.mode === 'team') {
    const activeIds = new Set(active.map((r) => r.id));
    const usable = i.teams.filter((tm) => tm.memberIds.some((id) => activeIds.has(id)));
    if (usable.length < 2) errors.push(t.wizard.errTeams);
  }
  if (i.mode === 'category' && i.questions.length > 0 && categoriesOf(i.questions).length === 0) errors.push(t.wizard.errCategories);
  if (i.mode === 'quick') {
    if (i.rules.quickWheel === 'categories' && i.rules.quickCategories.length < 2) errors.push(t.wizard.errQuickCategories);
    if (i.rules.quickWheel === 'points' && i.rules.quickPoints.length < 2) errors.push(t.wizard.errQuickPoints);
  }
  if (active.length === 1 && i.mode !== 'random' && i.mode !== 'team') warnings.push(t.wizard.warnOneParticipant);

  let insufficient: SetupCheck['insufficient'] = null;
  const turnsPerRound = i.mode === 'team' ? i.teams.filter((tm) => tm.memberIds.length > 0).length : active.length;
  const usesQ = i.mode !== 'quick' && i.questions.length > 0 && i.mode !== 'challenge';
  if (usesQ && i.rules.repetition === 'none' && turnsPerRound > 0) {
    const need = turnsPerRound * i.rules.rounds;
    if (i.questions.length < need) {
      insufficient = { have: i.questions.length, need, maxRounds: Math.floor(i.questions.length / turnsPerRound) };
      if (i.questions.length < turnsPerRound) warnings.push(t.wizard.warnMoreParticipants);
    }
  }
  return { errors, warnings, insufficient };
}

export function createSession(i: SetupInput, ctx: Ctx = ctxNow(), start = true): Session {
  const rules = normalizeRules(i.rules, i.mode);
  const lifelines = rules.bonuses.enabled ? rules.bonuses.usesPerParticipant : 0;
  const teamOf = new Map<string, string>();
  const useTeams = i.mode === 'team';
  const teams: SessionTeam[] = useTeams
    ? i.teams
        .map((tm) => ({
          id: tm.id,
          name: tm.name,
          color: tm.color,
          memberIds: tm.memberIds.filter((id) => i.roster.some((r) => r.id === id)),
          memberCursor: 0,
          score: 0,
          turns: 0,
          correct: 0,
          incorrect: 0,
          partial: 0,
          skipped: 0,
          streak: 0,
          bestStreak: 0,
        }))
        .filter((tm) => tm.memberIds.length > 0)
    : [];
  teams.forEach((tm) => tm.memberIds.forEach((id) => teamOf.set(id, tm.id)));
  const roster = useTeams ? i.roster.filter((r) => teamOf.has(r.id)) : i.roster;
  const session: Session = {
    id: uid(),
    name: i.name.trim() || t.common.untitledGame,
    className: i.className.trim(),
    subject: i.subject.trim(),
    teacherName: (i.teacherName ?? '').trim().slice(0, 80),
    mode: i.mode,
    theme: i.theme,
    status: 'active',
    archived: false,
    isDemo: i.isDemo,
    createdAt: ctx.now,
    updatedAt: ctx.now,
    rules,
    participants: roster.map((r) => toSessionParticipant(r, teamOf.get(r.id) ?? null, lifelines)),
    teams,
    questions: i.mode === 'quick' ? [] : clone(i.questions),
    game: initialGameState(),
    log: [],
    undo: [],
    schemaVersion: SCHEMA_VERSION,
  };
  return start ? startGame(session, ctx) : session;
}

/** Splits participants into `count` balanced teams (sizes differ by at most one). */
export function balancedTeams(roster: RosterEntry[], count: number, names: string[], colors: string[], shuffled: RosterEntry[] = roster): TeamTemplate[] {
  const n = Math.max(2, Math.min(count, Math.max(2, roster.length)));
  const teams: TeamTemplate[] = Array.from({ length: n }, (_, k) => ({
    id: uid(),
    name: names[k] ?? `${t.game.team} ${k + 1}`,
    color: colors[k % colors.length],
    memberIds: [],
  }));
  // active participants first so attendance is balanced too
  const ordered = [...shuffled.filter((r) => !r.absent), ...shuffled.filter((r) => r.absent)];
  ordered.forEach((r, idx) => teams[idx % n].memberIds.push(r.id));
  return teams;
}
