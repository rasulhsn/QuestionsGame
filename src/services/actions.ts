import type { Session } from '../types';
import { db } from '../db/db';
import { seedDemo, DEMO_GROUP_ID, buildDemoGroup } from '../db/demo';
import { sessionsRepo } from '../db/repo';
import { createSession } from '../engine/setup';
import { defaultRules } from '../engine/rules';
import { resetForReplay } from '../engine/game';
import { sample } from '../lib/random';
import { navigate, routes } from '../store/router';
import { usePrefs } from '../store/prefs';
import { uid } from '../lib/id';
import { t } from '../i18n/az';

export async function startDemoGame(): Promise<void> {
  await seedDemo();
  const group = (await db.groups.get(DEMO_GROUP_ID)) ?? buildDemoGroup();
  const all = (await db.questions.toArray()).filter((q) => q.isDemo);
  const questions = sample(all, Math.min(all.length, 16));
  const rules = defaultRules('classic', usePrefs.getState().defaultSpinSeconds);
  rules.rounds = 1;
  rules.timerSeconds = 30;
  const roster = group.participants.slice(0, 8);
  const s = createSession({
    name: t.home.demoGame,
    className: '6A',
    subject: 'Riyaziyyat',
    mode: 'classic',
    theme: usePrefs.getState().defaultTheme,
    roster,
    teams: [],
    questions,
    rules,
    isDemo: true,
  });
  await sessionsRepo.save(s);
  navigate(routes.game(s.id));
}

export async function replaySession(s: Session): Promise<Session> {
  const copy: Session = { ...structuredClone(s), id: uid(), createdAt: Date.now(), name: s.name };
  const fresh = resetForReplay(copy);
  await sessionsRepo.save(fresh);
  return fresh;
}

export function sessionStatus(s: Session): { label: string; color: string } {
  if (s.status === 'draft') return { label: t.sessions.statusDraft, color: '#A8B2D8' };
  if (s.status === 'finished') return { label: t.sessions.statusFinished, color: '#20D99A' };
  if (s.game.phase === 'PAUSED') return { label: t.sessions.statusPaused, color: '#FF9F45' };
  return { label: t.sessions.statusActive, color: '#25D9FF' };
}

export function openSession(s: Session): void {
  if (s.status === 'draft') navigate(routes.draft(s.id));
  else if (s.status === 'finished') navigate(routes.results(s.id));
  else navigate(routes.game(s.id));
}
