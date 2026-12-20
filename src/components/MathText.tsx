import { memo, useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { cx } from './ui';

type Part = { kind: 'text'; value: string } | { kind: 'math'; value: string; display: boolean };

/** Splits "text $math$ text $$display$$" into parts. "\$" is a literal dollar sign. */
export function splitMath(input: string): Part[] {
  const parts: Part[] = [];
  const re = /\$\$([\s\S]+?)\$\$|(?<!\\)\$((?:\\\$|[^$])+?)\$/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input))) {
    if (m.index > last) parts.push({ kind: 'text', value: input.slice(last, m.index) });
    parts.push({ kind: 'math', value: (m[1] ?? m[2]).trim(), display: m[1] !== undefined });
    last = m.index + m[0].length;
  }
  if (last < input.length) parts.push({ kind: 'text', value: input.slice(last) });
  return parts.map((p) => (p.kind === 'text' ? { ...p, value: p.value.replace(/\\\$/g, '$') } : p));
}

const cache = new Map<string, string>();

export function renderMath(expr: string, display = false): { html: string; error: boolean } {
  const key = `${display ? 'D' : 'I'}:${expr}`;
  const hit = cache.get(key);
  if (hit !== undefined) return { html: hit, error: false };
  try {
    // KaTeX escapes all user input; `trust: false` blocks \href, \url and raw HTML.
    const html = katex.renderToString(expr, { displayMode: display, throwOnError: true, trust: false, strict: 'ignore', maxSize: 20, maxExpand: 200, output: 'htmlAndMathml' });
    if (cache.size > 500) cache.clear();
    cache.set(key, html);
    return { html, error: false };
  } catch {
    return { html: '', error: true };
  }
}

export function hasMath(s: string): boolean {
  return /\$[^$]+\$/.test(s);
}

export const MathText = memo(function MathText({ text, className, block }: { text: string; className?: string; block?: boolean }) {
  const parts = useMemo(() => splitMath(text ?? ''), [text]);
  const Tag = block ? 'div' : 'span';
  return (
    <Tag className={cx('whitespace-pre-wrap break-words', className)}>
      {parts.map((p, i) => {
        if (p.kind === 'text') return <span key={i}>{p.value}</span>;
        const r = renderMath(p.value, p.display);
        if (r.error) return <code key={i} className="rounded bg-danger/15 px-1 text-danger">{p.value}</code>;
        // eslint-disable-next-line react/no-danger -- KaTeX output generated from escaped input with trust disabled
        return <span key={i} dangerouslySetInnerHTML={{ __html: r.html }} />;
      })}
    </Tag>
  );
});
