import { Search, X } from 'lucide-react';
import type { Difficulty, Question, QuestionType } from '../types';
import { compareAz, t } from '../i18n/az';
import { Input, Select, Button } from './ui';
import { hasAnswerKey } from '../engine/question';
import { normalizeAnswer } from '../lib/text';

export interface QFilters {
  search: string;
  subject: string;
  grade: string;
  difficulty: Difficulty | '' | 'none';
  type: QuestionType | 'image' | '';
  category: string;
  answer: '' | 'with' | 'without';
}

export const emptyFilters = (): QFilters => ({ search: '', subject: '', grade: '', difficulty: '', type: '', category: '', answer: '' });

export function applyFilters(qs: Question[], f: QFilters): Question[] {
  const term = normalizeAnswer(f.search, { ignoreDiacritics: true });
  return qs.filter((q) => {
    if (f.subject && q.subject !== f.subject) return false;
    if (f.grade && q.grade !== f.grade) return false;
    if (f.difficulty === 'none' ? q.difficulty !== null : f.difficulty && q.difficulty !== f.difficulty) return false;
    if (f.type === 'image' ? !q.imageId : f.type && q.type !== f.type) return false;
    if (f.category && q.category !== f.category) return false;
    if (f.answer === 'with' && !hasAnswerKey(q)) return false;
    if (f.answer === 'without' && hasAnswerKey(q)) return false;
    if (term) {
      const hay = normalizeAnswer([q.text, q.category, q.subject, q.tags.join(' '), ...q.options.map((o) => o.text)].join(' '), { ignoreDiacritics: true });
      if (!hay.includes(term)) return false;
    }
    return true;
  });
}

export function isFiltered(f: QFilters): boolean {
  return Object.values(f).some(Boolean);
}

export function QuestionFilterBar({ all, value, onChange, compact }: { all: Question[]; value: QFilters; onChange: (f: QFilters) => void; compact?: boolean }) {
  const uniq = (k: 'subject' | 'grade' | 'category') => [...new Set(all.map((q) => q[k]).filter(Boolean))].sort(compareAz);
  const set = (p: Partial<QFilters>) => onChange({ ...value, ...p });
  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-faint" />
        <Input value={value.search} onChange={(e) => set({ search: e.target.value })} placeholder={t.common.searchPlaceholder} aria-label={t.common.search} className="pl-11" />
      </div>
      <div className={compact ? 'grid grid-cols-2 gap-2 sm:grid-cols-3' : 'grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6'}>
        <Select value={value.subject} onChange={(e) => set({ subject: e.target.value })} aria-label={t.bank.filterSubject}>
          <option value="">{t.bank.filterSubject}: {t.common.all}</option>
          {uniq('subject').map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
        <Select value={value.grade} onChange={(e) => set({ grade: e.target.value })} aria-label={t.bank.filterGrade}>
          <option value="">{t.bank.filterGrade}: {t.common.all}</option>
          {uniq('grade').map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
        <Select value={value.difficulty} onChange={(e) => set({ difficulty: e.target.value as QFilters['difficulty'] })} aria-label={t.bank.filterDifficulty}>
          <option value="">{t.bank.filterDifficulty}: {t.common.all}</option>
          {(['easy', 'medium', 'hard', 'expert'] as Difficulty[]).map((d) => (
            <option key={d} value={d}>
              {t.difficulty[d]}
            </option>
          ))}
          <option value="none">{t.history.noDifficulty}</option>
        </Select>
        <Select value={value.type} onChange={(e) => set({ type: e.target.value as QFilters['type'] })} aria-label={t.bank.filterType}>
          <option value="">{t.bank.filterType}: {t.common.all}</option>
          {(['single', 'multiple', 'truefalse', 'numeric', 'text', 'open', 'math', 'image'] as const).map((ty) => (
            <option key={ty} value={ty}>
              {ty === 'image' ? t.bank.withImage : t.qtype[ty]}
            </option>
          ))}
        </Select>
        <Select value={value.category} onChange={(e) => set({ category: e.target.value })} aria-label={t.bank.filterCategory}>
          <option value="">{t.bank.filterCategory}: {t.common.all}</option>
          {uniq('category').map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
        <Select value={value.answer} onChange={(e) => set({ answer: e.target.value as QFilters['answer'] })} aria-label={t.bank.filterAnswer}>
          <option value="">{t.bank.filterAnswer}: {t.common.all}</option>
          <option value="with">{t.bank.withAnswer}</option>
          <option value="without">{t.bank.withoutAnswer}</option>
        </Select>
      </div>
      {isFiltered(value) && (
        <Button size="sm" variant="ghost" className="self-start" icon={<X className="size-4" />} onClick={() => onChange(emptyFilters())}>
          {t.common.clearFilters}
        </Button>
      )}
    </div>
  );
}
