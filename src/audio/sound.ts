// Original, fully synthesized sound design using the Web Audio API.
// No audio files are needed, so everything works offline.
import { usePrefs } from '../store/prefs';

export type SoundName =
  | 'click'
  | 'tick'
  | 'spinStart'
  | 'stop'
  | 'reveal'
  | 'countdown'
  | 'timeUp'
  | 'correct'
  | 'incorrect'
  | 'partial'
  | 'bonus'
  | 'golden'
  | 'leaderboard'
  | 'complete'
  | 'victory'
  | 'round';

type Sink = (name: SoundName) => void;

const NOTE = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private music!: GainNode;
  private reverb!: ConvolverNode;
  private reverbSend!: GainNode;
  private noiseBuf: AudioBuffer | null = null;
  private lastTick = 0;
  private remote: Sink | null = null;
  /** normal: single window · controller: teacher window with a presentation screen · presenter: projector window */
  mode: 'normal' | 'controller' | 'presenter' = 'normal';
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicNextTime = 0;
  private unavailable = false;

  constructor() {
    usePrefs.subscribe((s, prev) => {
      if (s.muted !== prev.muted || s.sfxVolume !== prev.sfxVolume || s.musicVolume !== prev.musicVolume) this.applyVolumes();
      if (s.musicEnabled !== prev.musicEnabled || s.muted !== prev.muted) this.syncMusic();
    });
  }

  get available(): boolean {
    return !this.unavailable;
  }

  /** Must be called from a user gesture at least once (autoplay policy). */
  unlock(): void {
    const c = this.ensure();
    if (c && c.state === 'suspended') void c.resume().catch(() => undefined);
    this.syncMusic();
  }

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (this.unavailable) return null;
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) throw new Error('no audio');
      const ctx = new Ctor({ latencyHint: 'interactive' });
      this.ctx = ctx;
      this.master = ctx.createGain();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 3;
      this.master.connect(comp).connect(ctx.destination);
      this.sfx = ctx.createGain();
      this.music = ctx.createGain();
      this.sfx.connect(this.master);
      this.music.connect(this.master);
      this.reverb = ctx.createConvolver();
      this.reverb.buffer = this.impulse(1.8, 2.6);
      this.reverbSend = ctx.createGain();
      this.reverbSend.gain.value = 0.22;
      this.reverbSend.connect(this.reverb).connect(this.master);
      this.applyVolumes();
      return ctx;
    } catch {
      this.unavailable = true;
      return null;
    }
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    const p = usePrefs.getState();
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(p.muted ? 0 : 1, now, 0.02);
    this.sfx.gain.setTargetAtTime(p.sfxVolume, now, 0.02);
    this.music.gain.setTargetAtTime(p.musicVolume * 0.5, now, 0.05);
  }

  private impulse(seconds: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  private noise(): AudioBuffer {
    if (this.noiseBuf) return this.noiseBuf;
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    return buf;
  }

  /** Where game sounds are sent while this window is the controller. */
  setRemoteSink(sink: Sink | null): void {
    this.remote = sink;
  }

  setMode(mode: 'normal' | 'controller' | 'presenter'): void {
    this.mode = mode;
    this.syncMusic();
  }

  play(name: SoundName, opts: { forwarded?: boolean; intensity?: number } = {}): void {
    if (this.mode === 'controller' && name !== 'click') {
      if (name !== 'tick') this.remote?.(name);
      return;
    }
    if (this.mode === 'presenter' && name !== 'tick' && !opts.forwarded) return;
    if (usePrefs.getState().muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    const t = ctx.currentTime + 0.005;
    try {
      this.render(name, t, opts.intensity ?? 1);
    } catch {
      /* ignore audio glitches */
    }
  }

  private tone(freq: number, start: number, dur: number, opts: { type?: OscillatorType; gain?: number; attack?: number; endFreq?: number; reverb?: boolean; detune?: number } = {}) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = opts.type ?? 'sine';
    o.frequency.setValueAtTime(freq, start);
    if (opts.endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), start + dur);
    if (opts.detune) o.detune.value = opts.detune;
    const peak = opts.gain ?? 0.2;
    const a = opts.attack ?? 0.008;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(peak, start + a);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g).connect(this.sfx);
    if (opts.reverb) g.connect(this.reverbSend);
    o.start(start);
    o.stop(start + dur + 0.05);
  }

  private noiseBurst(start: number, dur: number, opts: { freq?: number; q?: number; gain?: number; type?: BiquadFilterType; sweepTo?: number } = {}) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise();
    const f = ctx.createBiquadFilter();
    f.type = opts.type ?? 'bandpass';
    f.frequency.setValueAtTime(opts.freq ?? 2000, start);
    if (opts.sweepTo) f.frequency.exponentialRampToValueAtTime(opts.sweepTo, start + dur);
    f.Q.value = opts.q ?? 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.2, start + Math.min(0.01, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(start, Math.random() * 0.5);
    src.stop(start + dur + 0.05);
  }

  private chord(notes: number[], start: number, dur: number, gain: number, type: OscillatorType = 'triangle', spread = 0) {
    notes.forEach((n, i) => this.tone(NOTE(n), start + i * spread, dur, { type, gain, attack: 0.02, reverb: true }));
  }

  private render(name: SoundName, t: number, intensity: number): void {
    switch (name) {
      case 'click':
        this.tone(1100, t, 0.05, { type: 'sine', gain: 0.07, endFreq: 700 });
        break;
      case 'tick': {
        const now = this.ctx!.currentTime;
        if (now - this.lastTick < 0.028) return;
        this.lastTick = now;
        const g = 0.09 + 0.1 * Math.min(1, intensity);
        this.noiseBurst(t, 0.03, { freq: 3200, q: 4, gain: g });
        this.tone(1700, t, 0.025, { type: 'triangle', gain: g * 0.6, endFreq: 900 });
        break;
      }
      case 'spinStart':
        this.noiseBurst(t, 0.9, { freq: 300, sweepTo: 2200, q: 0.8, gain: 0.12 });
        this.tone(110, t, 0.8, { type: 'sawtooth', gain: 0.03, endFreq: 330 });
        break;
      case 'stop':
        this.tone(160, t, 0.22, { type: 'sine', gain: 0.25, endFreq: 60 });
        this.noiseBurst(t, 0.06, { freq: 1200, q: 2, gain: 0.12 });
        this.chord([84, 88, 91], t + 0.05, 0.6, 0.05, 'sine', 0.04);
        break;
      case 'reveal':
        [72, 76, 79, 84, 88].forEach((n, i) => this.tone(NOTE(n), t + i * 0.06, 0.5, { type: 'triangle', gain: 0.08, reverb: true }));
        this.noiseBurst(t, 0.7, { freq: 6000, sweepTo: 9000, q: 0.5, gain: 0.03, type: 'highpass' });
        break;
      case 'countdown':
        this.tone(880, t, 0.09, { type: 'square', gain: 0.05 });
        break;
      case 'timeUp':
        this.tone(523, t, 0.25, { type: 'triangle', gain: 0.14 });
        this.tone(392, t + 0.22, 0.45, { type: 'triangle', gain: 0.14, reverb: true });
        break;
      case 'correct':
        [72, 76, 79, 84].forEach((n, i) => this.tone(NOTE(n), t + i * 0.075, 0.45, { type: 'triangle', gain: 0.12, reverb: true }));
        this.chord([84, 88, 91], t + 0.3, 0.9, 0.05, 'sine');
        [96, 100, 103].forEach((n, i) => this.tone(NOTE(n), t + 0.32 + i * 0.05, 0.25, { type: 'sine', gain: 0.03 }));
        break;
      case 'partial':
        [72, 76, 79].forEach((n, i) => this.tone(NOTE(n), t + i * 0.08, 0.4, { type: 'triangle', gain: 0.1, reverb: true }));
        break;
      case 'incorrect':
        this.tone(NOTE(64), t, 0.3, { type: 'sine', gain: 0.12, reverb: true });
        this.tone(NOTE(60), t + 0.2, 0.5, { type: 'sine', gain: 0.1, reverb: true });
        break;
      case 'bonus':
        for (let i = 0; i < 8; i++) this.tone(NOTE(79 + i * 2), t + i * 0.04, 0.25, { type: 'sine', gain: 0.05, reverb: true });
        break;
      case 'golden':
        this.chord([67, 71, 74, 79], t, 1.2, 0.06, 'triangle', 0.05);
        for (let i = 0; i < 10; i++) this.tone(NOTE(84 + ((i * 5) % 12)), t + 0.1 + i * 0.05, 0.2, { type: 'sine', gain: 0.03 });
        break;
      case 'leaderboard':
        this.noiseBurst(t, 0.35, { freq: 800, sweepTo: 3000, q: 1, gain: 0.04 });
        this.tone(NOTE(79), t + 0.12, 0.2, { type: 'sine', gain: 0.04 });
        break;
      case 'round':
        this.chord([67, 71, 74], t, 0.5, 0.07, 'triangle', 0.08);
        break;
      case 'complete':
        this.chord([67, 72, 76], t, 0.35, 0.1, 'sawtooth', 0.0);
        this.chord([69, 72, 77], t + 0.32, 0.35, 0.1, 'sawtooth');
        this.chord([71, 74, 79], t + 0.64, 0.35, 0.1, 'sawtooth');
        this.chord([72, 76, 79, 84], t + 0.96, 1.6, 0.1, 'triangle');
        break;
      case 'victory': {
        const melody: [number, number][] = [
          [72, 0], [72, 0.18], [72, 0.36], [72, 0.54], [68, 0.9], [70, 1.26], [72, 1.62], [70, 1.86], [72, 2.04],
        ];
        melody.forEach(([n, d]) => this.tone(NOTE(n), t + d, 0.32, { type: 'square', gain: 0.045, reverb: true }));
        this.chord([60, 64, 67, 72], t + 2.1, 2.2, 0.06, 'triangle');
        this.tone(NOTE(36), t + 2.1, 2.0, { type: 'sine', gain: 0.18 });
        break;
      }
    }
  }

  // ── procedural background music ──
  private syncMusic(): void {
    const p = usePrefs.getState();
    if (p.musicEnabled && !p.muted && this.mode !== 'controller' && this.ctx && this.ctx.state === 'running') this.startMusic();
    else this.stopMusic();
  }

  private startMusic(): void {
    if (this.musicTimer !== null || !this.ctx) return;
    this.musicNextTime = this.ctx.currentTime + 0.1;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 200);
  }

  private stopMusic(): void {
    if (this.musicTimer !== null) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  private scheduleMusic(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const beat = 60 / 92 / 2; // eighth notes at 92 BPM
    const prog = [
      [57, 60, 64],
      [53, 57, 60],
      [48, 52, 55],
      [55, 59, 62],
    ];
    while (this.musicNextTime < ctx.currentTime + 0.6) {
      const step = this.musicStep;
      const bar = Math.floor(step / 16) % prog.length;
      const chord = prog[bar];
      const t = this.musicNextTime;
      if (step % 16 === 0) {
        chord.forEach((n) => this.musicVoice(NOTE(n), t, beat * 16, 'triangle', 0.035));
        this.musicVoice(NOTE(chord[0] - 12), t, beat * 16, 'sine', 0.06);
      }
      const arp = [0, 1, 2, 1, 2, 1, 0, 2];
      if (step % 2 === 0) this.musicVoice(NOTE(chord[arp[(step / 2) % 8]] + 12), t, beat * 1.6, 'sine', 0.025);
      this.musicNextTime += beat;
      this.musicStep++;
    }
  }

  private musicVoice(freq: number, start: number, dur: number, type: OscillatorType, gain: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1800;
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(gain, start + Math.min(0.4, dur / 4));
    g.gain.linearRampToValueAtTime(0.0001, start + dur);
    o.connect(f).connect(g).connect(this.music);
    g.connect(this.reverbSend);
    o.start(start);
    o.stop(start + dur + 0.1);
  }
}

export const sound = new SoundEngine();

/** Unlocks audio on the first user interaction (browser autoplay rules). */
export function installAudioUnlock(): void {
  const handler = () => {
    sound.unlock();
    window.removeEventListener('pointerdown', handler);
    window.removeEventListener('keydown', handler);
  };
  window.addEventListener('pointerdown', handler);
  window.addEventListener('keydown', handler);
}
