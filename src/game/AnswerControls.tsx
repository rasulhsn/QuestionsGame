// Teacher-only controls for the answering phases.
import { useEffect, useState } from 'react';
import { Check, Delete, Eye, Keyboard, Lightbulb, MinusCircle, Plus, SkipForward, Timer, X, Pause, Play, RotateCcw, Users, Sparkles, Shuffle, Divide, HeartPulse, Gift } from 'lucide-react';
import type { BonusKind, Session } from '../types';
import { LIFELINES } from '../types';
import * as G from '../engine/game';
import { useGame } from '../store/game';
import { usePrefs } from '../store/prefs';
import { t } from '../i18n/az';
import { Button, Input, NumberInput, cx } from '../components/ui';
import { findQuestion } from '../engine/game';
import { hasAnswerKey } from '../engine/question';
import { responseReady } from '../engine/evaluate';

const LIFELINE_ICON: Record<BonusKind, typeof Sparkles> = {
  double: Sparkles,
  extraTime: Timer,
  fifty: Divide,
  secondChance: HeartPulse,
  changeQuestion: Shuffle,
  askFriend: Users,
};

export function AnswerControls({ s }: { s: Session }) {
  const run = useGame((st) => st.run);
  const showKeypad = usePrefs((p) => p.showKeypad);
  const setPrefs = usePrefs((p) => p.set);
  const g = s.game;
  const turn = g.turn;
  const q = findQuestion(s, turn?.questionId);
  const [partial, setPartial] = useState(() => Math.max(1, Math.round((turn?.basePoints ?? s.rules.pointsCorrect) / 2)));
  useEffect(() => setPartial(Math.max(1, Math.round((turn?.basePoints ?? s.rules.pointsCorrect) / 2))), [turn?.id, turn?.questionId, turn?.basePoints, s.rules.pointsCorrect]);
  if (!turn || turn.evaluation) return null;
  const phase = g.phase;
  if (phase !== 'AWAITING_ANSWER' && phase !== 'EVALUATING') return null;

  const challengeWaiting = !!turn.challenge && !g.timer.running && !g.timer.expired && G.timerElapsed(g.timer, Date.now()) === 0;
  if (challengeWaiting) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p className="font-bold text-cyan">{t.game.challengeReady(s.rules.challengeSeconds)}</p>
        <Button variant="gold" size="lg" icon={<Play className="size-5" />} onClick={() => run(G.startTimer, 'spinStart')} className="ml-auto">
          {t.game.challengeStart}
        </Button>
      </div>
    );
  }

  const keyed = !!q && hasAnswerKey(q);
  const type = q?.type ?? null;
  const needsNumeric = keyed && type === 'numeric';
  const needsText = keyed && (type === 'text' || type === 'math');
  const options = keyed && (type === 'single' || type === 'multiple' || type === 'truefalse');
  const resp = turn.response;
  const canSubmit = responseReady(q, resp);
  const timerExpiredManual = g.timer.expired && s.rules.timeoutBehavior !== 'unanswered';

  return (
    <div className="flex flex-col gap-3">
      {phase === 'EVALUATING' && turn.evalNote && (
        <p className="rounded-xl bg-warn/12 px-3 py-2 text-sm font-semibold text-warn">{turn.evalNote === 'noKey' ? t.game.manualEvalHint : t.game.noAutoMatch}</p>
      )}
      {!keyed && phase === 'AWAITING_ANSWER' && <p className="text-sm text-muted">{q ? t.game.manualEvalHint : t.game.verbalQuestionHint}</p>}
      {timerExpiredManual && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-danger/12 px-3 py-2">
          <span className="font-bold text-[#FF9DB1]">{t.terms.timeUp}</span>
          <Button size="sm" className="ml-auto" icon={<Plus className="size-4" />} onClick={() => run((x) => G.addTime(x, G.EXTRA_TIME_MS))}>
            {t.game.extraTimeOffer}
          </Button>
          <Button size="sm" onClick={() => run((x) => G.manualEvaluate(x, 'timeout'), 'timeUp')}>
            {t.game.markUnanswered}
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {options && phase === 'AWAITING_ANSWER' && (
          <p className="text-sm text-muted">{type === 'multiple' ? t.game.selectAnswers : t.game.selectAnswer} (1–{type === 'truefalse' ? 2 : q!.options.length})</p>
        )}
        {needsNumeric && (
          <div className="flex flex-wrap items-center gap-2">
            <Input
              aria-label={t.game.enterNumeric}
              placeholder={t.game.enterNumeric}
              value={resp.numeric}
              inputMode="decimal"
              className="h-12 !w-56 text-lg font-bold"
              onChange={(e) => run((x) => G.setResponse(x, { numeric: e.target.value.slice(0, 60) }))}
              onKeyDown={(e) => e.key === 'Enter' && canSubmit && run(G.submitResponse)}
            />
            <Button size="sm" variant="ghost" icon={<Keyboard className="size-4" />} onClick={() => setPrefs({ showKeypad: !showKeypad })}>
              {showKeypad ? t.game.keypadHide : t.game.keypadShow}
            </Button>
          </div>
        )}
        {needsText && (
          <Input
            aria-label={t.game.enterText}
            placeholder={t.game.enterText}
            value={resp.text}
            className="h-12 !w-72 max-w-full text-lg font-bold"
            onChange={(e) => run((x) => G.setResponse(x, { text: e.target.value.slice(0, 200) }))}
            onKeyDown={(e) => e.key === 'Enter' && canSubmit && run(G.submitResponse)}
          />
        )}
        {keyed && phase === 'AWAITING_ANSWER' && (options || needsNumeric || needsText) && (
          <Button variant="primary" icon={<Check className="size-5" />} disabled={!canSubmit} onClick={() => run(G.submitResponse)}>
            {options ? t.game.confirmAnswer : t.game.checkAnswer}
          </Button>
        )}
      </div>
      {needsNumeric && showKeypad && <Keypad value={resp.numeric} onChange={(v) => run((x) => G.setResponse(x, { numeric: v }))} />}

      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-sm font-bold text-muted">{t.game.manualEval}:</span>
        <Button variant="success" icon={<Check className="size-5" />} onClick={() => run((x) => G.manualEvaluate(x, 'correct'), 'correct')}>
          {t.terms.correctAnswer}
        </Button>
        <Button variant="danger" icon={<X className="size-5" />} onClick={() => run((x) => G.manualEvaluate(x, 'incorrect'), 'incorrect')}>
          {t.terms.incorrectAnswer}
        </Button>
        {s.rules.partialEnabled && !turn.challenge && (
          <span className="flex items-center gap-1">
            <Button variant="soft" icon={<MinusCircle className="size-5 text-gold" />} onClick={() => run((x) => G.manualEvaluate(x, 'partial', partial), 'partial')}>
              {t.game.markPartial}
            </Button>
            <NumberInput value={partial} onChange={setPartial} min={0} max={1000} className="h-10 w-20" aria-label={t.game.partialPoints} />
          </span>
        )}
      </div>
    </div>
  );
}

export function QuestionTools({ s }: { s: Session }) {
  const run = useGame((st) => st.run);
  const g = s.game;
  const turn = g.turn;
  if (!turn || turn.evaluation || (g.phase !== 'AWAITING_ANSWER' && g.phase !== 'EVALUATING')) return null;
  const q = findQuestion(s, turn.questionId);
  const tm = g.timer;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {q?.hint && !turn.hintShown && (
        <Button size="sm" variant="soft" icon={<Lightbulb className="size-4 text-gold" />} onClick={() => run(G.showHint)}>
          {t.game.showHint}
        </Button>
      )}
      {q && !turn.answerRevealed && (
        <Button size="sm" variant="soft" icon={<Eye className="size-4" />} onClick={() => run(G.revealAnswer)}>
          {t.terms.showAnswer}
        </Button>
      )}
      <Button size="sm" variant="soft" icon={<SkipForward className="size-4" />} onClick={() => run(G.skipQuestion)}>
        {t.terms.skipQuestion}
      </Button>
      {tm.enabled && (
        <>
          <span className="mx-1 h-6 w-px bg-white/10" aria-hidden />
          <Button size="sm" variant="ghost" icon={tm.running ? <Pause className="size-4" /> : <Play className="size-4" />} onClick={() => run(G.toggleTimer)} disabled={tm.expired}>
            {tm.running ? t.game.timerPause : G.timerElapsed(tm, Date.now()) > 0 ? t.game.timerResume : t.game.timerStart}
          </Button>
          {!turn.challenge && (
            <>
              <Button size="sm" variant="ghost" icon={<RotateCcw className="size-4" />} onClick={() => run(G.resetTimer)}>
                {t.game.timerReset}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => run((x) => G.addTime(x, 15000))}>
                {t.game.timerAdd(15)}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => run((x) => G.setTimerEnabled(x, false))}>
                {t.game.timerDisable}
              </Button>
            </>
          )}
          {turn.challenge && !turn.challenge.finished && (
            <Button size="sm" variant="ghost" onClick={() => run(G.finishChallenge, 'complete')}>
              {t.game.challengeDone}
            </Button>
          )}
        </>
      )}
      {!tm.enabled && !turn.challenge && (
        <Button size="sm" variant="ghost" icon={<Timer className="size-4" />} onClick={() => run((x) => G.setTimerEnabled(x, true))}>
          {t.game.timerEnable}
        </Button>
      )}
    </div>
  );
}

export function Lifelines({ s }: { s: Session }) {
  const run = useGame((st) => st.run);
  if (!s.rules.bonuses.enabled) return null;
  const turn = s.game.turn;
  const p = G.findParticipant(s, turn?.participantId ?? G.currentActor(s).participantId);
  const kinds = LIFELINES.filter((k) => G.lifelineEnabled(s, k));
  const bonusQ = G.canOfferBonusQuestion(s);
  if (!kinds.length && !bonusQ) return null;
  return (
    <section aria-label={t.game.lifelines} className="flex flex-col gap-2">
      <h3 className="text-xs font-bold uppercase tracking-widest text-muted">{t.game.lifelines}</h3>
      <div className="grid grid-cols-2 gap-1.5">
        {kinds.map((k) => {
          const Icon = LIFELINE_ICON[k];
          const left = p?.lifelines[k] ?? 0;
          const block = G.lifelineBlock(s, k);
          return (
            <button
              key={k}
              type="button"
              disabled={!!block}
              onClick={() => run((x) => G.useLifeline(x, k), k === 'double' || k === 'secondChance' ? 'bonus' : 'click')}
              title={`${t.bonusHint[k]}${block ? ` — ${t.game.lifelineUnavailable}` : ''}`}
              className={cx(
                'flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm font-bold transition',
                block ? 'bg-white/4 text-faint' : 'bg-gradient-to-br from-violet/40 to-cyan/25 text-white hover:brightness-125',
              )}
            >
              <Icon className="size-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate">{t.bonus[k]}</span>
              <span className="tabular-nums text-xs opacity-80">×{left}</span>
            </button>
          );
        })}
      </div>
      {bonusQ && (
        <Button size="sm" variant="gold" icon={<Gift className="size-4" />} onClick={() => run(G.offerBonusQuestion, 'bonus')}>
          {t.game.bonusQuestionOffer}
        </Button>
      )}
    </section>
  );
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', ',', '-', '/'];

function Keypad({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label={t.game.keypad}>
      {KEYS.map((k) => (
        <button key={k} type="button" onClick={() => onChange((value + k).slice(0, 60))} className="h-10 w-10 rounded-xl bg-white/8 font-display text-lg font-extrabold hover:bg-white/16">
          {k}
        </button>
      ))}
      <button type="button" aria-label={t.game.backspace} onClick={() => onChange(value.slice(0, -1))} className="grid h-10 w-14 place-items-center rounded-xl bg-white/8 hover:bg-white/16">
        <Delete className="size-5" />
      </button>
      <button type="button" onClick={() => onChange('')} className="h-10 rounded-xl bg-white/8 px-4 font-bold hover:bg-white/16">
        {t.game.clear}
      </button>
    </div>
  );
}
