import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  ChevronDown,
  Circle,
  CircleDot,
  Hash,
  Image as ImageIcon,
  ListChecks,
  MessageSquareText,
  Mic,
  Plus,
  Sigma,
  Square,
  SquareCheck,
  ToggleLeft,
  Trash2,
  Type as TypeIcon,
  Upload,
} from 'lucide-react';
import type { Difficulty, NoKeyMethod, Question, QuestionType } from '../types';
import { t, letter } from '../i18n/az';
import { emptyQuestion, hasAnswerKey, validateQuestion } from '../engine/question';
import { uid } from '../lib/id';
import { Button, Dialog, Field, Input, NumberInput, Segmented, Select, Textarea, Toggle, cx } from './ui';
import { MathToolbar } from './MathToolbar';
import { MathText, hasMath } from './MathText';
import { QuestionCard, previewFromQuestion } from './QuestionCard';
import { db } from '../db/db';
import { questionsRepo, storeImage, validateImageFile } from '../db/repo';
import { notify, confirmDialog } from '../store/ui';
import { useImageUrl } from '../lib/images';
import { parseList } from '../lib/text';
import { isValidNumericKey } from '../lib/numeric';

type TypeCard = QuestionType | 'image';

const TYPE_ICONS: Record<TypeCard, ReactNode> = {
  single: <CircleDot className="size-5" />,
  multiple: <ListChecks className="size-5" />,
  truefalse: <ToggleLeft className="size-5" />,
  numeric: <Hash className="size-5" />,
  text: <TypeIcon className="size-5" />,
  open: <Mic className="size-5" />,
  math: <Sigma className="size-5" />,
  image: <ImageIcon className="size-5" />,
};

const TYPES: QuestionType[] = ['single', 'multiple', 'truefalse', 'numeric', 'text', 'open', 'math'];

export function MathInput({
  value,
  onChange,
  label,
  placeholder,
  rows = 3,
  raw = false,
  hint,
  id,
  preview = true,
}: {
  value: string;
  onChange: (v: string) => void;
  label: ReactNode;
  placeholder?: string;
  rows?: number;
  raw?: boolean;
  hint?: ReactNode;
  id?: string;
  preview?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const showPreview = preview && (raw ? value.trim().length > 0 : hasMath(value));
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <MathToolbar targetRef={ref} value={value} onChange={onChange} raw={raw} />
      <Textarea id={id} ref={ref} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={rows} className={cx(raw && 'font-mono')} style={{ minHeight: rows * 28 }} />
      {showPreview && (
        <div className="rounded-xl border border-white/8 bg-black/20 px-3 py-2">
          <span className="mr-2 text-xs font-bold uppercase tracking-wider text-faint">{t.editor.mathPreview}</span>
          <MathText text={raw ? `$${value}$` : value} className="text-lg text-white" />
        </div>
      )}
    </Field>
  );
}

function OptionRow({ q, i, setQ }: { q: Question; i: number; setQ: (fn: (q: Question) => Question) => void }) {
  const o = q.options[i];
  const ref = useRef<HTMLInputElement>(null);
  const [tools, setTools] = useState(false);
  const multi = q.type === 'multiple';
  const setText = (text: string) => setQ((x) => ({ ...x, options: x.options.map((y, k) => (k === i ? { ...y, text } : y)) }));
  const toggleCorrect = () =>
    setQ((x) => ({
      ...x,
      options: x.options.map((y, k) => (multi ? (k === i ? { ...y, correct: !y.correct } : y) : { ...y, correct: k === i ? !y.correct : false })),
    }));
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggleCorrect}
          aria-pressed={o.correct}
          aria-label={`${t.editor.option(letter(i))}: ${t.editor.markCorrect}`}
          title={t.editor.markCorrect}
          className={cx(
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 font-display text-lg font-black transition',
            o.correct ? 'border-success bg-success text-[#03261A]' : 'border-white/15 bg-white/5 text-muted hover:border-white/40',
          )}
        >
          {o.correct ? multi ? <SquareCheck className="size-5" /> : <CheckCircle2 className="size-5" /> : letter(i)}
        </button>
        <Input ref={ref} value={o.text} onChange={(e) => setText(e.target.value)} placeholder={t.editor.option(letter(i))} aria-label={t.editor.option(letter(i))} className="min-w-0 flex-1" maxLength={300} />
        <button
          type="button"
          onClick={() => setTools((v) => !v)}
          aria-pressed={tools}
          title={t.editor.insertMath}
          aria-label={t.editor.insertMath}
          className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition', tools ? 'bg-cyan/20 text-cyan' : 'text-muted hover:bg-white/8')}
        >
          <Sigma className="size-5" />
        </button>
        <button
          type="button"
          onClick={() => setQ((x) => ({ ...x, options: x.options.filter((_, k) => k !== i) }))}
          disabled={q.options.length <= 2}
          title={t.editor.removeOption}
          aria-label={t.editor.removeOption}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted transition hover:bg-danger/15 hover:text-danger disabled:opacity-30"
        >
          <Trash2 className="size-5" />
        </button>
      </div>
      {tools && (
        <div className="pl-13">
          <MathToolbar targetRef={ref} value={o.text} onChange={setText} compact />
        </div>
      )}
      {hasMath(o.text) && (
        <div className="pl-13 text-white">
          <MathText text={o.text} />
        </div>
      )}
    </div>
  );
}

function ImageField({ imageId, onChange }: { imageId: string | null; onChange: (id: string | null) => void }) {
  const url = useImageUrl(imageId);
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Field label={t.editor.image} hint={t.editor.imageHint}>
      <div className="flex flex-wrap items-center gap-3">
        {url ? <img src={url} alt="" className="h-24 max-w-48 rounded-xl border border-white/10 bg-white object-contain" /> : null}
        <Button icon={<Upload className="size-4" />} loading={busy} onClick={() => ref.current?.click()}>
          {imageId ? t.editor.replaceImage : t.editor.addImage}
        </Button>
        {imageId && (
          <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => onChange(null)}>
            {t.editor.removeImage}
          </Button>
        )}
        <input
          ref={ref}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            const err = validateImageFile(f);
            if (err) return notify(err, 'error');
            setBusy(true);
            try {
              const img = await storeImage(f);
              onChange(img.id);
            } catch {
              notify(t.editor.imageFailed, 'error');
            } finally {
              setBusy(false);
            }
          }}
        />
      </div>
    </Field>
  );
}

export function QuestionEditor({
  open,
  initial,
  onClose,
  onSaved,
  defaultCollectionId,
}: {
  open: boolean;
  initial: Question | null;
  onClose: () => void;
  onSaved?: (q: Question) => void;
  defaultCollectionId?: string | null;
}) {
  const [q, setQState] = useState<Question>(() => initial ?? emptyQuestion('single'));
  const [imageMode, setImageMode] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [showAnswerPreview, setShowAnswerPreview] = useState(false);
  const collections = useLiveQuery(() => db.collections.toArray(), []);
  const categories = useLiveQuery(async () => [...new Set((await db.questions.toArray()).map((x) => x.category).filter(Boolean))], []);

  useEffect(() => {
    if (!open) return;
    const base = initial ? structuredClone(initial) : emptyQuestion('single');
    if (!initial && defaultCollectionId) base.collectionIds = [defaultCollectionId];
    setQState(base);
    setImageMode(!!base.imageId);
    setAdvanced(false);
    setError(null);
    setDirty(false);
  }, [open, initial, defaultCollectionId]);

  const setQ = (fn: (q: Question) => Question) => {
    setDirty(true);
    setError(null);
    setQState(fn);
  };
  const patch = (p: Partial<Question>) => setQ((x) => ({ ...x, ...p }));

  const setType = (type: QuestionType) =>
    setQ((x) => ({
      ...x,
      type,
      options:
        type === 'single' || type === 'multiple'
          ? x.options.length >= 2
            ? type === 'single'
              ? x.options.map((o, i) => ({ ...o, correct: o.correct && x.options.findIndex((y) => y.correct) === i }))
              : x.options
            : emptyQuestion(type).options
          : x.options,
    }));

  const errorText = (code: string | null): string | null => {
    switch (code) {
      case 'text':
        return t.editor.textRequired;
      case 'optionsMin':
        return t.editor.optionsMin;
      case 'optionsMax':
        return t.editor.optionsMax;
      case 'optionsEmpty':
        return t.editor.optionsEmpty;
      case 'numeric':
        return t.editor.numericInvalid;
      default:
        return null;
    }
  };

  const save = async (andNew: boolean) => {
    const code = validateQuestion(q);
    if (code) {
      setError(errorText(code));
      return;
    }
    const clean: Question = {
      ...q,
      text: q.text.trim(),
      options: q.type === 'single' || q.type === 'multiple' ? q.options.map((o) => ({ ...o, text: o.text.trim() })) : [],
      textAnswers: q.textAnswers.map((a) => a.trim()).filter(Boolean),
      updatedAt: Date.now(),
      isDemo: initial?.isDemo && initial.text === q.text ? initial.isDemo : false,
    };
    await questionsRepo.save(clean);
    notify(t.bank.saved, 'success');
    onSaved?.(clean);
    setDirty(false);
    if (andNew) {
      const next = emptyQuestion(q.type);
      next.collectionIds = q.collectionIds;
      next.subject = q.subject;
      next.grade = q.grade;
      next.category = q.category;
      next.difficulty = q.difficulty;
      setQState(next);
      setImageMode(false);
    } else onClose();
  };

  const close = async () => {
    if (dirty && !(await confirmDialog({ title: t.common.close, message: t.editor.unsavedConfirm, confirmLabel: t.common.close }))) return;
    onClose();
  };

  const keyed = hasAnswerKey(q);
  const noKeyOptions: NoKeyMethod[] = q.type === 'single' || q.type === 'multiple' || q.type === 'truefalse' ? ['option', 'manual', 'verbal'] : q.type === 'numeric' ? ['numeric', 'manual', 'verbal'] : q.type === 'text' || q.type === 'math' ? ['text', 'manual', 'verbal'] : ['manual', 'verbal'];
  const preview = useMemo(() => previewFromQuestion(q), [q]);

  return (
    <Dialog
      open={open}
      onClose={close}
      title={initial ? t.editor.editTitle : t.editor.newTitle}
      size="full"
      footer={
        <>
          {error && <p className="mr-auto text-sm font-bold text-danger" role="alert">{error}</p>}
          <Button variant="ghost" onClick={close}>
            {t.common.cancel}
          </Button>
          {!initial && (
            <Button variant="soft" onClick={() => save(true)}>
              {t.editor.saveAndNew}
            </Button>
          )}
          <Button variant="primary" onClick={() => save(false)}>
            {t.common.save}
          </Button>
        </>
      }
    >
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          <Field label={t.editor.type}>
            <div role="radiogroup" aria-label={t.editor.type} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {([...TYPES, 'image'] as TypeCard[]).map((ty) => {
                const active = ty === 'image' ? imageMode : !imageMode && q.type === ty;
                return (
                  <button
                    key={ty}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      if (ty === 'image') setImageMode(true);
                      else {
                        setImageMode(false);
                        setType(ty);
                      }
                    }}
                    className={cx(
                      'flex flex-col items-start gap-1 rounded-2xl border p-3 text-left transition',
                      active ? 'border-violet bg-violet/20 shadow-[0_0_0_1px_#7955FF]' : 'border-white/10 bg-white/[0.03] hover:border-white/25',
                    )}
                  >
                    <span className={active ? 'text-gold' : 'text-cyan'}>{TYPE_ICONS[ty]}</span>
                    <span className="font-display text-sm font-bold leading-tight text-white">{t.qtype[ty]}</span>
                    <span className="text-xs leading-snug text-muted">{t.qtypeHint[ty]}</span>
                  </button>
                );
              })}
            </div>
          </Field>

          {imageMode && (
            <div className="flex flex-col gap-3 rounded-2xl border border-cyan/25 bg-cyan/5 p-4">
              <p className="text-sm text-[#D9DEF5]">{t.editor.imageModeHint}</p>
              <ImageField imageId={q.imageId} onChange={(id) => patch({ imageId: id })} />
              <Field label={t.editor.answerKind}>
                <Select value={q.type} onChange={(e) => setType(e.target.value as QuestionType)}>
                  {TYPES.map((ty) => (
                    <option key={ty} value={ty}>
                      {t.qtype[ty]}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          )}

          <MathInput id="q-text" value={q.text} onChange={(text) => patch({ text })} label={t.editor.text} placeholder={t.editor.textPlaceholder} hint={t.editor.textHint} rows={3} preview={false} />

          {(q.type === 'single' || q.type === 'multiple') && (
            <Field label={t.editor.options} hint={t.editor.optionsHint}>
              <div className="flex flex-col gap-2">
                {q.options.map((o, i) => (
                  <OptionRow key={o.id} q={q} i={i} setQ={setQ} />
                ))}
                <Button
                  size="sm"
                  className="self-start"
                  icon={<Plus className="size-4" />}
                  disabled={q.options.length >= 8}
                  onClick={() => setQ((x) => ({ ...x, options: [...x.options, { id: uid(), text: '', correct: false }] }))}
                >
                  {t.editor.addOption}
                </Button>
              </div>
            </Field>
          )}
          {q.type === 'multiple' && <Toggle checked={q.partialScoring} onChange={(v) => patch({ partialScoring: v })} label={t.editor.partialScoring} hint={t.editor.partialScoringHint} />}

          {q.type === 'truefalse' && (
            <Field label={t.editor.tfAnswer}>
              <Segmented
                label={t.editor.tfAnswer}
                value={q.tfAnswer === null ? 'none' : q.tfAnswer ? 'true' : 'false'}
                onChange={(v) => patch({ tfAnswer: v === 'none' ? null : v === 'true' })}
                options={[
                  { value: 'true', label: t.tf.true },
                  { value: 'false', label: t.tf.false },
                  { value: 'none', label: t.editor.tfNone },
                ]}
              />
            </Field>
          )}

          {q.type === 'numeric' && (
            <div className="grid gap-4 sm:grid-cols-[1.4fr_1fr_1fr]">
              <Field label={t.editor.numericAnswer} hint={t.editor.numericAnswerHint} error={q.numericAnswer.trim() && !isValidNumericKey(q.numericAnswer) ? t.editor.numericInvalid : undefined}>
                <Input value={q.numericAnswer} onChange={(e) => patch({ numericAnswer: e.target.value })} inputMode="decimal" placeholder="120" />
              </Field>
              <Field label={t.editor.tolerance} hint={t.editor.toleranceHint}>
                <NumberInput value={q.numericTolerance} onChange={(v) => patch({ numericTolerance: Math.max(0, v) })} min={0} step={0.01} />
              </Field>
              <Field label={t.editor.unit}>
                <Input value={q.unit} onChange={(e) => patch({ unit: e.target.value })} placeholder={t.editor.unitPlaceholder} maxLength={20} />
              </Field>
            </div>
          )}

          {q.type === 'text' && (
            <>
              <Field label={t.editor.textAnswers} hint={t.editor.textAnswersHint}>
                <Textarea value={q.textAnswers.join('\n')} onChange={(e) => patch({ textAnswers: e.target.value.split('\n') })} rows={3} />
              </Field>
              <Toggle checked={q.caseSensitive} onChange={(v) => patch({ caseSensitive: v })} label={t.editor.caseSensitive} />
              <Toggle checked={q.ignoreDiacritics} onChange={(v) => patch({ ignoreDiacritics: v })} label={t.editor.ignoreDiacritics} />
            </>
          )}

          {q.type === 'math' && <MathInput value={q.mathAnswer} onChange={(mathAnswer) => patch({ mathAnswer })} label={t.editor.mathAnswer} hint={t.editor.mathAnswerHint} raw rows={2} placeholder="x = \pm 7" />}

          {!keyed && (
            <Field label={t.editor.noKeyMethod} hint={t.editor.noKeyHint}>
              <Select value={noKeyOptions.includes(q.noKeyMethod) ? q.noKeyMethod : noKeyOptions[0]} onChange={(e) => patch({ noKeyMethod: e.target.value as NoKeyMethod })}>
                {noKeyOptions.map((m) => (
                  <option key={m} value={m}>
                    {t.noKeyMethod[m]}
                  </option>
                ))}
              </Select>
            </Field>
          )}

          <button
            type="button"
            onClick={() => setAdvanced((v) => !v)}
            aria-expanded={advanced}
            className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 font-display font-bold text-white transition hover:bg-white/[0.06]"
          >
            {t.editor.advanced}
            <ChevronDown className={cx('size-5 transition-transform', advanced && 'rotate-180')} />
          </button>
          <AnimatePresence initial={false}>
            {advanced && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="flex flex-col gap-4 pb-1">
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label={t.editor.points} hint={t.editor.pointsDefault}>
                      <Input type="number" min={0} max={1000} value={q.points ?? ''} placeholder="10" onChange={(e) => patch({ points: e.target.value === '' ? null : Math.max(0, Math.round(Number(e.target.value))) })} />
                    </Field>
                    <Field label={t.editor.timeLimit} hint={t.editor.timeLimitDefault}>
                      <Input type="number" min={0} max={600} value={q.timeLimit ?? ''} placeholder="30" onChange={(e) => patch({ timeLimit: e.target.value === '' ? null : Math.max(0, Math.round(Number(e.target.value))) })} />
                    </Field>
                    <Field label={t.editor.difficulty}>
                      <Select value={q.difficulty ?? ''} onChange={(e) => patch({ difficulty: (e.target.value || null) as Difficulty | null })}>
                        <option value="">{t.editor.difficultyNone}</option>
                        {(['easy', 'medium', 'hard', 'expert'] as Difficulty[]).map((d) => (
                          <option key={d} value={d}>
                            {t.difficulty[d]}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label={t.editor.subject}>
                      <Input value={q.subject} onChange={(e) => patch({ subject: e.target.value })} placeholder={t.editor.subjectPlaceholder} maxLength={60} />
                    </Field>
                    <Field label={t.editor.grade}>
                      <Input value={q.grade} onChange={(e) => patch({ grade: e.target.value })} placeholder={t.editor.gradePlaceholder} maxLength={20} />
                    </Field>
                    <Field label={t.editor.category}>
                      <Input value={q.category} onChange={(e) => patch({ category: e.target.value })} placeholder={t.editor.categoryPlaceholder} list="q-categories" maxLength={60} />
                      <datalist id="q-categories">
                        {(categories ?? []).map((c) => (
                          <option key={c} value={c} />
                        ))}
                      </datalist>
                    </Field>
                  </div>
                  <Field label={t.editor.tags}>
                    <Input value={q.tags.join(', ')} onChange={(e) => patch({ tags: parseList(e.target.value, /,/) })} placeholder={t.editor.tagsPlaceholder} />
                  </Field>
                  {!imageMode && <ImageField imageId={q.imageId} onChange={(id) => patch({ imageId: id })} />}
                  <MathInput value={q.hint} onChange={(hint) => patch({ hint })} label={t.editor.hint} placeholder={t.editor.hintPlaceholder} rows={2} />
                  <MathInput value={q.explanation} onChange={(explanation) => patch({ explanation })} label={t.editor.explanation} placeholder={t.editor.explanationPlaceholder} rows={2} />
                  {!!collections?.length && (
                    <Field label={t.editor.collections}>
                      <div className="flex flex-wrap gap-2">
                        {collections.map((c) => {
                          const on = q.collectionIds.includes(c.id);
                          return (
                            <button
                              key={c.id}
                              type="button"
                              aria-pressed={on}
                              onClick={() => patch({ collectionIds: on ? q.collectionIds.filter((x) => x !== c.id) : [...q.collectionIds, c.id] })}
                              className={cx('inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold transition', on ? 'border-violet bg-violet/25 text-white' : 'border-white/12 text-muted hover:text-white')}
                            >
                              {on ? <SquareCheck className="size-4" /> : <Square className="size-4" />}
                              {c.name}
                            </button>
                          );
                        })}
                      </div>
                    </Field>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <aside className="flex flex-col gap-3 xl:sticky xl:top-0 xl:self-start">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wider text-faint">
              <MessageSquareText className="size-4" /> {t.editor.preview}
            </h3>
            <button type="button" onClick={() => setShowAnswerPreview((v) => !v)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-white" aria-pressed={showAnswerPreview}>
              {showAnswerPreview ? <CheckCircle2 className="size-4 text-success" /> : <Circle className="size-4" />}
              {t.terms.showAnswer}
            </button>
          </div>
          <div className="rounded-3xl border border-white/10 bg-[radial-gradient(circle_at_30%_0%,rgba(121,85,255,0.25),transparent_60%),#0B1233] p-5">
            {q.text.trim() || q.imageId ? (
              <QuestionCard question={preview.question} answer={showAnswerPreview ? preview.answer : null} selected={[]} evaluated={false} compact />
            ) : (
              <p className="py-10 text-center text-muted">{t.editor.previewEmpty}</p>
            )}
          </div>
          {!keyed && <p className="text-sm text-muted">{t.bank.noAnswerKey} · {t.noKeyMethod[q.noKeyMethod]}</p>}
        </aside>
      </div>
    </Dialog>
  );
}
