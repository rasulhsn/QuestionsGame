import type { PublicState } from './publicState';
import type { SoundName } from '../audio/sound';

export type SyncMessage =
  | { type: 'hello'; from: 'presenter' }
  | { type: 'ping'; from: 'presenter' | 'teacher' }
  | { type: 'bye'; from: 'presenter' | 'teacher' }
  | { type: 'state'; state: PublicState }
  | { type: 'sound'; name: SoundName };

export function channelName(sessionId: string): string {
  return `bilik-carxi:${sessionId}`;
}

export function openChannel(sessionId: string, onMessage: (m: SyncMessage) => void): { post: (m: SyncMessage) => void; close: () => void } | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  const ch = new BroadcastChannel(channelName(sessionId));
  ch.onmessage = (e: MessageEvent<SyncMessage>) => {
    const m = e.data;
    if (m && typeof m === 'object' && 'type' in m) onMessage(m);
  };
  return {
    post: (m) => {
      try {
        ch.postMessage(m);
      } catch {
        /* channel closed */
      }
    },
    close: () => ch.close(),
  };
}
