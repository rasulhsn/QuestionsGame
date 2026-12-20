// Presentation window for the projector. Receives ONLY the sanitized public state
// over BroadcastChannel; it never reads answer keys or future questions from storage.
import { useEffect, useRef, useState } from 'react';
import { Maximize, MonitorUp, Volume2, WifiOff } from 'lucide-react';
import type { PublicState } from '../sync/publicState';
import { openChannel, type SyncMessage } from '../sync/channel';
import { sound } from '../audio/sound';
import { applyThemeToDocument } from '../theme/themes';
import { useGlobalShortcuts, fullscreenToggle, useFullscreenState } from '../lib/shortcuts';
import { t } from '../i18n/az';
import { Ambient } from '../effects/Ambient';
import { LogoMark } from '../components/Logo';
import { Spinner } from '../components/ui';
import { StageCenter, TurnBadge, visiblePhase } from '../game/Stage';
import { Leaderboard } from '../game/Leaderboard';
import { TimerRing } from '../game/TimerRing';

const TEACHER_TIMEOUT = 6000;

export default function PresentPage({ id }: { id: string }) {
  const [ps, setPs] = useState<PublicState | null>(null);
  const [connected, setConnected] = useState(false);
  const [soundReady, setSoundReady] = useState(false);
  const lastSeen = useRef(0);
  const fullscreen = useFullscreenState();
  useGlobalShortcuts();

  useEffect(() => {
    sound.setMode('presenter');
    const onMessage = (m: SyncMessage) => {
      if (m.type === 'state') {
        if (m.state.sessionId !== id) return;
        lastSeen.current = Date.now();
        setConnected(true);
        setPs(m.state);
      } else if (m.type === 'ping' && m.from === 'teacher') {
        lastSeen.current = Date.now();
        setConnected(true);
      } else if (m.type === 'bye' && m.from === 'teacher') {
        setConnected(false);
      } else if (m.type === 'sound') {
        sound.play(m.name, { forwarded: true });
      }
    };
    const ch = openChannel(id, onMessage);
    ch?.post({ type: 'hello', from: 'presenter' });
    const beat = window.setInterval(() => {
      ch?.post({ type: 'ping', from: 'presenter' });
      if (Date.now() - lastSeen.current > TEACHER_TIMEOUT) {
        setConnected(false);
        ch?.post({ type: 'hello', from: 'presenter' }); // ask for a resync
      }
    }, 2000);
    const bye = () => ch?.post({ type: 'bye', from: 'presenter' });
    window.addEventListener('pagehide', bye);
    return () => {
      bye();
      window.removeEventListener('pagehide', bye);
      clearInterval(beat);
      ch?.close();
      sound.setMode('normal');
    };
  }, [id]);

  useEffect(() => {
    if (ps) applyThemeToDocument(ps.theme);
  }, [ps?.theme]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    document.title = `${t.present.title} — ${t.app.name}`;
  }, []);

  const enableSound = () => {
    sound.unlock();
    setSoundReady(true);
  };

  if (!ps) {
    return (
      <div className="app-bg grid min-h-dvh place-items-center p-8 text-center" onPointerDown={enableSound}>
        <div className="flex max-w-xl flex-col items-center gap-4">
          <LogoMark size={88} spin />
          <h1 className="font-display text-3xl font-extrabold">{t.present.waiting}</h1>
          <p className="text-muted">{t.present.waitingHint}</p>
          <Spinner label={t.present.waiting} />
        </div>
      </div>
    );
  }

  const vPhase = visiblePhase(ps);
  const showTimer = ps.timer.enabled && (vPhase === 'AWAITING_ANSWER' || vPhase === 'EVALUATING' || vPhase === 'ANSWER_FEEDBACK');

  return (
    <div className="app-bg relative grid h-dvh grid-rows-[auto_1fr] overflow-hidden" onPointerDown={enableSound}>
      <Ambient theme={ps.theme} density={0.8} />
      <header className="relative z-10 flex items-center gap-4 px-6 py-3">
        <LogoMark size={40} />
        <h1 className="min-w-0 truncate font-display text-2xl font-extrabold">{ps.name}</h1>
        {ps.mode !== 'challenge' && (
          <span className="rounded-full bg-white/10 px-4 py-1.5 font-bold">
            {t.terms.round} {t.game.roundOf(Math.min(ps.round, ps.totalRounds), ps.totalRounds)}
          </span>
        )}
        {ps.remaining !== null && (
          <span className="rounded-full bg-white/10 px-4 py-1.5 font-bold">
            {t.terms.remainingQuestions}: <span className="text-cyan">{ps.remaining}</span>
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {!connected && (
            <span className="flex items-center gap-2 rounded-full bg-danger/20 px-4 py-1.5 text-sm font-bold text-[#FF9DB1]" role="status">
              <WifiOff className="size-4" /> {t.present.disconnected}
            </span>
          )}
          {!soundReady && (
            <button type="button" onClick={enableSound} className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-sm font-bold hover:bg-white/16">
              <Volume2 className="size-4" /> {t.present.enableSound}
            </button>
          )}
          {!fullscreen && (
            <button type="button" onClick={() => void fullscreenToggle()} className="grid size-10 place-items-center rounded-full bg-white/10 hover:bg-white/16" aria-label={t.terms.fullscreen}>
              <Maximize className="size-5" />
            </button>
          )}
        </div>
      </header>

      <main className="relative z-0 grid min-h-0 grid-cols-[minmax(0,1fr)_340px] gap-5 px-6 pb-6">
        <section className="relative flex min-h-0 flex-col gap-3">
          {vPhase === 'READY' || vPhase === 'SPINNING' ? (
            <div className="flex justify-center">
              <div className="glass rounded-full px-6 py-2">
                <TurnBadge ps={ps} size="lg" />
              </div>
            </div>
          ) : null}
          <div className="min-h-0 flex-1">
            <StageCenter ps={ps} ticks locked />
          </div>
        </section>
        <aside className="glass flex min-h-0 flex-col gap-4 rounded-3xl p-5">
          {showTimer && (
            <div className="flex justify-center">
              <TimerRing timer={ps.timer} size={170} showPaused={vPhase === 'AWAITING_ANSWER'} />
            </div>
          )}
          <div className="min-h-0 flex-1">
            <Leaderboard ps={ps} compact={ps.participants.length > 12} />
          </div>
          {vPhase === 'FINISHED' && (
            <p className="flex items-center gap-2 font-display text-xl font-extrabold text-gold">
              <MonitorUp className="size-5" /> {t.terms.gameOver}
            </p>
          )}
        </aside>
      </main>
    </div>
  );
}
