import { create } from 'zustand';
import type { Session } from '../types';
import { db } from '../db/db';
import { sessionsRepo } from '../db/repo';
import { repairSession } from '../db/validate';
import { GameError } from '../engine/machine';
import * as G from '../engine/game';
import { buildPublicState, type PublicState } from '../sync/publicState';
import { openChannel, type SyncMessage } from '../sync/channel';
import { sound, type SoundName } from '../audio/sound';
import { notify } from './ui';
import { t } from '../i18n/az';

interface GameStore {
  session: Session | null;
  publicState: PublicState | null;
  status: 'idle' | 'loading' | 'ready' | 'notFound' | 'corrupted';
  presenterConnected: boolean;
  load: (id: string) => Promise<void>;
  unload: () => void;
  /** Applies an engine operation. Invalid operations (double clicks, wrong phase) are ignored. */
  run: (op: (s: Session) => Session, sfx?: SoundName) => boolean;
  undo: () => void;
  setHideScores: (hide: boolean) => void;
}

let channel: ReturnType<typeof openChannel> = null;
let lastPresenterSeen = 0;
let heartbeat: number | null = null;

function broadcast(state: PublicState | null) {
  if (state && channel) channel.post({ type: 'state', state });
}

function setPresenter(connected: boolean) {
  if (useGame.getState().presenterConnected === connected) return;
  useGame.setState({ presenterConnected: connected });
  if (connected) {
    sound.setRemoteSink((name) => channel?.post({ type: 'sound', name }));
    sound.setMode('controller');
  } else {
    sound.setRemoteSink(null);
    sound.setMode('normal');
  }
}

function onMessage(m: SyncMessage) {
  if (m.type === 'hello' || (m.type === 'ping' && m.from === 'presenter')) {
    lastPresenterSeen = Date.now();
    setPresenter(true);
    if (m.type === 'hello') broadcast(useGame.getState().publicState);
  } else if (m.type === 'bye' && m.from === 'presenter') {
    setPresenter(false);
  }
}

export const useGame = create<GameStore>((set, get) => ({
  session: null,
  publicState: null,
  status: 'idle',
  presenterConnected: false,

  load: async (id) => {
    if (get().session?.id === id && get().status === 'ready') return;
    set({ status: 'loading', session: null, publicState: null });
    let raw: unknown;
    try {
      raw = await db.sessions.get(id);
    } catch {
      notify(t.errors.dbUnavailable, 'error');
      set({ status: 'notFound' });
      return;
    }
    if (!raw) {
      set({ status: 'notFound' });
      return;
    }
    const s = repairSession(raw);
    if (!s) {
      set({ status: 'corrupted' });
      return;
    }
    const publicState = buildPublicState(s);
    set({ session: s, publicState, status: 'ready' });
    channel?.close();
    channel = openChannel(s.id, onMessage);
    if (heartbeat) clearInterval(heartbeat);
    heartbeat = window.setInterval(() => {
      channel?.post({ type: 'ping', from: 'teacher' });
      if (get().presenterConnected && Date.now() - lastPresenterSeen > 6000) setPresenter(false);
    }, 2000);
    broadcast(publicState);
  },

  unload: () => {
    channel?.post({ type: 'bye', from: 'teacher' });
    channel?.close();
    channel = null;
    if (heartbeat) clearInterval(heartbeat);
    heartbeat = null;
    setPresenter(false);
    set({ session: null, publicState: null, status: 'idle' });
  },

  run: (op, sfx) => {
    const cur = get().session;
    if (!cur) return false;
    let next: Session;
    try {
      next = op(cur);
    } catch (e) {
      if (e instanceof GameError) return false;
      console.error(e);
      notify(t.errors.generic, 'error');
      return false;
    }
    if (next === cur) return false;
    const publicState = buildPublicState(next);
    set({ session: next, publicState });
    void sessionsRepo.save(next).catch(() => undefined);
    broadcast(publicState);
    if (sfx && next.rules.soundEffects) sound.play(sfx);
    return true;
  },

  undo: () => {
    const cur = get().session;
    if (!cur) return;
    if (!G.canUndo(cur)) {
      notify(t.game.nothingToUndo, 'info');
      return;
    }
    let label = '';
    const ok = get().run((s) => {
      const r = G.undo(s);
      label = r.label;
      return r.session;
    });
    if (ok) notify(t.game.undone(label), 'info');
  },

  setHideScores: (hide) => {
    get().run((s) => ({ ...s, hideScores: hide, updatedAt: Date.now() }));
  },
}));

export function presenterUrl(sessionId: string): string {
  const base = window.location.href.split('#')[0];
  return `${base}#/present/${sessionId}`;
}
