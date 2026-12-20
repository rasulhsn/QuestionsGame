import { useRef, type RefObject } from 'react';
import { t } from '../i18n/az';
import { MathText } from './MathText';
import { cx } from './ui';

interface Snippet {
  label: string;
  preview: string;
  insert: string;
  /** caret offset from start of inserted text (defaults to end) */
  caret?: number;
}

const SNIPPETS: Snippet[] = [
  { label: t.math.fraction, preview: '\\frac{a}{b}', insert: '\\frac{}{}', caret: 6 },
  { label: t.math.sqrt, preview: '\\sqrt{x}', insert: '\\sqrt{}', caret: 6 },
  { label: t.math.nthRoot, preview: '\\sqrt[n]{x}', insert: '\\sqrt[3]{}', caret: 9 },
  { label: t.math.square, preview: 'x^2', insert: '^2' },
  { label: t.math.power, preview: 'x^n', insert: '^{}', caret: 2 },
  { label: t.math.subscript, preview: 'x_1', insert: '_{}', caret: 2 },
  { label: t.math.parens, preview: '(\\,)', insert: '\\left(  \\right)', caret: 7 },
  { label: t.math.times, preview: '\\times', insert: '\\times ' },
  { label: t.math.divide, preview: '\\div', insert: '\\div ' },
  { label: t.math.pm, preview: '\\pm', insert: '\\pm ' },
  { label: t.math.pi, preview: '\\pi', insert: '\\pi ' },
  { label: t.math.infinity, preview: '\\infty', insert: '\\infty ' },
  { label: t.math.gt, preview: '>', insert: '> ' },
  { label: t.math.lt, preview: '<', insert: '< ' },
  { label: t.math.ge, preview: '\\geq', insert: '\\geq ' },
  { label: t.math.le, preview: '\\leq', insert: '\\leq ' },
  { label: t.math.ne, preview: '\\neq', insert: '\\neq ' },
  { label: t.math.approx, preview: '\\approx', insert: '\\approx ' },
  { label: t.math.angle, preview: '\\angle', insert: '\\angle ' },
  { label: t.math.degree, preview: '30^\\circ', insert: '^\\circ' },
  { label: t.math.triangle, preview: '\\triangle', insert: '\\triangle ' },
  { label: t.math.perp, preview: '\\perp', insert: '\\perp ' },
  { label: t.math.parallel, preview: '\\parallel', insert: '\\parallel ' },
  { label: t.math.integral, preview: '\\int', insert: '\\int_{}^{} \\,dx', caret: 6 },
];

function insideMath(text: string, pos: number): boolean {
  const before = text.slice(0, pos).replace(/\\\$/g, '');
  return (before.match(/\$/g)?.length ?? 0) % 2 === 1;
}

export function insertSnippet(el: HTMLTextAreaElement | HTMLInputElement, value: string, snippet: Snippet, forceRaw = false): { value: string; caret: number } {
  const start = el.selectionStart ?? value.length;
  const end = el.selectionEnd ?? value.length;
  const selected = value.slice(start, end);
  let ins = snippet.insert;
  let caret = snippet.caret ?? ins.length;
  if (selected && ins.includes('{}')) {
    const at = ins.indexOf('{}') + 1;
    ins = ins.slice(0, at) + selected + ins.slice(at);
    caret = ins.length;
  }
  if (!forceRaw && !insideMath(value, start)) {
    ins = `$${ins}$`;
    caret += 1;
  }
  return { value: value.slice(0, start) + ins + value.slice(end), caret: start + caret };
}

export function MathToolbar({
  targetRef,
  value,
  onChange,
  raw = false,
  compact = false,
}: {
  targetRef: RefObject<HTMLTextAreaElement | HTMLInputElement | null>;
  value: string;
  onChange: (v: string) => void;
  raw?: boolean;
  compact?: boolean;
}) {
  const lastSel = useRef<[number, number] | null>(null);
  const apply = (s: Snippet) => {
    const el = targetRef.current;
    if (!el) return;
    if (lastSel.current && document.activeElement !== el) el.setSelectionRange(...lastSel.current);
    const r = insertSnippet(el, value, s, raw);
    onChange(r.value);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(r.caret, r.caret);
    });
  };
  return (
    <div role="toolbar" aria-label={t.editor.mathToolbar} className={cx('flex flex-wrap gap-1', compact ? '' : 'rounded-2xl border border-white/10 bg-black/20 p-1.5')}>
      {!raw && (
        <button
          type="button"
          title={t.math.wrap}
          aria-label={t.math.wrap}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => apply({ label: t.math.wrap, preview: '', insert: '', caret: 0 })}
          className="inline-flex h-9 items-center rounded-lg border border-cyan/30 bg-cyan/10 px-2.5 font-mono text-sm font-bold text-cyan hover:bg-cyan/20"
        >
          $…$
        </button>
      )}
      {SNIPPETS.map((s) => (
        <button
          key={s.label}
          type="button"
          title={s.label}
          aria-label={s.label}
          onMouseDown={(e) => {
            e.preventDefault();
            const el = targetRef.current;
            if (el) lastSel.current = [el.selectionStart ?? 0, el.selectionEnd ?? 0];
          }}
          onClick={() => apply(s)}
          className="inline-flex h-9 min-w-9 items-center justify-center rounded-lg bg-white/6 px-2 text-white transition hover:bg-white/14"
        >
          <MathText text={`$${s.preview}$`} className="pointer-events-none text-[13px]" />
        </button>
      ))}
    </div>
  );
}
