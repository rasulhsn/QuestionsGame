import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, Dices, Download, FileSpreadsheet, FileUp, FolderPlus, Layers, MoreHorizontal, Pencil, Plus, Sparkles, Trash2, FolderMinus, FolderInput } from 'lucide-react';
import { db } from '../db/db';
import { collectionsRepo, questionsRepo } from '../db/repo';
import type { Question } from '../types';
import { t, compareAz } from '../i18n/az';
import { Button, Dialog, EmptyState, NumberInput, Panel, SectionTitle, Select, Spinner, cx, Badge, IconButton } from '../components/ui';
import { QuestionFilterBar, applyFilters, emptyFilters, isFiltered, type QFilters } from '../components/QuestionFilters';
import { QuestionRow } from '../components/QuestionRow';
import { QuestionEditor } from '../components/QuestionEditor';
import { QuestionCard, previewFromQuestion } from '../components/QuestionCard';
import { ImportQuestionsDialog } from '../components/ImportQuestionsDialog';
import { confirmDialog, notify, promptDialog } from '../store/ui';
import { sample } from '../lib/random';
import { seedDemo } from '../db/demo';
import { downloadExcelTemplate, exportQuestionsExcel, exportQuestionsJson } from '../io/questionsIO';

export default function BankPage() {
  const questions = useLiveQuery(() => db.questions.orderBy('updatedAt').reverse().toArray(), []);
  const collections = useLiveQuery(() => db.collections.toArray(), []);
  const [collection, setCollection] = useState<string | null>(null);
  const [filters, setFilters] = useState<QFilters>(emptyFilters());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Question | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [previewQ, setPreviewQ] = useState<Question | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [randomOpen, setRandomOpen] = useState(false);
  const [randomN, setRandomN] = useState(10);
  const [limit, setLimit] = useState(150);

  const inCollection = useMemo(() => (questions ?? []).filter((q) => !collection || q.collectionIds.includes(collection)), [questions, collection]);
  const filtered = useMemo(() => applyFilters(inCollection, filters), [inCollection, filters]);
  const sortedCollections = (collections ?? []).slice().sort((a, b) => compareAz(a.name, b.name));
  const activeCollection = collections?.find((c) => c.id === collection) ?? null;
  const selectedList = (questions ?? []).filter((q) => selected.has(q.id));

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const remove = async (ids: string[]) => {
    const ok = await confirmDialog({
      title: t.bank.deleteQuestion,
      message: ids.length === 1 ? t.bank.deleteQuestionConfirm : t.bank.bulkDeleteConfirm(ids.length),
      danger: true,
      confirmLabel: t.common.delete,
    });
    if (!ok) return;
    await questionsRepo.remove(ids);
    setSelected((s) => new Set([...s].filter((x) => !ids.includes(x))));
    notify(t.bank.deleted(ids.length), 'success');
  };

  const newCollection = async () => {
    const name = await promptDialog({ title: t.bank.newCollection, label: t.bank.collectionName, initial: '' });
    if (!name?.trim()) return;
    const c = await collectionsRepo.create(name);
    setCollection(c.id);
  };

  const renameCollection = async () => {
    if (!activeCollection) return;
    const name = await promptDialog({ title: t.bank.renameCollection, label: t.bank.collectionName, initial: activeCollection.name });
    if (!name?.trim()) return;
    await collectionsRepo.save({ ...activeCollection, name: name.trim() });
  };

  const deleteCollection = async () => {
    if (!activeCollection) return;
    const ok = await confirmDialog({ title: t.bank.deleteCollection, message: t.bank.deleteCollectionConfirm(activeCollection.name), danger: true, confirmLabel: t.common.delete });
    if (!ok) return;
    await collectionsRepo.remove(activeCollection.id);
    setCollection(null);
  };

  if (!questions || !collections) return <Spinner />;

  return (
    <div className="flex flex-col gap-6">
      <SectionTitle
        title={t.bank.title}
        subtitle={t.bank.subtitle}
        actions={
          <>
            <Button icon={<FileUp className="size-5" />} onClick={() => setImportOpen(true)}>
              {t.common.import}
            </Button>
            <Button icon={<Download className="size-5" />} onClick={() => setExportOpen(true)} disabled={!questions.length}>
              {t.common.export}
            </Button>
            <Button
              variant="primary"
              icon={<Plus className="size-5" />}
              onClick={() => {
                setEditing(null);
                setEditorOpen(true);
              }}
            >
              {t.terms.addQuestion}
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <Panel className="h-fit p-3" as="aside">
          <h2 className="px-2 pb-2 pt-1 text-sm font-bold uppercase tracking-wider text-faint">{t.bank.collections}</h2>
          <ul className="flex flex-col gap-1">
            <li>
              <button type="button" onClick={() => setCollection(null)} aria-current={!collection ? 'true' : undefined} className={cx('flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition', !collection ? 'bg-white/12' : 'hover:bg-white/6')}>
                <Layers className="size-5 text-cyan" />
                <span className="flex-1 font-display font-bold">{t.bank.allQuestions}</span>
                <span className="text-sm tabular-nums text-muted">{questions.length}</span>
              </button>
            </li>
            {sortedCollections.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => setCollection(c.id)} aria-current={collection === c.id ? 'true' : undefined} className={cx('flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition', collection === c.id ? 'bg-white/12' : 'hover:bg-white/6')}>
                  <span className="size-3 shrink-0 rounded-full" style={{ background: c.color }} />
                  <span className="min-w-0 flex-1 truncate font-display font-bold">{c.name}</span>
                  <span className="text-sm tabular-nums text-muted">{questions.filter((q) => q.collectionIds.includes(c.id)).length}</span>
                </button>
              </li>
            ))}
          </ul>
          <Button size="sm" variant="ghost" className="mt-2 w-full" icon={<FolderPlus className="size-4" />} onClick={newCollection}>
            {t.bank.newCollection}
          </Button>
        </Panel>

        <Panel className="flex min-w-0 flex-col gap-4 p-4 sm:p-5">
          {activeCollection && (
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-auto font-display text-xl font-extrabold">{activeCollection.name}</h2>
              <IconButton label={t.bank.renameCollection} icon={<Pencil className="size-4" />} size="sm" onClick={renameCollection} />
              <IconButton label={t.bank.deleteCollection} icon={<Trash2 className="size-4" />} size="sm" onClick={deleteCollection} className="hover:text-danger" />
            </div>
          )}
          <QuestionFilterBar all={inCollection} value={filters} onChange={setFilters} />

          <div className="flex flex-wrap items-center gap-2 border-y border-white/7 py-2">
            <span className="text-sm font-semibold text-muted">{t.bank.count(filtered.length, inCollection.length)}</span>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set(filtered.map((q) => q.id)))} disabled={!filtered.length}>
              {t.common.selectAll}
            </Button>
            <Button size="sm" variant="ghost" icon={<Dices className="size-4" />} onClick={() => setRandomOpen(true)} disabled={!filtered.length}>
              {t.bank.randomPick}
            </Button>
            {selected.size > 0 && (
              <div className="ml-auto flex flex-wrap items-center gap-2">
                <Badge color="#9B82FF">{t.common.selected(selected.size)}</Badge>
                {!!collections.length && (
                  <Select
                    value=""
                    aria-label={t.bank.addToCollection}
                    className="h-9 w-52 text-sm"
                    onChange={async (e) => {
                      if (!e.target.value) return;
                      await questionsRepo.setCollection([...selected], e.target.value, true);
                      notify(t.bank.addedToCollection(selected.size), 'success');
                    }}
                  >
                    <option value="">{t.bank.addToCollection}…</option>
                    {sortedCollections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                )}
                {activeCollection && (
                  <Button
                    size="sm"
                    icon={<FolderMinus className="size-4" />}
                    onClick={async () => {
                      await questionsRepo.setCollection([...selected], activeCollection.id, false);
                      notify(t.bank.removedFromCollection(selected.size), 'success');
                      setSelected(new Set());
                    }}
                  >
                    {t.bank.removeFromCollection}
                  </Button>
                )}
                <Button size="sm" icon={<Download className="size-4" />} onClick={() => exportQuestionsJson(selectedList)}>
                  JSON
                </Button>
                <Button size="sm" variant="danger" icon={<Trash2 className="size-4" />} onClick={() => remove([...selected])}>
                  {t.common.delete}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                  {t.common.deselectAll}
                </Button>
              </div>
            )}
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="size-8" />}
              title={isFiltered(filters) ? t.bank.emptyFiltered : t.bank.empty}
              text={isFiltered(filters) ? undefined : t.bank.emptyHint}
              action={
                !isFiltered(filters) && (
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button
                      variant="primary"
                      icon={<Plus className="size-5" />}
                      onClick={() => {
                        setEditing(null);
                        setEditorOpen(true);
                      }}
                    >
                      {t.terms.addQuestion}
                    </Button>
                    {!questions.some((q) => q.isDemo) && (
                      <Button icon={<Sparkles className="size-5 text-gold" />} onClick={() => seedDemo().then(() => notify(t.settings.demoAdded, 'success'))}>
                        {t.bank.loadDemo}
                      </Button>
                    )}
                  </div>
                )
              }
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {filtered.slice(0, limit).map((q) => (
                <QuestionRow
                  key={q.id}
                  q={q}
                  selected={selected.has(q.id)}
                  onToggle={() => toggle(q.id)}
                  onPreview={() => setPreviewQ(q)}
                  onEdit={() => {
                    setEditing(q);
                    setEditorOpen(true);
                  }}
                  onDuplicate={async () => {
                    await questionsRepo.duplicate(q);
                    notify(t.bank.duplicated, 'success');
                  }}
                  onDelete={() => remove([q.id])}
                />
              ))}
              {filtered.length > limit && (
                <Button variant="ghost" icon={<MoreHorizontal className="size-5" />} onClick={() => setLimit((l) => l + 150)}>
                  {t.common.more}
                </Button>
              )}
            </ul>
          )}
        </Panel>
      </div>

      <QuestionEditor open={editorOpen} initial={editing} onClose={() => setEditorOpen(false)} defaultCollectionId={collection} />
      <ImportQuestionsDialog open={importOpen} onClose={() => setImportOpen(false)} />

      <Dialog open={!!previewQ} onClose={() => setPreviewQ(null)} title={t.common.preview} size="lg">
        {previewQ && <QuestionCard {...previewFromQuestion(previewQ)} selected={[]} evaluated={false} />}
      </Dialog>

      <Dialog open={exportOpen} onClose={() => setExportOpen(false)} title={t.common.export} icon={<Download className="size-6" />} size="sm">
        <div className="flex flex-col gap-2">
          <Button
            icon={<FolderInput className="size-5" />}
            onClick={async () => {
              await exportQuestionsJson(selectedList.length ? selectedList : filtered);
              setExportOpen(false);
              notify(t.io.exportDone, 'success');
            }}
          >
            {t.bank.exportJson}
          </Button>
          <Button
            icon={<FileSpreadsheet className="size-5" />}
            onClick={async () => {
              await exportQuestionsExcel(selectedList.length ? selectedList : filtered);
              setExportOpen(false);
              notify(t.io.exportDone, 'success');
            }}
          >
            {t.bank.exportExcel}
          </Button>
          <Button variant="ghost" icon={<FileSpreadsheet className="size-5" />} onClick={() => downloadExcelTemplate()}>
            {t.bank.template}
          </Button>
          <p className="mt-2 text-sm text-muted">{t.bank.count(selectedList.length || filtered.length, questions.length)}</p>
        </div>
      </Dialog>

      <Dialog
        open={randomOpen}
        onClose={() => setRandomOpen(false)}
        title={t.bank.randomPickTitle}
        icon={<Dices className="size-6" />}
        size="sm"
        footer={
          <Button
            variant="primary"
            onClick={() => {
              const picked = sample(filtered, randomN);
              setSelected(new Set(picked.map((q) => q.id)));
              setRandomOpen(false);
              notify(t.bank.randomPicked(picked.length), 'success');
            }}
          >
            {t.common.select}
          </Button>
        }
      >
        <label className="flex flex-col gap-2 text-sm font-bold text-[#D9DEF5]">
          {t.bank.randomPickLabel}
          <NumberInput value={randomN} onChange={setRandomN} min={1} max={filtered.length} />
        </label>
        <p className="mt-2 text-sm text-muted">{t.bank.randomPickHint(filtered.length)}</p>
      </Dialog>
    </div>
  );
}
