import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Info, XCircle, Keyboard } from 'lucide-react';
import { useUI } from '../store/ui';
import { t } from '../i18n/az';
import { Button, Dialog, Input, Kbd } from './ui';

const icons = {
  info: <Info className="size-5 text-cyan" />,
  success: <CheckCircle2 className="size-5 text-success" />,
  error: <XCircle className="size-5 text-danger" />,
  warning: <AlertTriangle className="size-5 text-warn" />,
};

export function Toaster() {
  const toasts = useUI((s) => s.toasts);
  const dismiss = useUI((s) => s.dismiss);
  return (
    <div aria-live="polite" aria-atomic="false" className="pointer-events-none fixed inset-x-0 bottom-4 z-[95] flex flex-col items-center gap-2 px-4">
      <AnimatePresence>
        {toasts.map((tt) => (
          <motion.div
            key={tt.id}
            layout
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            className="glass-strong pointer-events-auto flex max-w-lg items-center gap-3 rounded-2xl px-4 py-3 text-[15px] font-semibold text-white"
            role={tt.kind === 'error' ? 'alert' : 'status'}
            onClick={() => dismiss(tt.id)}
          >
            {icons[tt.kind]}
            <span>{tt.text}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function ConfirmHost() {
  const req = useUI((s) => s.confirm);
  const [typed, setTyped] = useState('');
  useEffect(() => setTyped(''), [req?.id]);
  const ok = !req?.typeToConfirm || typed.trim().toLocaleUpperCase('az') === req.typeToConfirm.toLocaleUpperCase('az');
  return (
    <Dialog
      open={!!req}
      onClose={() => req?.resolve(false)}
      title={req?.title ?? ''}
      size="sm"
      icon={req?.danger ? <AlertTriangle className="size-6 text-danger" /> : undefined}
      footer={
        <>
          <Button variant="ghost" onClick={() => req?.resolve(false)}>
            {req?.cancelLabel ?? t.common.cancel}
          </Button>
          <Button variant={req?.danger ? 'danger' : 'primary'} disabled={!ok} onClick={() => req?.resolve(true)} data-autofocus={!req?.typeToConfirm ? true : undefined}>
            {req?.confirmLabel ?? t.common.confirm}
          </Button>
        </>
      }
    >
      <p className="whitespace-pre-line text-[15px] leading-relaxed text-[#D9DEF5]">{req?.message}</p>
      {req?.typeToConfirm && (
        <div className="mt-4">
          <p className="mb-2 text-sm text-muted">{t.settings.clearAllTypeHint}</p>
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} data-autofocus aria-label={t.settings.clearAllTypeHint} />
        </div>
      )}
    </Dialog>
  );
}

export function PromptHost() {
  const req = useUI((s) => s.prompt);
  const [value, setValue] = useState('');
  useEffect(() => setValue(req?.initial ?? ''), [req?.id, req?.initial]);
  const submit = () => req?.resolve(value);
  return (
    <Dialog
      open={!!req}
      onClose={() => req?.resolve(null)}
      title={req?.title ?? ''}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={() => req?.resolve(null)}>
            {t.common.cancel}
          </Button>
          <Button variant="primary" onClick={submit} disabled={!value.trim()}>
            {req?.confirmLabel ?? t.common.save}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) submit();
        }}
      >
        <label className="mb-2 block text-sm font-bold text-[#D9DEF5]">
          {req?.label}
          <Input className="mt-2" type={req?.type ?? 'text'} value={value} onChange={(e) => setValue(e.target.value)} data-autofocus />
        </label>
      </form>
    </Dialog>
  );
}

export function ShortcutsDialog() {
  const open = useUI((s) => s.shortcutsOpen);
  const set = useUI((s) => s.setShortcutsOpen);
  const rows: [string[], string][] = [
    [['Space'], t.shortcuts.space],
    [['Enter'], t.shortcuts.enter],
    [['1', '…', '8'], t.shortcuts.numbers],
    [['→'], t.shortcuts.right],
    [['P'], t.shortcuts.p],
    [['F'], t.shortcuts.f],
    [['M'], t.shortcuts.m],
    [['Esc'], t.shortcuts.escape],
    [['Ctrl', 'Z'], t.shortcuts.undo],
    [['?'], t.shortcuts.help],
  ];
  return (
    <Dialog open={open} onClose={() => set(false)} title={t.shortcuts.title} icon={<Keyboard className="size-6" />} size="sm">
      <ul className="divide-y divide-white/8">
        {rows.map(([keys, label]) => (
          <li key={label} className="flex items-center justify-between gap-4 py-2.5">
            <span className="text-[15px] text-[#D9DEF5]">{label}</span>
            <span className="flex items-center gap-1">
              {keys.map((k) => (k === '…' ? <span key={k} className="text-muted">…</span> : <Kbd key={k}>{k}</Kbd>))}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted">{t.shortcuts.note}</p>
    </Dialog>
  );
}
