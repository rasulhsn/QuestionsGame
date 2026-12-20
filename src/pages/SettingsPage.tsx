import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, Database, Download, Gamepad2, HardDrive, Info, Keyboard, Palette, Play, Sparkles, Trash2, Upload, Volume2, WifiOff, Wifi } from 'lucide-react';
import type { ThemeId } from '../types';
import { usePrefs, type Celebrations, type MotionPref, type Renderer } from '../store/prefs';
import { confirmDialog, notify, useUI } from '../store/ui';
import { sound } from '../audio/sound';
import { THEMES } from '../theme/themes';
import { hasWebGL } from '../wheel/webgl';
import { exportBackup, previewBackup, restoreBackup, clearAllData, type BackupPreview } from '../io/backup';
import { ImportError } from '../io/questionsIO';
import { hasDemo, removeDemo, seedDemo } from '../db/demo';
import { t, formatBytes, formatDate, formatNumber } from '../i18n/az';
import { Button, Dialog, Panel, SectionTitle, Segmented, Slider, Toggle } from '../components/ui';
import pkg from '../../package.json';

const MAX_BACKUP = 300 * 1024 * 1024;

export default function SettingsPage() {
  const prefs = usePrefs();
  const set = prefs.set;
  const webgl = hasWebGL();
  const demo = useLiveQuery(() => hasDemo(), []);
  const [usage, setUsage] = useState<{ used: number; quota: number } | null | 'unknown'>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const offline = typeof localStorage !== 'undefined' && localStorage.getItem('bilik-carxi-offline') === '1';

  const refreshStorage = async () => {
    try {
      if (!navigator.storage?.estimate) return setUsage('unknown');
      const e = await navigator.storage.estimate();
      setUsage({ used: e.usage ?? 0, quota: e.quota ?? 0 });
      if (navigator.storage.persisted) setPersisted(await navigator.storage.persisted());
    } catch {
      setUsage('unknown');
    }
  };
  useEffect(() => {
    void refreshStorage();
  }, []);

  const requestPersist = async () => {
    const ok = navigator.storage?.persist ? await navigator.storage.persist() : false;
    setPersisted(ok);
    notify(ok ? t.settings.persisted : t.settings.persistDenied, ok ? 'success' : 'warning');
  };

  const pickBackup = async (file: File | undefined) => {
    if (!file) return;
    if (!/\.json$/i.test(file.name)) return notify(t.io.badType, 'error');
    if (file.size > MAX_BACKUP) return notify(t.io.fileTooBig(300), 'error');
    try {
      setPreview(previewBackup(await file.text()));
      setMode('merge');
    } catch (e) {
      notify(e instanceof ImportError ? e.message : t.io.readError, 'error');
    }
  };

  const doRestore = async () => {
    if (!preview) return;
    if (mode === 'replace') {
      const ok = await confirmDialog({ title: t.settings.restore, message: t.io.replaceWarn, danger: true, confirmLabel: t.io.modeReplace });
      if (!ok) return;
    }
    setBusy(true);
    try {
      await restoreBackup(preview.data, mode);
      notify(t.settings.restored, 'success');
      setPreview(null);
      void refreshStorage();
    } catch {
      /* safeWrite already reported the error */
    } finally {
      setBusy(false);
    }
  };

  const clearAll = async () => {
    const ok = await confirmDialog({
      title: t.settings.clearAll,
      message: t.settings.clearAllConfirm,
      danger: true,
      confirmLabel: t.settings.clearAll,
      typeToConfirm: t.settings.clearAllConfirmWord,
    });
    if (!ok) return;
    await clearAllData();
    notify(t.settings.cleared, 'success');
    void refreshStorage();
  };

  return (
    <div className="flex flex-col gap-6">
      <SectionTitle title={t.settings.title} subtitle={t.settings.subtitle} />
      <div className="grid gap-5 xl:grid-cols-2">
        <Section title={t.settings.sound} icon={<Volume2 className="size-5 text-cyan" />}>
          <Toggle checked={prefs.muted} onChange={(v) => set({ muted: v })} label={t.settings.mute} />
          <Slider label={t.settings.sfxVolume} value={Math.round(prefs.sfxVolume * 100)} min={0} max={100} step={5} onChange={(v) => set({ sfxVolume: v / 100 })} format={(v) => `${v}%`} />
          <Toggle checked={prefs.musicEnabled} onChange={(v) => set({ musicEnabled: v })} label={t.settings.music} />
          <Slider label={t.settings.musicVolume} value={Math.round(prefs.musicVolume * 100)} min={0} max={100} step={5} onChange={(v) => set({ musicVolume: v / 100 })} format={(v) => `${v}%`} />
          <div>
            <Button size="sm" icon={<Play className="size-4" />} onClick={() => sound.play('correct')}>
              {t.settings.testSound}
            </Button>
          </div>
        </Section>

        <Section title={t.settings.visual} icon={<Palette className="size-5 text-gold" />}>
          <Field label={t.settings.defaultTheme}>
            <Segmented label={t.settings.defaultTheme} value={prefs.defaultTheme} onChange={(v: ThemeId) => set({ defaultTheme: v })} options={(Object.keys(THEMES) as ThemeId[]).map((id) => ({ value: id, label: t.themes[id] }))} />
          </Field>
          <Field label={t.settings.reducedMotion}>
            <Segmented
              label={t.settings.reducedMotion}
              value={prefs.reducedMotion}
              onChange={(v: MotionPref) => set({ reducedMotion: v })}
              options={[
                { value: 'system', label: t.settings.reducedMotionSystem },
                { value: 'on', label: t.settings.reducedMotionOn },
                { value: 'off', label: t.settings.reducedMotionOff },
              ]}
            />
          </Field>
          <Field label={t.settings.celebrations}>
            <Segmented
              label={t.settings.celebrations}
              value={prefs.celebrations}
              onChange={(v: Celebrations) => set({ celebrations: v })}
              options={[
                { value: 'full', label: t.settings.celebrationsFull },
                { value: 'reduced', label: t.settings.celebrationsReduced },
                { value: 'off', label: t.settings.celebrationsOff },
              ]}
            />
          </Field>
          <Toggle checked={prefs.performanceMode} onChange={(v) => set({ performanceMode: v })} label={t.settings.performance} hint={t.settings.performanceHint} />
          <Field label={t.settings.wheelRenderer}>
            <Segmented
              label={t.settings.wheelRenderer}
              value={prefs.renderer}
              onChange={(v: Renderer) => set({ renderer: v })}
              options={[
                { value: 'auto', label: t.settings.rendererAuto },
                { value: '3d', label: t.settings.renderer3d },
                { value: '2d', label: t.settings.renderer2d },
              ]}
            />
            {!webgl && <p className="mt-2 text-sm text-warn">{t.settings.webglMissing}</p>}
          </Field>
        </Section>

        <Section title={t.settings.gameplay} icon={<Gamepad2 className="size-5 text-violet-2" />}>
          <Slider label={t.settings.defaultSpin} value={prefs.defaultSpinSeconds} min={2} max={8} step={0.5} onChange={(v) => set({ defaultSpinSeconds: v })} format={(v) => `${formatNumber(v)} ${t.common.secondsShort}`} />
          <Toggle checked={prefs.showKeypad} onChange={(v) => set({ showKeypad: v })} label={t.settings.numericKeypad} />
          <div>
            <Button size="sm" icon={<Keyboard className="size-4" />} onClick={() => useUI.setState({ shortcutsOpen: true })}>
              {t.common.shortcuts}
            </Button>
          </div>
        </Section>

        <Section title={t.settings.data} icon={<Database className="size-5 text-cyan" />}>
          <p className="text-sm text-muted">{t.settings.storageInfo}</p>
          <div className="flex items-center gap-3 rounded-2xl bg-white/5 p-3">
            <HardDrive className="size-5 text-muted" />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-muted">{t.settings.storageUsage}</p>
              {usage === 'unknown' ? (
                <p className="text-sm">{t.settings.storageUnknown}</p>
              ) : usage ? (
                <>
                  <p className="font-bold">
                    {formatBytes(usage.used)}
                    {usage.quota > 0 && <span className="font-normal text-muted"> / {formatBytes(usage.quota)}</span>}
                  </p>
                  {usage.quota > 0 && (
                    <div className="mt-1 h-2 rounded-full bg-white/8">
                      <div className="h-full rounded-full bg-cyan" style={{ width: `${Math.min(100, Math.max(1, (usage.used / usage.quota) * 100))}%` }} />
                    </div>
                  )}
                </>
              ) : (
                <p className="text-sm text-muted">{t.app.loading}</p>
              )}
            </div>
            {persisted === false && (
              <Button size="sm" variant="ghost" onClick={requestPersist}>
                {t.settings.persist}
              </Button>
            )}
          </div>
          {persisted && <p className="text-sm text-success">{t.settings.persisted}</p>}
          <p className="text-sm">
            <span className="text-muted">{t.settings.lastBackup}: </span>
            <span className="font-bold">{prefs.lastBackupAt ? formatDate(prefs.lastBackupAt) : t.settings.neverBackedUp}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              icon={<Download className="size-5" />}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await exportBackup();
                  notify(t.settings.backupDone, 'success');
                } finally {
                  setBusy(false);
                }
              }}
            >
              {t.settings.backup}
            </Button>
            <Button icon={<Upload className="size-5" />} onClick={() => fileRef.current?.click()}>
              {t.settings.restore}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                void pickBackup(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
          <p className="text-xs text-faint">{t.settings.backupHint}</p>
          <div className="mt-2 border-t border-white/8 pt-4">
            <p className="mb-1 font-bold">{t.settings.demo}</p>
            <p className="mb-3 text-sm text-muted">{t.settings.demoHint}</p>
            {demo ? (
              <Button
                variant="ghost"
                icon={<Trash2 className="size-5" />}
                onClick={async () => {
                  const ok = await confirmDialog({ title: t.settings.removeDemo, message: t.settings.removeDemoConfirm, danger: true, confirmLabel: t.common.delete });
                  if (!ok) return;
                  await removeDemo();
                  notify(t.settings.demoRemoved, 'success');
                }}
              >
                {t.settings.removeDemo}
              </Button>
            ) : (
              <Button icon={<Sparkles className="size-5 text-gold" />} onClick={() => seedDemo().then(() => notify(t.settings.demoAdded, 'success'))}>
                {t.settings.addDemo}
              </Button>
            )}
          </div>
        </Section>

        <Section title={t.settings.about} icon={<Info className="size-5 text-muted" />}>
          <p className="text-sm text-muted">{t.settings.aboutText}</p>
          <p className="text-sm">
            <span className="text-muted">{t.settings.version}: </span>
            <span className="font-bold">{pkg.version}</span>
          </p>
          <p className="flex items-center gap-2 text-sm">
            {offline ? <Wifi className="size-4 text-success" /> : <WifiOff className="size-4 text-warn" />}
            <span>{offline ? t.settings.offlineYes : t.settings.offlineNo}</span>
          </p>
        </Section>

        <Section title={t.settings.dangerZone} icon={<AlertTriangle className="size-5 text-danger" />} danger>
          <p className="text-sm text-muted">{t.settings.clearAllConfirm}</p>
          <div>
            <Button variant="danger" icon={<Trash2 className="size-5" />} onClick={clearAll}>
              {t.settings.clearAll}
            </Button>
          </div>
        </Section>
      </div>

      <Dialog
        open={!!preview}
        onClose={() => setPreview(null)}
        title={t.settings.restore}
        icon={<Upload className="size-6" />}
        size="md"
        footer={
          <Button variant={mode === 'replace' ? 'danger' : 'primary'} onClick={doRestore} disabled={busy}>
            {t.io.doImport}
          </Button>
        }
      >
        {preview && (
          <div className="flex flex-col gap-4">
            <p className="font-bold">{t.io.preview}</p>
            <ul className="grid grid-cols-2 gap-2 text-sm">
              <Count label={t.common.questions} n={preview.data.questions.length} />
              <Count label={t.bank.collections} n={preview.data.collections.length} />
              <Count label={t.participants.groups} n={preview.data.groups.length} />
              <Count label={t.sessions.title} n={preview.data.sessions.length} />
            </ul>
            {preview.errors.length > 0 && (
              <div className="max-h-32 overflow-y-auto rounded-2xl bg-warn/10 p-3 text-sm text-warn scroll-thin">
                <p className="font-bold">{t.io.invalid(preview.errors.length)}</p>
                {preview.errors.slice(0, 20).map((e) => (
                  <p key={e}>{e}</p>
                ))}
              </div>
            )}
            <Segmented
              label={t.settings.restore}
              value={mode}
              onChange={setMode}
              options={[
                { value: 'merge', label: t.io.modeMerge },
                { value: 'replace', label: t.io.modeReplace },
              ]}
            />
            {mode === 'replace' && <p className="text-sm text-[#FF9DB1]">{t.io.replaceWarn}</p>}
          </div>
        )}
      </Dialog>
    </div>
  );
}

function Section({ title, icon, children, danger }: { title: string; icon: ReactNode; children: ReactNode; danger?: boolean }) {
  return (
    <Panel className={danger ? 'flex flex-col gap-4 p-5 ring-1 ring-danger/40' : 'flex flex-col gap-4 p-5'}>
      <h2 className="flex items-center gap-2 font-display text-xl font-extrabold">
        {icon}
        {title}
      </h2>
      {children}
    </Panel>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-bold text-[#D9DEF5]">{label}</span>
      {children}
    </div>
  );
}

function Count({ label, n }: { label: string; n: number }) {
  return (
    <li className="rounded-2xl bg-white/5 p-3">
      <p className="text-muted">{label}</p>
      <p className="font-display text-2xl font-extrabold tabular-nums">{formatNumber(n)}</p>
    </li>
  );
}
