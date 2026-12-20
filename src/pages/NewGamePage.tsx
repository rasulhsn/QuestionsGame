import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  Dices,
  FileUp,
  Gauge,
  Layers,
  Play,
  Plus,
  Save,
  Shuffle,
  Sparkles,
  Swords,
  Timer,
  Trash2,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { db } from '../db/db';
import { groupsRepo, sessionsRepo } from '../db/repo';
import type { BonusRules, Difficulty, GameMode, GameRules, Question, RosterEntry, Session, TeamTemplate, ThemeId } from '../types';
import { t, compareAz, formatNumber } from '../i18n/az';
import { Badge, Button, Field, Input, NumberInput, Panel, Segmented, Select, Slider, Spinner, Toggle, cx } from '../components/ui';
import { ParticipantEditor } from '../components/ParticipantEditor';
import { QuestionFilterBar, applyFilters, emptyFilters, type QFilters } from '../components/QuestionFilters';
import { QuestionRow } from '../components/QuestionRow';
import { QuestionEditor } from '../components/QuestionEditor';
import { ImportQuestionsDialog } from '../components/ImportQuestionsDialog';
import { checkSetup, createSession, type SetupInput } from '../engine/setup';
import { defaultBonuses, defaultRules, normalizeRules, TIMER_PRESETS, clamp } from '../engine/rules';
import { THEMES, applyThemeToDocument } from '../theme/themes';
import { usePrefs } from '../store/prefs';
import { navigate, routes } from '../store/router';
import { confirmDialog, notify, promptDialog } from '../store/ui';
import { sample } from '../lib/random';
import { uid } from '../lib/id';
import { parseList } from '../lib/text';

const MODES: { id: GameMode; icon: ReactNode }[] = [
  { id: 'classic', icon: <Trophy className="size-6" /> },
  { id: 'random', icon: <Dices className="size-6" /> },
  { id: 'team', icon: <Users className="size-6" /> },
  { id: 'category', icon: <Layers className="size-6" /> },
  { id: 'difficulty', icon: <Gauge className="size-6" /> },
  { id: 'quick', icon: <Zap className="size-6" /> },
  { id: 'challenge', icon: <Swords className="size-6" /> },
];

const BONUS_KEYS: (keyof BonusRules & keyof typeof t.bonus)[] = ['double', 'extraTime', 'fifty', 'secondChance', 'changeQuestion', 'askFriend', 'bonusQuestion', 'golden', 'mystery'];
const DIFFS: Difficulty[] = ['easy', 'medium', 'hard', 'expert'];
const STEP_COUNT = 5;

export default function NewGamePage({ draftId, groupId }: { draftId: string | null; groupId: string | null }) {
  const prefs = usePrefs();
  const allQuestions = useLiveQuery(() => db.questions.toArray(), []);
  const collections = useLiveQuery(() => db.collections.toArray(), []);
  const groups = useLiveQuery(() => db.groups.toArray(), []);

  const [loaded, setLoaded] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(draftId);
  const [createdAt, setCreatedAt] = useState<number>(Date.now());
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [className, setClassName] = useState('');
  const [subject, setSubject] = useState('');
  const [teacherName, setTeacherName] = useState(() => usePrefs.getState().teacherName);
  // remember the teacher for the next game
  useEffect(() => {
    const h = window.setTimeout(() => usePrefs.getState().set({ teacherName: teacherName.trim() }), 400);
    return () => window.clearTimeout(h);
  }, [teacherName]);
  const [mode, setModeState] = useState<GameMode>('classic');
  const [theme, setTheme] = useState<ThemeId>(prefs.defaultTheme);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [teams, setTeams] = useState<TeamTemplate[]>([]);
  const [activeGroup, setActiveGroup] = useState<string | null>(groupId);
  const [questionIds, setQuestionIds] = useState<string[]>([]);
  const [collectionId, setCollectionId] = useState<string | null>(null);
  const [rules, setRules] = useState<GameRules>(() => defaultRules('classic', prefs.defaultSpinSeconds));
  const [fixAck, setFixAck] = useState(false);
  const [busy, setBusy] = useState(false);

  // ── initial load: draft or preselected group ──
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (draftId) {
        const s = await db.sessions.get(draftId);
        if (!cancelled && s) {
          setName(s.name === t.common.untitledGame ? '' : s.name);
          setClassName(s.className);
          setSubject(s.subject);
          if (s.teacherName) setTeacherName(s.teacherName);
          setModeState(s.mode);
          setTheme(s.theme);
          setRules(normalizeRules(s.rules, s.mode));
          setCreatedAt(s.createdAt);
          if (s.draft) {
            setStep(clamp(s.draft.step, 0, STEP_COUNT - 1));
            setRoster(s.draft.roster);
            setTeams(s.draft.teams);
            setQuestionIds(s.draft.questionIds);
            setCollectionId(s.draft.collectionId);
            setActiveGroup(s.draft.groupId);
          }
        } else if (!cancelled) {
          setSessionId(null);
        }
      } else if (groupId) {
        const g = await db.groups.get(groupId);
        if (!cancelled && g) {
          setRoster(structuredClone(g.participants));
          setTeams(structuredClone(g.teams));
          setClassName(g.name);
        }
      }
      if (!cancelled) setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [draftId, groupId]);

  useEffect(() => {
    applyThemeToDocument(theme);
    return () => applyThemeToDocument(usePrefs.getState().defaultTheme);
  }, [theme]);

  const setMode = (m: GameMode) => {
    setModeState(m);
    setRules((r) => {
      const base = defaultRules(m, r.spinSeconds);
      // keep teacher's scoring/timer choices, but apply mode-specific defaults where they matter
      return normalizeRules(
        {
          ...r,
          rounds: m === 'challenge' ? 1 : r.rounds,
          timerSeconds: m === 'challenge' ? 0 : r.timerSeconds || (mode === 'challenge' ? base.timerSeconds : r.timerSeconds),
          repetition: m === 'quick' ? 'always' : r.repetition === 'always' && mode === 'quick' ? 'none' : r.repetition,
        },
        m,
      );
    });
  };

  const patch = (p: Partial<GameRules>) => setRules((r) => ({ ...r, ...p }));
  const patchBonus = (p: Partial<BonusRules>) => setRules((r) => ({ ...r, bonuses: { ...r.bonuses, ...p } }));

  const questionMap = useMemo(() => new Map((allQuestions ?? []).map((q) => [q.id, q])), [allQuestions]);
  const selectedQuestions = useMemo(() => questionIds.map((id) => questionMap.get(id)).filter((q): q is Question => !!q), [questionIds, questionMap]);

  const input: SetupInput = {
    name,
    className,
    subject,
    teacherName,
    mode,
    theme,
    roster,
    teams,
    questions: mode === 'quick' ? [] : selectedQuestions,
    rules,
  };
  const check = checkSetup(input);
  useEffect(() => setFixAck(false), [check.insufficient?.need, check.insufficient?.have]);

  const stepErrors = (i: number): string[] => {
    if (i === 1) return check.errors.filter((e) => [t.wizard.errNoParticipants, t.wizard.errNeedTwoParticipants, t.wizard.errTeams].includes(e));
    if (i === 2) return check.errors.filter((e) => [t.wizard.errNoQuestions, t.wizard.errCategories].includes(e));
    if (i === 3) return check.errors.filter((e) => [t.wizard.errQuickCategories, t.wizard.errQuickPoints].includes(e));
    return [];
  };

  const buildDraft = (): Session => {
    const s = createSession(input, { now: Date.now(), rng: Math.random }, false);
    s.id = sessionId ?? s.id;
    s.status = 'draft';
    s.createdAt = createdAt;
    s.questions = [];
    s.draft = { step, groupId: activeGroup, roster, teams, questionIds, collectionId };
    return s;
  };

  const saveDraft = async (silent = false) => {
    const s = buildDraft();
    await sessionsRepo.save(s);
    setSessionId(s.id);
    if (!silent) notify(t.wizard.draftSaved, 'success');
    return s;
  };

  // auto-save existing drafts quietly when moving between steps
  const autosaveRef = useRef(false);
  useEffect(() => {
    if (!loaded) return;
    if (!autosaveRef.current) {
      autosaveRef.current = true;
      return;
    }
    if (sessionId) void saveDraft(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const start = async () => {
    if (check.errors.length || busy) return;
    if (check.insufficient && !fixAck) {
      notify(t.wizard.chooseFix, 'warning');
      return;
    }
    setBusy(true);
    try {
      const s = createSession(input);
      if (sessionId) s.id = sessionId;
      s.createdAt = createdAt;
      delete s.draft;
      await sessionsRepo.save(s);
      await sessionsRepo.flush();
      navigate(routes.game(s.id), true);
    } finally {
      setBusy(false);
    }
  };

  const discard = async () => {
    if (!sessionId) return navigate(routes.home);
    const ok = await confirmDialog({ title: t.wizard.discardDraft, message: t.sessions.deleteConfirm(name.trim() || t.common.untitledGame), danger: true, confirmLabel: t.common.delete });
    if (!ok) return;
    await sessionsRepo.remove(sessionId);
    navigate(routes.home, true);
  };

  if (!loaded || !allQuestions || !collections || !groups) return <Spinner />;

  const goNext = () => {
    const errs = stepErrors(step);
    if (errs.length) {
      notify(errs[0], 'warning');
      return;
    }
    setStep((s) => Math.min(STEP_COUNT - 1, s + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="flex flex-col gap-6 pb-28">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-cyan">{t.wizard.stepOf(step + 1, STEP_COUNT)}</p>
          <h1 className="font-display text-3xl font-extrabold sm:text-4xl">{t.wizard.title}</h1>
        </div>
        <div className="flex gap-2">
          {sessionId && (
            <Button variant="ghost" icon={<Trash2 className="size-5" />} onClick={discard}>
              {t.wizard.discardDraft}
            </Button>
          )}
          <Button icon={<Save className="size-5" />} onClick={() => saveDraft()}>
            {t.wizard.saveDraft}
          </Button>
        </div>
      </header>

      <nav aria-label={t.wizard.title}>
        <ol className="grid grid-cols-5 gap-2">
          {t.wizard.steps.map((label, i) => {
            const done = i < step;
            const errs = i < step ? stepErrors(i) : [];
            return (
              <li key={label}>
                <button
                  type="button"
                  onClick={() => setStep(i)}
                  aria-current={i === step ? 'step' : undefined}
                  className={cx(
                    'group flex w-full flex-col gap-2 rounded-2xl p-2 text-left transition sm:p-3',
                    i === step ? 'bg-white/10' : 'hover:bg-white/6',
                  )}
                >
                  <span className={cx('h-1.5 rounded-full transition', i <= step ? 'bg-gradient-to-r from-violet to-cyan' : 'bg-white/10', errs.length > 0 && 'from-warn to-warn')} />
                  <span className="flex items-center gap-2">
                    <span
                      className={cx(
                        'grid size-7 shrink-0 place-items-center rounded-full text-sm font-extrabold',
                        i === step ? 'bg-violet text-white' : done ? 'bg-success/20 text-success' : 'bg-white/8 text-muted',
                      )}
                    >
                      {done && !errs.length ? <Check className="size-4" /> : i + 1}
                    </span>
                    <span className={cx('hidden truncate text-sm font-bold md:block', i === step ? 'text-text' : 'text-muted')}>{label}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {step === 0 && (
        <div className="flex flex-col gap-6">
          <Panel className="grid gap-4 p-5 sm:grid-cols-3">
            <Field label={t.wizard.sessionName} htmlFor="g-name" className="sm:col-span-3">
              <Input id="g-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder={t.wizard.sessionNamePlaceholder} autoFocus />
            </Field>
            <Field label={t.wizard.className} htmlFor="g-class">
              <Input id="g-class" value={className} maxLength={60} onChange={(e) => setClassName(e.target.value)} placeholder={t.wizard.classNamePlaceholder} />
            </Field>
            <Field label={t.wizard.subject} htmlFor="g-subj" className="sm:col-span-2">
              <Input id="g-subj" value={subject} maxLength={80} onChange={(e) => setSubject(e.target.value)} placeholder={t.wizard.subjectPlaceholder} />
            </Field>
            <Field label={t.wizard.teacherName} htmlFor="g-teacher" hint={t.wizard.teacherNameHint} className="sm:col-span-3">
              <Input id="g-teacher" value={teacherName} maxLength={80} autoComplete="name" onChange={(e) => setTeacherName(e.target.value)} placeholder={t.wizard.teacherNamePlaceholder} />
            </Field>
          </Panel>

          <section aria-labelledby="mode-h">
            <h2 id="mode-h" className="mb-3 font-display text-xl font-extrabold">
              {t.wizard.mode}
            </h2>
            <div role="radiogroup" aria-labelledby="mode-h" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={mode === m.id}
                  onClick={() => setMode(m.id)}
                  className={cx(
                    'glass flex items-start gap-3 rounded-3xl p-4 text-left transition',
                    mode === m.id ? 'ring-2 ring-cyan shadow-[0_0_30px_-8px_var(--color-cyan)]' : 'hover:bg-white/8',
                  )}
                >
                  <span className={cx('grid size-12 shrink-0 place-items-center rounded-2xl', mode === m.id ? 'bg-gradient-to-br from-violet to-cyan text-white' : 'bg-white/8 text-cyan')}>{m.icon}</span>
                  <span>
                    <span className="block font-display text-lg font-extrabold">{t.modes[m.id]}</span>
                    <span className="block text-sm text-muted">{t.modeHint[m.id]}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section aria-labelledby="theme-h">
            <h2 id="theme-h" className="mb-3 font-display text-xl font-extrabold">
              {t.wizard.theme}
            </h2>
            <div role="radiogroup" aria-labelledby="theme-h" className="grid gap-3 sm:grid-cols-3">
              {(Object.keys(THEMES) as ThemeId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={theme === id}
                  onClick={() => setTheme(id)}
                  className={cx('glass overflow-hidden rounded-3xl text-left transition', theme === id ? 'ring-2 ring-gold' : 'hover:bg-white/8')}
                >
                  <span className="flex h-20" aria-hidden>
                    {THEMES[id].wheel.slice(0, 8).map((c) => (
                      <span key={c} className="flex-1" style={{ background: c }} />
                    ))}
                  </span>
                  <span className="block p-4">
                    <span className="flex items-center gap-2 font-display text-lg font-extrabold">
                      {t.themes[id]}
                      {theme === id && <CheckCircle2 className="size-5 text-gold" />}
                    </span>
                    <span className="block text-sm text-muted">{t.themeHint[id]}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {step === 1 && (
        <ParticipantsStep
          mode={mode}
          roster={roster}
          setRoster={setRoster}
          teams={teams}
          setTeams={setTeams}
          groups={groups}
          activeGroup={activeGroup}
          setActiveGroup={setActiveGroup}
          rules={rules}
          patch={patch}
          errors={stepErrors(1)}
          setClassName={(n) => !className && setClassName(n)}
        />
      )}

      {step === 2 && (
        <QuestionsStep
          mode={mode}
          all={allQuestions}
          collections={collections}
          ids={questionIds}
          setIds={setQuestionIds}
          collectionId={collectionId}
          setCollectionId={setCollectionId}
          selected={selectedQuestions}
          rules={rules}
          patch={patch}
          errors={stepErrors(2)}
        />
      )}

      {step === 3 && <RulesStep mode={mode} rules={rules} patch={patch} patchBonus={patchBonus} selected={selectedQuestions} errors={stepErrors(3)} />}

      {step === 4 && (
        <SummaryStep
          input={input}
          check={check}
          fixAck={fixAck}
          onFix={(kind) => {
            if (!check.insufficient) return;
            if (kind === 'rounds') patch({ rounds: Math.max(1, check.insufficient.maxRounds) });
            if (kind === 'reuse') patch({ repetition: 'afterAll' });
            setFixAck(true);
            notify(t.wizard.fixApplied, 'success');
          }}
          goTo={setStep}
        />
      )}

      <div className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-ink/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-6">
          <Button variant="ghost" icon={<ArrowLeft className="size-5" />} onClick={() => (step === 0 ? navigate(routes.home) : setStep(step - 1))}>
            {t.common.back}
          </Button>
          <div className="ml-auto flex items-center gap-3">
            {step < STEP_COUNT - 1 ? (
              <Button variant="primary" size="lg" onClick={goNext} iconRight={<ArrowRight className="size-5" />}>
                {t.common.next}
              </Button>
            ) : (
              <Button variant="gold" size="lg" icon={<Play className="size-5" />} onClick={start} disabled={check.errors.length > 0 || busy || (!!check.insufficient && !fixAck)}>
                {t.terms.startGame}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ───────────────────────── step 2: participants ─────────────────────────

function ParticipantsStep({
  mode,
  roster,
  setRoster,
  teams,
  setTeams,
  groups,
  activeGroup,
  setActiveGroup,
  rules,
  patch,
  errors,
  setClassName,
}: {
  mode: GameMode;
  roster: RosterEntry[];
  setRoster: (r: RosterEntry[]) => void;
  teams: TeamTemplate[];
  setTeams: (t: TeamTemplate[]) => void;
  groups: { id: string; name: string; participants: RosterEntry[]; teams: TeamTemplate[] }[];
  activeGroup: string | null;
  setActiveGroup: (id: string | null) => void;
  rules: GameRules;
  patch: (p: Partial<GameRules>) => void;
  errors: string[];
  setClassName: (n: string) => void;
}) {
  const sortedGroups = groups.slice().sort((a, b) => compareAz(a.name, b.name));

  const loadGroup = async (id: string) => {
    const g = groups.find((x) => x.id === id);
    if (!g) return;
    if (roster.length) {
      const ok = await confirmDialog({ title: t.participants.loadGroup, message: t.wizard.replaceRoster, confirmLabel: t.common.confirm });
      if (!ok) return;
    }
    setRoster(structuredClone(g.participants));
    setTeams(structuredClone(g.teams));
    setActiveGroup(g.id);
    setClassName(g.name);
    notify(t.wizard.groupLoaded(g.name), 'success');
  };

  const saveAsGroup = async () => {
    const name = await promptDialog({ title: t.participants.saveAsGroup, label: t.participants.groupName, initial: '' });
    if (!name?.trim()) return;
    const now = Date.now();
    const id = uid();
    await groupsRepo.save({ id, name: name.trim(), participants: roster, teams, createdAt: now, updatedAt: now });
    setActiveGroup(id);
    notify(t.participants.groupSaved, 'success');
  };

  return (
    <div className="flex flex-col gap-5">
      <Panel className="flex flex-wrap items-end gap-3 p-4">
        <Field label={t.participants.loadGroup} htmlFor="g-group" className="min-w-60 flex-1">
          <Select id="g-group" value={activeGroup ?? ''} onChange={(e) => e.target.value && loadGroup(e.target.value)}>
            <option value="">—</option>
            {sortedGroups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} ({g.participants.length})
              </option>
            ))}
          </Select>
        </Field>
        <Button icon={<Save className="size-5" />} onClick={saveAsGroup} disabled={!roster.length}>
          {t.participants.saveAsGroup}
        </Button>
      </Panel>
      <p className="text-muted">{t.wizard.participantsHint}</p>
      {mode === 'team' && <p className="rounded-2xl bg-cyan/10 px-4 py-3 text-sm text-cyan">{t.wizard.teamModeNote}</p>}
      <ParticipantEditor roster={roster} onChange={setRoster} teams={teams} onTeamsChange={setTeams} showTeams={mode === 'team'} />
      {mode !== 'random' && (
        <Panel className="p-4">
          <Field label={t.wizard.orderStrategy}>
            <Segmented
                  label={t.wizard.orderStrategy}
              value={rules.participantOrder}
              onChange={(v) => patch({ participantOrder: v })}
              options={[
                { value: 'fixed', label: t.wizard.orderFixed },
                { value: 'shuffle', label: t.wizard.orderShuffle },
                { value: 'shuffleEachRound', label: t.wizard.orderShuffleEachRound },
              ]}
            />
          </Field>
        </Panel>
      )}
      <StepErrors errors={errors} />
    </div>
  );
}

// ───────────────────────── step 3: questions ─────────────────────────

function QuestionsStep({
  mode,
  all,
  collections,
  ids,
  setIds,
  collectionId,
  setCollectionId,
  selected,
  rules,
  patch,
  errors,
}: {
  mode: GameMode;
  all: Question[];
  collections: { id: string; name: string }[];
  ids: string[];
  setIds: (ids: string[] | ((prev: string[]) => string[])) => void;
  collectionId: string | null;
  setCollectionId: (id: string | null) => void;
  selected: Question[];
  rules: GameRules;
  patch: (p: Partial<GameRules>) => void;
  errors: string[];
}) {
  const [filters, setFilters] = useState<QFilters>(emptyFilters());
  const [onlySelected, setOnlySelected] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [randomN, setRandomN] = useState(10);
  const [limit, setLimit] = useState(120);
  const idSet = useMemo(() => new Set(ids), [ids]);

  if (mode === 'quick') {
    return (
      <Panel className="flex items-start gap-4 p-6">
        <Zap className="size-8 shrink-0 text-gold" />
        <p className="text-lg">{t.wizard.quickModeNoQuestions}</p>
      </Panel>
    );
  }

  const base = all.filter((q) => (!collectionId || q.collectionIds.includes(collectionId)) && (!onlySelected || idSet.has(q.id)));
  const visible = applyFilters(base, filters).sort((a, b) => b.updatedAt - a.updatedAt);
  const addIds = (add: string[]) => setIds((prev) => [...prev, ...add.filter((id) => !prev.includes(id))]);
  const toggle = (id: string) => setIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const sortedCollections = collections.slice().sort((a, b) => compareAz(a.name, b.name));
  const categories = new Set(selected.map((q) => q.category.trim()).filter(Boolean)).size;
  const difficulties = new Set(selected.map((q) => q.difficulty).filter(Boolean)).size;

  return (
    <div className="flex flex-col gap-5">
      {(mode === 'random' || mode === 'difficulty' || mode === 'challenge') && <p className="rounded-2xl bg-cyan/10 px-4 py-3 text-sm text-cyan">{t.wizard.optionalQuestions}</p>}

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <Panel className="flex min-w-0 flex-col gap-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-end gap-3">
            <Field label={t.wizard.fromCollection} htmlFor="q-col" className="min-w-56 flex-1">
              <Select id="q-col" value={collectionId ?? ''} onChange={(e) => setCollectionId(e.target.value || null)}>
                <option value="">{t.bank.allQuestions}</option>
                {sortedCollections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            {collectionId && (
              <Button icon={<Layers className="size-5" />} onClick={() => addIds(all.filter((q) => q.collectionIds.includes(collectionId)).map((q) => q.id))}>
                {t.wizard.useCollection}
              </Button>
            )}
          </div>
          <QuestionFilterBar all={base} value={filters} onChange={setFilters} compact />
          <div className="flex flex-wrap items-center gap-2 border-y border-white/7 py-2">
            <Button size="sm" variant="ghost" icon={<CheckCircle2 className="size-4" />} onClick={() => addIds(visible.map((q) => q.id))} disabled={!visible.length}>
              {t.wizard.selectFiltered}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setIds([])} disabled={!ids.length}>
              {t.wizard.clearSelection}
            </Button>
            <span className="ml-auto flex items-center gap-2">
              <NumberInput value={randomN} onChange={setRandomN} min={1} max={Math.max(1, visible.length)} className="h-9 w-20" aria-label={t.bank.randomPickLabel} />
              <Button size="sm" icon={<Shuffle className="size-4" />} onClick={() => setIds(sample(visible, randomN).map((q) => q.id))} disabled={!visible.length}>
                {t.wizard.randomSelect}
              </Button>
            </span>
          </div>
          <Toggle checked={onlySelected} onChange={setOnlySelected} label={t.wizard.onlySelected} />
          {all.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center text-muted">
              <BookOpen className="size-10" />
              <p>{t.bank.emptyHint}</p>
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {visible.slice(0, limit).map((q) => (
                <QuestionRow key={q.id} q={q} selected={idSet.has(q.id)} onToggle={() => toggle(q.id)} />
              ))}
              {visible.length > limit && (
                <Button variant="ghost" onClick={() => setLimit((l) => l + 120)}>
                  {t.common.more}
                </Button>
              )}
              {!visible.length && <p className="py-8 text-center text-muted">{t.bank.emptyFiltered}</p>}
            </ul>
          )}
        </Panel>

        <aside className="flex flex-col gap-4">
          <Panel className="flex flex-col gap-3 p-5 lg:sticky lg:top-24">
            <p className="font-display text-4xl font-extrabold tabular-nums text-gradient">{formatNumber(ids.length)}</p>
            <p className="-mt-2 text-muted">{t.wizard.selectedQuestions(ids.length)}</p>
            {mode === 'category' && <p className="text-sm text-cyan">{t.wizard.categoriesFound(categories)}</p>}
            {mode === 'difficulty' && ids.length > 0 && <p className="text-sm text-cyan">{difficulties ? t.wizard.difficultyFound(difficulties) : t.wizard.warnNoDifficulty}</p>}
            <div className="flex flex-col gap-2">
              <Button variant="soft" icon={<Plus className="size-5" />} onClick={() => setEditorOpen(true)}>
                {t.wizard.createQuestion}
              </Button>
              <Button variant="soft" icon={<FileUp className="size-5" />} onClick={() => setImportOpen(true)}>
                {t.bank.importFile}
              </Button>
            </div>
            {mode !== 'challenge' && (
              <Field label={t.wizard.repetition} className="mt-2">
                <Segmented
                  label={t.wizard.repetition}
                  vertical
                  value={rules.repetition}
                  onChange={(v) => patch({ repetition: v })}
                  options={[
                    { value: 'none', label: t.wizard.repNone },
                    { value: 'afterAll', label: t.wizard.repAfterAll },
                    { value: 'always', label: t.wizard.repAlways },
                  ]}
                />
              </Field>
            )}
            <StepErrors errors={errors} />
          </Panel>
        </aside>
      </div>

      <QuestionEditor open={editorOpen} initial={null} onClose={() => setEditorOpen(false)} onSaved={(q) => addIds([q.id])} defaultCollectionId={collectionId} />
      <ImportQuestionsDialog open={importOpen} onClose={() => setImportOpen(false)} onImported={(qs) => addIds(qs.map((q) => q.id))} />
    </div>
  );
}

// ───────────────────────── step 4: rules ─────────────────────────

function RulesStep({
  mode,
  rules,
  patch,
  patchBonus,
  selected,
  errors,
}: {
  mode: GameMode;
  rules: GameRules;
  patch: (p: Partial<GameRules>) => void;
  patchBonus: (p: Partial<BonusRules>) => void;
  selected: Question[];
  errors: string[];
}) {
  const customTimer = !TIMER_PRESETS.includes(rules.timerSeconds);
  const [pointsText, setPointsText] = useState(rules.quickPoints.join(', '));
  const [catText, setCatText] = useState(rules.quickCategories.join(', '));

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <RulesPanel title={t.wizard.rulesScoring} icon={<Trophy className="size-5 text-gold" />}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t.wizard.pointsCorrect}>
            <NumberInput value={rules.pointsCorrect} onChange={(v) => patch({ pointsCorrect: v })} min={0} max={1000} />
          </Field>
          <Field label={t.wizard.pointsSkip}>
            <NumberInput value={rules.pointsSkip} onChange={(v) => patch({ pointsSkip: v })} min={-1000} max={1000} />
          </Field>
        </div>
        <Toggle checked={rules.useQuestionPoints} onChange={(v) => patch({ useQuestionPoints: v })} label={t.wizard.useQuestionPoints} />
        <Toggle checked={rules.partialEnabled} onChange={(v) => patch({ partialEnabled: v })} label={t.wizard.partial} />
        <Toggle checked={rules.negativeEnabled} onChange={(v) => patch({ negativeEnabled: v })} label={t.wizard.negative} />
        {rules.negativeEnabled && (
          <Field label={t.wizard.pointsIncorrect}>
            <NumberInput value={rules.pointsIncorrect} onChange={(v) => patch({ pointsIncorrect: -Math.abs(v) })} min={-1000} max={0} />
          </Field>
        )}
        <Toggle checked={rules.streakBonusEnabled} onChange={(v) => patch({ streakBonusEnabled: v })} label={t.wizard.streakBonus} />
        {rules.streakBonusEnabled && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t.wizard.streak3}>
              <NumberInput value={rules.streak3Bonus} onChange={(v) => patch({ streak3Bonus: v })} min={0} max={500} />
            </Field>
            <Field label={t.wizard.streak5}>
              <NumberInput value={rules.streak5Bonus} onChange={(v) => patch({ streak5Bonus: v })} min={0} max={500} />
            </Field>
          </div>
        )}
        <Toggle checked={rules.timeBonusEnabled} onChange={(v) => patch({ timeBonusEnabled: v })} label={t.wizard.timeBonus} />
        {rules.timeBonusEnabled && (
          <Field label={t.common.pointsLabel}>
            <NumberInput value={rules.timeBonusPoints} onChange={(v) => patch({ timeBonusPoints: v })} min={0} max={500} />
          </Field>
        )}
        {mode !== 'challenge' && <Toggle checked={rules.lastRoundDouble} onChange={(v) => patch({ lastRoundDouble: v })} label={t.wizard.lastRoundDouble} />}
        <Toggle checked={rules.minZero} onChange={(v) => patch({ minZero: v })} label={t.wizard.minZero} />
      </RulesPanel>

      <RulesPanel title={t.wizard.rulesTimer} icon={<Timer className="size-5 text-cyan" />}>
        {mode === 'challenge' ? (
          <Field label={t.wizard.challengeSeconds}>
            <NumberInput value={rules.challengeSeconds} onChange={(v) => patch({ challengeSeconds: clamp(v, 10, 600) })} min={10} max={600} />
          </Field>
        ) : (
          <>
            <Field label={t.wizard.timerDefault}>
              <div className="flex flex-wrap gap-2">
                {TIMER_PRESETS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={rules.timerSeconds === s}
                    onClick={() => patch({ timerSeconds: s })}
                    className={cx('h-10 rounded-xl px-3.5 font-bold transition', rules.timerSeconds === s ? 'bg-cyan text-ink' : 'bg-white/8 hover:bg-white/14')}
                  >
                    {s === 0 ? t.wizard.timerNone : `${s} ${t.common.secondsShort}`}
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={customTimer}
                  onClick={() => patch({ timerSeconds: customTimer ? rules.timerSeconds : 20 })}
                  className={cx('h-10 rounded-xl px-3.5 font-bold transition', customTimer ? 'bg-cyan text-ink' : 'bg-white/8 hover:bg-white/14')}
                >
                  {t.wizard.timerCustom}
                </button>
              </div>
            </Field>
            {customTimer && (
              <Field label={t.wizard.timerSeconds}>
                <NumberInput value={rules.timerSeconds} onChange={(v) => patch({ timerSeconds: clamp(v, 1, 600) })} min={1} max={600} />
              </Field>
            )}
            {rules.timerSeconds > 0 && (
              <>
                <Toggle checked={rules.timerAutoStart} onChange={(v) => patch({ timerAutoStart: v })} label={t.wizard.timerAutoStart} />
                <Toggle checked={rules.timerTicking} onChange={(v) => patch({ timerTicking: v })} label={t.wizard.timerTicking} />
                <Field label={t.wizard.timeoutBehavior}>
                  <Segmented
                  label={t.wizard.timeoutBehavior}
                    value={rules.timeoutBehavior}
                    onChange={(v) => patch({ timeoutBehavior: v })}
                    options={[
                      { value: 'manual', label: t.wizard.timeoutManual },
                      { value: 'unanswered', label: t.wizard.timeoutUnanswered },
                      { value: 'extra', label: t.wizard.timeoutExtra },
                    ]}
                  />
                </Field>
              </>
            )}
          </>
        )}
      </RulesPanel>

      <RulesPanel title={t.wizard.rulesFlow} icon={<Brain className="size-5 text-violet-2" />}>
        {mode !== 'challenge' && (
          <Field label={t.wizard.rounds} hint={t.wizard.roundsHint}>
            <NumberInput value={rules.rounds} onChange={(v) => patch({ rounds: clamp(v, 1, 50) })} min={1} max={50} />
          </Field>
        )}
        {(mode === 'classic' || mode === 'team' || mode === 'random') && selected.length > 0 && (
          <Field label={t.wizard.questionStrategy}>
            <Segmented
                  label={t.wizard.questionStrategy}
              value={rules.questionStrategy}
              onChange={(v) => patch({ questionStrategy: v })}
              options={[
                { value: 'random', label: t.wizard.qsRandom },
                { value: 'sequential', label: t.wizard.qsSequential },
              ]}
            />
          </Field>
        )}
        <Toggle checked={rules.showCorrectOnIncorrect} onChange={(v) => patch({ showCorrectOnIncorrect: v })} label={t.wizard.showCorrect} />
        <Toggle checked={rules.showExplanation} onChange={(v) => patch({ showExplanation: v })} label={t.wizard.showExplanation} />
        <Toggle checked={rules.autoAdvance} onChange={(v) => patch({ autoAdvance: v })} label={t.wizard.autoAdvance} />
        {rules.autoAdvance && (
          <Field label={t.wizard.autoAdvanceSeconds}>
            <NumberInput value={rules.autoAdvanceSeconds} onChange={(v) => patch({ autoAdvanceSeconds: clamp(v, 2, 30) })} min={2} max={30} />
          </Field>
        )}
      </RulesPanel>

      {(mode === 'difficulty' || mode === 'quick') && (
        <RulesPanel title={t.wizard.rulesMode} icon={<Sparkles className="size-5 text-gold" />}>
          {mode === 'difficulty' && (
            <Field label={t.wizard.difficultyPoints}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {DIFFS.map((d) => (
                  <label key={d} className="flex flex-col gap-1 text-sm font-bold text-muted">
                    {t.difficulty[d]}
                    <NumberInput value={rules.difficultyPoints[d]} onChange={(v) => patch({ difficultyPoints: { ...rules.difficultyPoints, [d]: clamp(v, 0, 1000) } })} min={0} max={1000} />
                  </label>
                ))}
              </div>
            </Field>
          )}
          {mode === 'quick' && (
            <>
              <Field label={t.wizard.quickWheel}>
                <Segmented
                  label={t.wizard.quickWheel}
                  value={rules.quickWheel}
                  onChange={(v) => patch({ quickWheel: v })}
                  options={[
                    { value: 'participants', label: t.wizard.quickParticipants },
                    { value: 'points', label: t.wizard.quickPoints },
                    { value: 'categories', label: t.wizard.quickCategories },
                  ]}
                />
              </Field>
              {rules.quickWheel === 'points' && (
                <Field label={t.wizard.quickPointsList} htmlFor="qp">
                  <Input
                    id="qp"
                    value={pointsText}
                    inputMode="numeric"
                    onChange={(e) => {
                      setPointsText(e.target.value);
                      const nums = parseList(e.target.value)
                        .map((x) => Math.round(Number(x.replace(',', '.'))))
                        .filter((n) => Number.isFinite(n) && n > 0 && n <= 1000)
                        .slice(0, 24);
                      patch({ quickPoints: nums });
                    }}
                  />
                </Field>
              )}
              {rules.quickWheel === 'categories' && (
                <Field label={t.wizard.quickCategoriesList} htmlFor="qc">
                  <Input
                    id="qc"
                    value={catText}
                    placeholder={t.wizard.quickCategoriesPlaceholder}
                    onChange={(e) => {
                      setCatText(e.target.value);
                      patch({ quickCategories: parseList(e.target.value).map((x) => x.slice(0, 40)).slice(0, 24) });
                    }}
                  />
                </Field>
              )}
            </>
          )}
          <StepErrors errors={errors} />
        </RulesPanel>
      )}

      <RulesPanel title={t.wizard.rulesBonuses} icon={<Sparkles className="size-5 text-gold" />}>
        <Toggle checked={rules.bonuses.enabled} onChange={(v) => patchBonus({ enabled: v })} label={t.wizard.bonusesEnable} hint={t.wizard.bonusesClassicNote} />
        {rules.bonuses.enabled && (
          <>
            <div className="grid gap-2 sm:grid-cols-2">
              {BONUS_KEYS.map((k) => (
                <label key={k} className="flex cursor-pointer items-start gap-3 rounded-2xl bg-white/5 p-3 hover:bg-white/8">
                  <input type="checkbox" className="mt-1 size-4 accent-[var(--color-cyan)]" checked={rules.bonuses[k] as boolean} onChange={(e) => patchBonus({ [k]: e.target.checked })} />
                  <span>
                    <span className="block font-bold">{t.bonus[k]}</span>
                    <span className="block text-xs text-muted">{t.bonusHint[k]}</span>
                  </span>
                </label>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t.wizard.usesPerParticipant}>
                <NumberInput value={rules.bonuses.usesPerParticipant} onChange={(v) => patchBonus({ usesPerParticipant: clamp(v, 0, 10) })} min={0} max={10} />
              </Field>
              {rules.bonuses.golden && (
                <>
                  <Field label={t.wizard.goldenChance}>
                    <NumberInput value={rules.bonuses.goldenChance} onChange={(v) => patchBonus({ goldenChance: clamp(v, 0, 100) })} min={0} max={100} />
                  </Field>
                  <Field label={t.wizard.goldenMultiplier}>
                    <NumberInput value={rules.bonuses.goldenMultiplier} onChange={(v) => patchBonus({ goldenMultiplier: clamp(v, 1, 5) })} min={1} max={5} />
                  </Field>
                </>
              )}
              {rules.bonuses.mystery && (
                <Field label={t.wizard.mysteryChance}>
                  <NumberInput value={rules.bonuses.mysteryChance} onChange={(v) => patchBonus({ mysteryChance: clamp(v, 0, 100) })} min={0} max={100} />
                </Field>
              )}
              {rules.bonuses.bonusQuestion && (
                <Field label={t.wizard.bonusQuestionPoints}>
                  <NumberInput value={rules.bonuses.bonusQuestionPoints} onChange={(v) => patchBonus({ bonusQuestionPoints: clamp(v, 0, 500) })} min={0} max={500} />
                </Field>
              )}
            </div>
            <Button size="sm" variant="ghost" onClick={() => patchBonus({ ...defaultBonuses(), enabled: true })}>
              {t.common.reset}
            </Button>
          </>
        )}
      </RulesPanel>

      <RulesPanel title={t.wizard.rulesWheel} icon={<Dices className="size-5 text-cyan" />}>
        <Slider value={rules.spinSeconds} min={2} max={8} step={0.5} onChange={(v) => patch({ spinSeconds: v })} label={t.wizard.spinSeconds} format={(v) => `${formatNumber(v)} ${t.common.secondsShort}`} />
        <Slider value={rules.maxSegments} min={4} max={24} onChange={(v) => patch({ maxSegments: v })} label={t.wizard.maxSegments} />
        {(mode === 'classic' || mode === 'team') && (
          <Field label={t.wizard.wheelLabels}>
            <Segmented
                  label={t.wizard.wheelLabels}
              value={rules.wheelLabels}
              onChange={(v) => patch({ wheelLabels: v })}
              options={[
                { value: 'numbers', label: t.wizard.labelsNumbers },
                { value: 'mystery', label: t.wizard.labelsMystery },
              ]}
            />
          </Field>
        )}
        <Toggle checked={rules.soundEffects} onChange={(v) => patch({ soundEffects: v })} label={t.wizard.soundEffects} />
      </RulesPanel>
    </div>
  );
}

function RulesPanel({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <Panel className="flex flex-col gap-4 p-5">
      <h2 className="flex items-center gap-2 font-display text-xl font-extrabold">
        {icon}
        {title}
      </h2>
      {children}
    </Panel>
  );
}

// ───────────────────────── step 5: summary ─────────────────────────

function SummaryStep({
  input,
  check,
  fixAck,
  onFix,
  goTo,
}: {
  input: SetupInput;
  check: ReturnType<typeof checkSetup>;
  fixAck: boolean;
  onFix: (kind: 'rounds' | 'reuse' | 'keep') => void;
  goTo: (step: number) => void;
}) {
  const { rules, mode } = input;
  const active = input.roster.filter((r) => !r.absent).length;
  const rows: { label: string; value: ReactNode; step: number }[] = [
    { label: t.wizard.sessionName, value: input.name.trim() || t.common.untitledGame, step: 0 },
    { label: t.wizard.summaryTeacher, value: input.teacherName?.trim() || '—', step: 0 },
    { label: t.wizard.summaryMode, value: t.modes[mode], step: 0 },
    { label: t.wizard.summaryTheme, value: t.themes[input.theme], step: 0 },
    {
      label: t.wizard.summaryParticipants,
      value: (
        <>
          {formatNumber(active)}
          {input.roster.length > active && <span className="text-muted"> / {formatNumber(input.roster.length)}</span>}
          {mode === 'team' && <span className="text-muted"> · {input.teams.filter((x) => x.memberIds.length).length} {t.game.team.toLowerCase()}</span>}
        </>
      ),
      step: 1,
    },
    { label: t.wizard.summaryQuestions, value: mode === 'quick' ? '—' : formatNumber(input.questions.length), step: 2 },
    { label: t.wizard.summaryRounds, value: mode === 'challenge' ? '1' : formatNumber(rules.rounds), step: 3 },
    {
      label: t.wizard.summaryTimer,
      value: mode === 'challenge' ? `${rules.challengeSeconds} ${t.common.secondsShort}` : rules.timerSeconds ? `${rules.timerSeconds} ${t.common.secondsShort}` : t.wizard.timerNone,
      step: 3,
    },
    {
      label: t.wizard.summaryScoring,
      value: `+${rules.pointsCorrect}${rules.negativeEnabled ? ` / ${rules.pointsIncorrect}` : ''}${rules.streakBonusEnabled ? ` · ${t.wizard.streakBonus.toLowerCase()}` : ''}`,
      step: 3,
    },
    { label: t.wizard.summaryBonuses, value: rules.bonuses.enabled ? t.common.on : t.common.off, step: 3 },
    { label: t.wizard.spinSeconds, value: `${formatNumber(rules.spinSeconds)} ${t.common.secondsShort}`, step: 3 },
  ];
  const ok = !check.errors.length && (!check.insufficient || fixAck);

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
      <Panel className="p-5">
        <h2 className="mb-4 font-display text-xl font-extrabold">{t.wizard.summary}</h2>
        <dl className="divide-y divide-white/7">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center gap-4 py-3">
              <dt className="w-48 shrink-0 text-muted">{r.label}</dt>
              <dd className="flex-1 font-bold">{r.value}</dd>
              <Button size="sm" variant="ghost" onClick={() => goTo(r.step)}>
                {t.common.edit}
              </Button>
            </div>
          ))}
        </dl>
      </Panel>

      <div className="flex flex-col gap-4">
        {check.errors.length > 0 && <StepErrors errors={check.errors} />}
        {check.warnings.map((w) => (
          <p key={w} className="flex gap-3 rounded-2xl bg-warn/12 p-4 text-warn">
            <AlertTriangle className="size-5 shrink-0" />
            {w}
          </p>
        ))}
        {check.insufficient && (
          <Panel className="flex flex-col gap-3 p-5 ring-1 ring-warn/40">
            <p className="flex gap-3 font-bold text-warn">
              <AlertTriangle className="size-5 shrink-0" />
              {t.wizard.warnInsufficient(check.insufficient.have, check.insufficient.need)}
            </p>
            <p className="text-sm text-muted">{t.wizard.warnInsufficientFair}</p>
            {check.insufficient.maxRounds >= 1 && (
              <Button onClick={() => onFix('rounds')}>{t.wizard.fixReduceRounds(check.insufficient.maxRounds)}</Button>
            )}
            <Button onClick={() => onFix('reuse')}>{t.wizard.fixAllowReuse}</Button>
            <Button variant={fixAck ? 'success' : 'ghost'} onClick={() => onFix('keep')} icon={fixAck ? <Check className="size-4" /> : undefined}>
              {t.wizard.fixKeep}
            </Button>
          </Panel>
        )}
        {!check.insufficient && !check.errors.length && input.questions.length > 0 && rules.repetition === 'none' && (
          <p className="flex gap-3 rounded-2xl bg-success/12 p-4 text-success">
            <CheckCircle2 className="size-5 shrink-0" />
            {t.wizard.perfectFit}
          </p>
        )}
        {ok && (
          <Panel className="flex flex-col items-center gap-2 p-6 text-center">
            <Sparkles className="size-10 text-gold" />
            <p className="font-display text-2xl font-extrabold">{t.wizard.readyToStart}</p>
            <Badge color="#25D9FF">{t.modes[mode]}</Badge>
          </Panel>
        )}
      </div>
    </div>
  );
}

function StepErrors({ errors }: { errors: string[] }) {
  if (!errors.length) return null;
  return (
    <div role="alert" className="flex flex-col gap-2 rounded-2xl bg-danger/12 p-4 text-[#FF9DB1]">
      {errors.map((e) => (
        <p key={e} className="flex gap-3">
          <AlertTriangle className="size-5 shrink-0" />
          {e}
        </p>
      ))}
    </div>
  );
}
