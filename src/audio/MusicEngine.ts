// MusicEngine: servicio único de música y efectos procedurales (Tone.js + Web Audio).
// - Pistas originales compuestas por semilla (ver tracks.ts).
// - Intensidad adaptativa (capas), modo tensión (últimos 5 s), transiciones suaves.
// - Buses independientes: general, música y efectos.
// - Respeta autoplay: nada suena hasta unlock() desde un gesto del usuario.
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { EarClip, EarSpec, TrackId } from '../game/types';
import { buildTrack, guard, makeDrums, makeInstrument, wire, type BuiltTrack } from './tracks';

type ToneNS = typeof import('tone');

// WAV mínimo en silencio (cabecera sin muestras).
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=';

export type SfxName =
  | 'correct'
  | 'wrong'
  | 'tick'
  | 'tickUrgent'
  | 'reveal'
  | 'leader'
  | 'powerup'
  | 'join'
  | 'event'
  | 'whoosh'
  | 'countdown'
  | 'go'
  | 'buzzer'
  | 'victory'
  | 'streak'
  | 'tap'
  | 'golden';

export interface EngineState {
  unlocked: boolean;
  track: TrackId | null;
  intensity: number;
  tension: boolean;
  master: number;
  music: number;
  sfx: number;
  muted: boolean;
}

const EAR_INSTRUMENT_KIND: Record<string, string> = {
  Campanas: 'bell',
  Marimba: 'marimba',
  Flauta: 'flute',
  Guitarra: 'guitar',
  Órgano: 'organ',
  Sintetizador: 'saw',
  Bajo: 'bass',
  'Caja de música': 'musicbox',
};

const toDb = (v: number) => (v <= 0.001 ? -Infinity : 20 * Math.log10(v));

export class MusicEngine {
  private Tone: ToneNS | null = null;
  private loading: Promise<ToneNS> | null = null;
  private masterVol: any;
  private musicBus: any;
  private sfxBus: any;
  private current: BuiltTrack | null = null;
  private switching: Promise<void> = Promise.resolve();
  private listeners = new Set<(s: EngineState) => void>();
  private seed = 2026;
  private sfxKit: Record<string, any> | null = null;
  state: EngineState = { unlocked: false, track: null, intensity: 1, tension: false, master: 0.8, music: 0.7, sfx: 0.9, muted: false };

  subscribe(fn: (s: EngineState) => void): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => {
      this.listeners.delete(fn);
    };
  }
  private emit(patch: Partial<EngineState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l(this.state));
  }

  /** Descarga Tone.js por adelantado: así unlock() arranca el audio dentro del mismo toque (iOS). */
  preload() {
    this.load().catch(() => undefined);
  }

  private async load(): Promise<ToneNS> {
    if (this.Tone) return this.Tone;
    if (!this.loading) this.loading = import('tone').then((m) => (this.Tone = m as unknown as ToneNS));
    return this.loading;
  }

  /**
   * Debe llamarse dentro de un gesto del usuario (clic/toque).
   * `phone`: parlante pequeño. Búfer de audio más grande (sin cortes cuando el celular se atrasa),
   * menos graves y agudos ásperos (saturan y suenan gangosos) y menos volumen.
   */
  async unlock(opts: { phone?: boolean } = {}): Promise<void> {
    // Algunos Android (p. ej. Xiaomi) solo liberan el audio si suena un elemento <audio> en el mismo toque.
    if (!this.htmlUnlocked) {
      this.htmlUnlocked = true;
      try {
        const a = new Audio(SILENT_WAV);
        a.play().catch(() => undefined);
      } catch {
        /* sin <audio> */
      }
    }
    const Tone = await this.load();
    await Tone.start();
    if (!this.masterVol) {
      Tone.getContext().lookAhead = opts.phone ? 0.2 : 0.08;
      this.keepAlive(Tone);
      if (opts.phone) this.state.master = Math.min(this.state.master, 0.55);
      this.masterVol = new Tone.Volume(toDb(this.state.master)).toDestination();
      const limiter = new Tone.Limiter(opts.phone ? -4 : -1);
      if (opts.phone) {
        const eq = new Tone.EQ3({ low: -12, mid: 0, high: -6, lowFrequency: 220, highFrequency: 3200 });
        eq.connect(this.masterVol);
        limiter.connect(eq);
      } else limiter.connect(this.masterVol);
      this.musicBus = new Tone.Volume(toDb(this.state.music)).connect(limiter);
      this.sfxBus = new Tone.Volume(toDb(this.state.sfx)).connect(limiter);
      this.applyVolumes();
    }
    this.emit({ unlocked: true });
    if (this.state.track && !this.current) this.play(this.state.track, this.state.intensity);
  }

  get unlocked() {
    return this.state.unlocked;
  }

  /** true si el audio está sonando de verdad (el navegador no lo tiene suspendido). */
  get running() {
    return !!this.Tone && this.Tone.getContext().state === 'running';
  }

  private htmlUnlocked = false;

  /** El celular suspende el audio al apagar la pantalla o cambiar de app: se reanuda al volver o al tocar. */
  private keepAlive(Tone: ToneNS) {
    const resume = () => {
      if (Tone.getContext().state !== 'running') Tone.getContext().resume().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && resume());
    document.addEventListener('pointerdown', resume, { passive: true });
  }

  setSeed(seed: number) {
    this.seed = seed;
  }

  setVolumes(v: Partial<Pick<EngineState, 'master' | 'music' | 'sfx' | 'muted'>>) {
    this.emit(v);
    this.applyVolumes();
  }
  private applyVolumes() {
    if (!this.masterVol) return;
    const { master, music, sfx, muted } = this.state;
    this.masterVol.volume.rampTo(muted ? -Infinity : toDb(master), 0.15);
    this.musicBus.volume.rampTo(toDb(music), 0.15);
    this.sfxBus.volume.rampTo(toDb(sfx), 0.15);
  }

  /** Cambia de pista con un fundido suave. Si ya suena, solo ajusta intensidad. */
  play(track: TrackId, intensity = this.state.intensity) {
    this.emit({ track, intensity });
    if (!this.state.unlocked || !this.Tone) return;
    if (this.current?.id === track) {
      this.applyIntensity();
      return;
    }
    this.switching = this.switching.then(() => this.doSwitch(track)).catch((e) => console.warn('[music]', e));
  }

  private async doSwitch(track: TrackId) {
    const Tone = this.Tone!;
    const transport = Tone.getTransport();
    const old = this.current;
    if (old) {
      old.output.gain.rampTo(0, 0.7);
      await wait(750);
      old.parts.forEach((p) => p.stop());
      transport.stop();
      old.disposables.forEach((d) => safeDispose(d));
    }
    if (this.state.track !== track) return; // otro cambio llegó mientras tanto
    transport.bpm.value = buildBpm(track);
    transport.position = 0;
    const built = buildTrack(Tone, track, this.musicBus, this.seed + track.length * 97);
    transport.bpm.value = built.bpm * (this.state.tension ? 1.06 : 1);
    this.current = built;
    this.applyIntensity(true);
    built.output.gain.rampTo(1, 1.2);
    transport.start('+0.05');
  }

  stop(fade = 0.8) {
    this.emit({ track: null });
    const cur = this.current;
    if (!cur || !this.Tone) return;
    this.current = null;
    cur.output.gain.rampTo(0, fade);
    setTimeout(() => {
      cur.parts.forEach((p) => p.stop());
      if (!this.current) this.Tone!.getTransport().stop();
      cur.disposables.forEach((d) => safeDispose(d));
    }, fade * 1000 + 100);
  }

  setIntensity(level: number) {
    this.emit({ intensity: Math.max(0, Math.min(3, level)) });
    this.applyIntensity();
  }

  /** Tensión de los últimos segundos: más tempo y capa de percusión rápida. */
  setTension(on: boolean) {
    if (this.state.tension === on) return;
    this.emit({ tension: on });
    if (this.Tone && this.current) {
      this.Tone.getTransport().bpm.rampTo(this.current.bpm * (on ? 1.06 : 1), 0.8);
    }
    this.applyIntensity();
  }

  private applyIntensity(immediate = false) {
    if (!this.current) return;
    const { intensity, tension } = this.state;
    for (const l of this.current.layers) {
      const on = l.tensionOnly ? tension : intensity >= l.minIntensity || (tension && l.minIntensity <= intensity + 1);
      l.gain.gain.rampTo(on ? 1 : 0, immediate ? 0.01 : 1.2);
    }
  }

  // -------------------------------------------------------------------------
  // Efectos de sonido
  // -------------------------------------------------------------------------
  private kit() {
    if (this.sfxKit || !this.Tone) return this.sfxKit;
    const Tone = this.Tone;
    const bell = wire(makeInstrument(Tone, 'bell'), this.sfxBus);
    bell.volume.value = -8;
    const brass = wire(makeInstrument(Tone, 'brass'), this.sfxBus);
    brass.volume.value = -8;
    const square = wire(makeInstrument(Tone, 'square'), this.sfxBus);
    square.volume.value = -14;
    const pluck = wire(makeInstrument(Tone, 'pluck'), this.sfxBus);
    pluck.volume.value = -6;
    const drums = makeDrums(Tone);
    drums.kick.connect(this.sfxBus);
    drums.snare.out.connect(this.sfxBus);
    drums.block.connect(this.sfxBus);
    drums.tom.connect(this.sfxBus);
    drums.jingle.connect(this.sfxBus);
    drums.hat.out.connect(this.sfxBus);
    const wah = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      filter: { type: 'lowpass', Q: 6 },
      envelope: { attack: 0.02, decay: 0.2, sustain: 0.7, release: 0.2 },
      filterEnvelope: { attack: 0.05, decay: 0.3, sustain: 0.4, release: 0.2, baseFrequency: 300, octaves: 2 },
      volume: -12,
    } as any).connect(this.sfxBus);
    const sweepFilter = new Tone.AutoFilter({ frequency: 0.5, baseFrequency: 200, octaves: 6 }).connect(this.sfxBus);
    const noise = new Tone.NoiseSynth({ noise: { type: 'pink' }, envelope: { attack: 0.2, decay: 0.3, sustain: 0 }, volume: -14 } as any).connect(sweepFilter);
    sweepFilter.start();
    guard(wah);
    guard(noise);
    this.sfxKit = { bell, brass, square, pluck, drums, wah, noise };
    return this.sfxKit;
  }

  sfx(name: SfxName) {
    if (!this.state.unlocked || !this.Tone) return;
    const k = this.kit();
    if (!k) return;
    const now = this.Tone.now() + 0.02;
    const seq = (inst: any, notes: (string | string[])[], step: number, dur = '16n', vel = 0.8) =>
      notes.forEach((n, i) => inst.triggerAttackRelease(n, dur, now + i * step, vel));
    try {
      switch (name) {
        case 'correct':
          seq(k.bell, ['C6', 'E6', 'G6', 'C7'], 0.07, '8n', 0.7);
          break;
        case 'wrong':
          k.wah.triggerAttackRelease('G3', '8n', now, 0.8);
          k.wah.triggerAttackRelease('F#3', '8n', now + 0.22, 0.8);
          k.wah.frequency.setValueAtTime('F#3', now + 0.45);
          k.wah.triggerAttackRelease('F3', '4n', now + 0.44, 0.8);
          k.wah.frequency.exponentialRampToValueAtTime('D3', now + 0.95);
          break;
        case 'tick':
          k.drums.block.triggerAttackRelease('E5', '32n', now, 0.6);
          break;
        case 'tickUrgent':
          k.drums.block.triggerAttackRelease('A5', '32n', now, 0.9);
          k.square.triggerAttackRelease('A6', '64n', now, 0.4);
          break;
        case 'reveal':
          for (let i = 0; i < 14; i++) k.drums.snare.synth.triggerAttackRelease('32n', now + i * 0.06, 0.3 + i * 0.05);
          k.drums.kick.triggerAttackRelease('C1', '8n', now + 0.86, 1);
          k.drums.jingle.triggerAttackRelease('8n', now + 0.86, 1);
          break;
        case 'leader':
          seq(k.brass, [['G4', 'B4'], ['C5', 'E5'], ['E5', 'G5'], ['G5', 'C6']], 0.12, '8n', 0.85);
          k.drums.tom.triggerAttackRelease('C2', '8n', now + 0.36, 1);
          break;
        case 'powerup':
          seq(k.pluck, ['C5', 'E5', 'G5', 'B5', 'D6', 'F#6', 'A6'], 0.04, '32n', 0.7);
          k.bell.triggerAttackRelease('A6', '4n', now + 0.3, 0.6);
          break;
        case 'join':
          k.drums.kick.triggerAttackRelease('G3', '32n', now, 0.6);
          k.pluck.triggerAttackRelease('C6', '32n', now + 0.05, 0.6);
          break;
        case 'event':
          k.drums.tom.triggerAttackRelease('C1', '2n', now, 1);
          seq(k.bell, ['E6', 'B6', 'E7'], 0.09, '8n', 0.6);
          k.noise.triggerAttackRelease('2n', now);
          break;
        case 'whoosh':
          k.noise.triggerAttackRelease('4n', now);
          break;
        case 'countdown':
          k.square.triggerAttackRelease('A5', '16n', now, 0.6);
          break;
        case 'go':
          k.square.triggerAttackRelease(['A5', 'E6'], '8n', now, 0.7);
          k.drums.kick.triggerAttackRelease('C1', '8n', now, 1);
          break;
        case 'buzzer':
          k.square.triggerAttackRelease(['C3', 'C#3'], '4n', now, 0.8);
          break;
        case 'victory':
          seq(k.brass, [['C5', 'E5', 'G5'], ['C5', 'E5', 'G5'], ['C5', 'E5', 'G5'], ['F5', 'A5', 'C6']], 0.14, '8n', 0.9);
          k.brass.triggerAttackRelease(['G5', 'B5', 'D6'], '4n', now + 0.7, 0.9);
          k.brass.triggerAttackRelease(['C6', 'E6', 'G6'], '2n', now + 1.0, 0.95);
          for (let i = 0; i < 8; i++) k.drums.jingle.triggerAttackRelease('32n', now + 1 + i * 0.08, 0.8);
          k.drums.tom.triggerAttackRelease('C2', '4n', now + 1.0, 1);
          break;
        case 'streak':
          seq(k.square, ['E6', 'G6', 'B6', 'E7'], 0.05, '32n', 0.6);
          break;
        case 'tap':
          k.drums.block.triggerAttackRelease('C6', '64n', now, 0.4);
          break;
        case 'golden':
          seq(k.bell, ['G6', 'D7'], 0.05, '16n', 0.8);
          break;
      }
    } catch (e) {
      console.warn('[sfx]', e);
    }
  }

  /** Tono asociado a cada color del reto "Repite la secuencia". */
  seqTone(index: number, durSec = 0.35) {
    if (!this.state.unlocked || !this.Tone) return;
    const k = this.kit();
    const notes = ['E4', 'G4', 'C5', 'E5'];
    k?.pluck.triggerAttackRelease(notes[index % 4], durSec, this.Tone.now() + 0.01, 0.9);
  }

  // -------------------------------------------------------------------------
  // Oído musical
  // -------------------------------------------------------------------------
  /** Reproduce los clips de un reto de oído en orden; devuelve cuando termina. */
  async playEar(spec: EarSpec, onClip?: (i: number, label?: string) => void): Promise<void> {
    if (!this.state.unlocked) return;
    const Tone = await this.load();
    const prevMusic = this.state.music;
    // Bajar la música de fondo para escuchar con claridad.
    this.musicBus?.volume.rampTo(toDb(prevMusic * 0.08), 0.3);
    try {
      for (let i = 0; i < spec.clips.length; i++) {
        onClip?.(i, spec.clips[i].label);
        await this.playClip(Tone, spec.clips[i]);
        await wait(650);
      }
    } finally {
      onClip?.(-1);
      this.musicBus?.volume.rampTo(toDb(this.state.music), 0.8);
    }
  }

  private async playClip(Tone: ToneNS, clip: EarClip) {
    if (clip.style) {
      // Muestra corta de un estilo: se construye la pista en un bus temporal.
      const bus = new Tone.Gain(1).connect(this.sfxBus);
      const wasPlaying = this.current;
      if (wasPlaying) {
        wasPlaying.parts.forEach((p) => p.mute = true);
      }
      const transport = Tone.getTransport();
      const prevBpm = transport.bpm.value;
      const built = buildTrack(Tone, clip.style, bus, 77);
      transport.bpm.value = built.bpm;
      built.layers.forEach((l) => l.gain.gain.setValueAtTime(l.tensionOnly ? 0 : l.minIntensity <= 2 ? 1 : 0, Tone.now()));
      built.output.gain.rampTo(1, 0.2);
      if (transport.state !== 'started') transport.start();
      await wait(6500);
      built.output.gain.rampTo(0, 0.4);
      await wait(450);
      built.parts.forEach((p) => p.stop());
      built.disposables.forEach((d) => safeDispose(d));
      bus.dispose();
      transport.bpm.value = prevBpm;
      if (wasPlaying) wasPlaying.parts.forEach((p) => (p.mute = false));
      else transport.stop();
      return;
    }
    const secPerBeat = 60 / clip.bpm;
    const start = Tone.now() + 0.1;
    let end = 0;
    if (clip.drum) {
      const drums = makeDrums(Tone);
      drums.kick.connect(this.sfxBus);
      drums.clap.out.connect(this.sfxBus);
      clip.notes.forEach((n) => {
        const t = start + n.t * secPerBeat;
        drums.kick.triggerAttackRelease('C1', '16n', t, 1);
        drums.clap.synth.triggerAttackRelease('16n', t, 0.5);
        end = Math.max(end, n.t * secPerBeat + 0.3);
      });
      await wait(end * 1000 + 300);
      drums.all.forEach((d) => safeDispose(d));
      return;
    }
    const kind = EAR_INSTRUMENT_KIND[clip.instrument] ?? 'marimba';
    const inst = wire(makeInstrument(Tone, kind), this.sfxBus);
    if (kind === 'bass') inst.volume.value = -2;
    clip.notes.forEach((n) => {
      const t = start + n.t * secPerBeat;
      const note = kind === 'bass' ? transpose(n.n, -24) : kind === 'musicbox' ? transpose(n.n, 12) : n.n;
      const dur = Tone.Time(n.d).toSeconds() * (100 / clip.bpm);
      if (kind === 'guitar') inst.triggerAttack(note, t);
      else inst.triggerAttackRelease(note, dur, t, 0.85);
      end = Math.max(end, n.t * secPerBeat + dur);
    });
    await wait(end * 1000 + 700);
    safeDispose(inst);
    if (inst._out) safeDispose(inst._out);
  }
}

function buildBpm(track: TrackId) {
  return { navidad: 96, parranda: 112, kpop: 124, arcade: 140, misterio: 72, final: 92, victoria: 120 }[track];
}
function transpose(note: string, semis: number) {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const m = /^([A-G]#?)(-?\d)$/.exec(note);
  if (!m) return note;
  const midi = names.indexOf(m[1]) + (parseInt(m[2], 10) + 1) * 12 + semis;
  return names[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
}
function safeDispose(d: any) {
  try {
    d?.dispose?.();
  } catch {
    /* ya liberado */
  }
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const music = new MusicEngine();
