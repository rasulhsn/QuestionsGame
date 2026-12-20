import { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Copy, FileUp, Upload } from 'lucide-react';
import { Button, Dialog, Segmented, cx } from './ui';
import { t } from '../i18n/az';
import { applyQuestionImport, ImportError, MAX_IMPORT_BYTES, previewQuestionsExcel, previewQuestionsJson, type ImportPreview } from '../io/questionsIO';
import { notify, confirmDialog } from '../store/ui';
import type { Question } from '../types';

export function ImportQuestionsDialog({ open, onClose, onImported }: { open: boolean; onClose: () => void; onImported?: (qs: Question[]) => void }) {
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const reset = () => {
    setPreview(null);
    setMode('merge');
  };
  const close = () => {
    reset();
    onClose();
  };

  const handle = async (file: File) => {
    if (file.size > MAX_IMPORT_BYTES) return notify(t.io.fileTooBig(60), 'error');
    const name = file.name.toLowerCase();
    setBusy(true);
    try {
      if (name.endsWith('.json')) setPreview(await previewQuestionsJson(await file.text()));
      else if (name.endsWith('.xlsx')) setPreview(await previewQuestionsExcel(file));
      else notify(t.io.badType, 'error');
    } catch (e) {
      notify(e instanceof ImportError ? e.message : t.io.readError, 'error');
    } finally {
      setBusy(false);
    }
  };

  const apply = async () => {
    if (!preview) return;
    if (mode === 'replace' && !(await confirmDialog({ title: t.io.modeReplace, message: t.io.replaceWarn, danger: true, confirmLabel: t.io.doImport }))) return;
    setBusy(true);
    try {
      const n = await applyQuestionImport(preview, mode);
      notify(n ? t.io.imported(n) : t.io.nothingToImport, n ? 'success' : 'info');
      onImported?.(mode === 'replace' ? [...preview.fresh, ...preview.duplicates] : preview.fresh);
      close();
    } finally {
      setBusy(false);
    }
  };

  const count = preview ? (mode === 'replace' ? preview.fresh.length + preview.duplicates.length : preview.fresh.length) : 0;

  return (
    <Dialog
      open={open}
      onClose={close}
      title={t.io.importTitle}
      icon={<FileUp className="size-6" />}
      size="md"
      footer={
        preview ? (
          <>
            <Button variant="ghost" onClick={reset}>
              {t.common.back}
            </Button>
            <Button variant="primary" onClick={apply} loading={busy} disabled={!count}>
              {t.io.doImport} ({count})
            </Button>
          </>
        ) : undefined
      }
    >
      {!preview ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            const f = e.dataTransfer.files?.[0];
            if (f) void handle(f);
          }}
          className={cx('flex flex-col items-center gap-4 rounded-3xl border-2 border-dashed px-6 py-12 text-center transition', drag ? 'border-cyan bg-cyan/10' : 'border-white/15')}
        >
          <Upload className="size-10 text-cyan" />
          <p className="text-lg font-bold">{t.io.dropHint}</p>
          <p className="text-sm text-muted">{t.io.supported('JSON, Excel (.xlsx)')}</p>
          <Button variant="primary" loading={busy} onClick={() => input.current?.click()}>
            {t.io.chooseFile}
          </Button>
          <input
            ref={input}
            type="file"
            accept=".json,.xlsx,application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void handle(f);
            }}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <h3 className="font-display text-lg font-extrabold">{t.io.preview}</h3>
          <ul className="flex flex-col gap-2 text-[15px]">
            <li className="flex items-center gap-2 text-success">
              <CheckCircle2 className="size-5" /> {t.io.newItems(preview.fresh.length)}
            </li>
            {preview.duplicates.length > 0 && (
              <li className="flex items-center gap-2 text-muted">
                <Copy className="size-5" /> {t.io.duplicates(preview.duplicates.length)}
              </li>
            )}
            {preview.errors.length > 0 && (
              <li className="flex items-center gap-2 text-warn">
                <AlertTriangle className="size-5" /> {t.io.invalid(preview.errors.length)}
              </li>
            )}
          </ul>
          {preview.errors.length > 0 && (
            <ul className="scroll-thin max-h-40 overflow-y-auto rounded-2xl bg-black/25 p-3 text-sm text-[#D9DEF5]">
              {preview.errors.slice(0, 50).map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          <Segmented
            label={t.io.modeMerge}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'merge', label: t.io.modeMerge },
              { value: 'replace', label: t.io.modeReplace },
            ]}
          />
          {mode === 'replace' && <p className="text-sm font-semibold text-warn">{t.io.replaceWarn}</p>}
        </div>
      )}
    </Dialog>
  );
}
