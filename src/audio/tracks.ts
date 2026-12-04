// Bandas sonoras procedurales originales. Cada pista se compone a partir de una
// semilla: progresión armónica fija + melodía generada con motivos + capas
// rítmicas que se activan según la intensidad (0..3).
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { TrackId } from '../game/types';
import { chordMidi, composeMelody, degreeToMidi, midiToNote, ROOTS, SCALES } from './theory';
import { mulberry32 } from '../lib/rng';

type ToneNS = typeof import('tone');

export interface Layer {
  name: string;
  minIntensity: number;
  tensionOnly?: boolean;
  gain: any;
}
export interface BuiltTrack {
  id: TrackId;
  bpm: number;
  layers: Layer[];
  output: any;
  disposables: any[];
  parts: any[];
}

export const TRACK_INFO: Record<TrackId, { title: string; bpm: number; description: string }> = {
  navidad: { title: 'Navidad en Medellín', bpm: 96, description: 'Campanas, cascabeles y un bajo cálido.' },
  parranda: { title: 'Parranda antioqueña', bpm: 112, description: 'Güiro, tambora, bajo saltarín y metales.' },
  kpop: { title: 'K-pop Arena', bpm: 124, description: 'Bombo constante, sintetizadores brillantes y sub-bajo.' },
  arcade: { title: 'Arcade Challenge', bpm: 140, description: 'Ondas cuadradas, arpegios y ruido de 8 bits.' },
  misterio: { title: 'Misterio y acertijos', bpm: 72, description: 'Pulsos lentos y tensión que crece.' },
  final: { title: 'Batalla final', bpm: 92, description: 'Tambores cinematográficos y cuerdas épicas.' },
  victoria: { title: 'Victoria', bpm: 120, description: 'Fanfarria, campanas y acordes triunfales.' },
};

// ---------------------------------------------------------------------------
// Fábrica de instrumentos sintetizados
// ---------------------------------------------------------------------------
export function makeInstrument(Tone: ToneNS, kind: string): any {
  switch (kind) {
    case 'bell':
      return new Tone.PolySynth(Tone.FMSynth, {
        harmonicity: 3.01,
        modulationIndex: 12,
        envelope: { attack: 0.002, decay: 1.2, sustain: 0, release: 1.4 },
        modulationEnvelope: { attack: 0.002, decay: 0.4, sustain: 0, release: 0.4 },
        volume: -14,
      } as any);
    case 'celesta':
      return new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.003, decay: 0.5, sustain: 0.05, release: 0.6 },
        volume: -16,
      } as any);
    case 'marimba':
      return new Tone.PolySynth(Tone.FMSynth, {
        harmonicity: 4,
        modulationIndex: 2,
        oscillator: { type: 'sine' },
        envelope: { attack: 0.001, decay: 0.35, sustain: 0, release: 0.3 },
        modulationEnvelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.1 },
        volume: -8,
      } as any);
    case 'flute': {
      const s = new Tone.Synth({ oscillator: { type: 'sine' }, envelope: { attack: 0.08, decay: 0.1, sustain: 0.8, release: 0.3 }, volume: -10 } as any);
      const vib = new Tone.Vibrato(5, 0.12);
      s.connect(vib);
      (s as any)._out = vib;
      return s;
    }
    case 'guitar':
      return new Tone.PluckSynth({ attackNoise: 1.2, dampening: 3800, resonance: 0.96, volume: -4 } as any);
    case 'organ':
      return new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'custom', partials: [1, 0.6, 0.4, 0.25, 0.15, 0.1] },
        envelope: { attack: 0.02, decay: 0.1, sustain: 0.9, release: 0.15 },
        volume: -16,
      } as any);
    case 'saw':
      return new Tone.PolySynth(Tone.MonoSynth, {
        oscillator: { type: 'sawtooth' },
        filter: { Q: 2, type: 'lowpass', rolloff: -24 },
        envelope: { attack: 0.01, decay: 0.2, sustain: 0.5, release: 0.3 },
        filterEnvelope: { attack: 0.01, decay: 0.25, sustain: 0.3, release: 0.4, baseFrequency: 400, octaves: 3.5 },
        volume: -16,
      } as any);
    case 'bass':
      return new Tone.MonoSynth({
        oscillator: { type: 'square' },
        filter: { Q: 1, type: 'lowpass', rolloff: -24 },
        envelope: { attack: 0.005, decay: 0.25, sustain: 0.4, release: 0.2 },
        filterEnvelope: { attack: 0.005, decay: 0.2, sustain: 0.2, release: 0.2, baseFrequency: 120, octaves: 2.5 },
        volume: -10,
      } as any);
    case 'subbass':
      return new Tone.MonoSynth({
        oscillator: { type: 'sine' },
        envelope: { attack: 0.005, decay: 0.3, sustain: 0.7, release: 0.15 },
        filterEnvelope: { baseFrequency: 200, octaves: 0 },
        volume: -6,
      } as any);
    case 'musicbox':
      return new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'sine' },
        envelope: { attack: 0.001, decay: 0.6, sustain: 0, release: 0.6 },
        volume: -10,
      } as any);
    case 'square':
      return new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'square' },
        envelope: { attack: 0.005, decay: 0.1, sustain: 0.3, release: 0.08 },
        volume: -20,
      } as any);
    case 'pulse':
      return new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'pulse', width: 0.25 } as any,
        envelope: { attack: 0.002, decay: 0.08, sustain: 0.1, release: 0.05 },
        volume: -22,
      } as any);
    case 'triangleBass':
      return new Tone.Synth({ oscillator: { type: 'triangle' }, envelope: { attack: 0.005, decay: 0.1, sustain: 0.6, release: 0.05 }, volume: -6 } as any);
    case 'supersaw':
      return new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'fatsawtooth', count: 3, spread: 30 } as any,
        envelope: { attack: 0.005, decay: 0.15, sustain: 0.25, release: 0.2 },
        volume: -20,
      } as any);
    case 'pluck':
      return new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.1 },
        volume: -14,
      } as any);
    case 'lead':
      return new Tone.MonoSynth({
        oscillator: { type: 'sawtooth' },
        portamento: 0.03,
        filter: { Q: 3, type: 'lowpass', rolloff: -12 },
        envelope: { attack: 0.01, decay: 0.2, sustain: 0.6, release: 0.2 },
        filterEnvelope: { attack: 0.01, decay: 0.3, sustain: 0.5, release: 0.3, baseFrequency: 900, octaves: 2.5 },
        volume: -16,
      } as any);
    case 'accordion': {
      const s = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'custom', partials: [1, 0.8, 0.5, 0.4, 0.3, 0.2, 0.1] },
        envelope: { attack: 0.03, decay: 0.1, sustain: 0.8, release: 0.12 },
        volume: -16,
      } as any);
      return s;
    }
    case 'brass':
      return new Tone.PolySynth(Tone.MonoSynth, {
        oscillator: { type: 'sawtooth' },
        filter: { Q: 1, type: 'lowpass', rolloff: -24 },
        envelope: { attack: 0.03, decay: 0.2, sustain: 0.6, release: 0.25 },
        filterEnvelope: { attack: 0.04, decay: 0.3, sustain: 0.5, release: 0.3, baseFrequency: 300, octaves: 3 },
        volume: -14,
      } as any);
    case 'pad':
      return new Tone.PolySynth(Tone.AMSynth, {
        harmonicity: 1.5,
        envelope: { attack: 0.6, decay: 0.4, sustain: 0.8, release: 1.6 },
        volume: -20,
      } as any);
    case 'strings':
      return new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'fatsawtooth', count: 3, spread: 18 } as any,
        envelope: { attack: 0.4, decay: 0.3, sustain: 0.8, release: 1.2 },
        volume: -22,
      } as any);
    default:
      return new Tone.PolySynth(Tone.Synth, { volume: -14 } as any);
  }
}

/**
 * Los sintetizadores monofónicos de Tone.js lanzan una excepción si se programan dos
 * notas en el mismo instante. Este guardián adelanta 1 ms la nota repetida y nunca
 * deja que un error de audio interrumpa el juego.
 */
export function guard<T>(inst: T): T {
  const s = inst as any;
  if (!s || s.__guarded || typeof s.triggerAttackRelease !== 'function') return inst;
  s.__guarded = true;
  const name = String(s.name ?? s.constructor?.name ?? '');
  const timeIdx = /Noise|Metal/.test(name) ? 1 : 2;
  const attackIdx = /Noise|Metal/.test(name) ? 0 : 1;
  let last = -1;
  const fix = (args: any[], idx: number) => {
    if (typeof args[idx] === 'number') {
      if (args[idx] <= last) args[idx] = last + 0.001;
      last = args[idx];
    }
    return args;
  };
  const tar = s.triggerAttackRelease.bind(s);
  s.triggerAttackRelease = (...args: any[]) => {
    try {
      return tar(...fix(args, timeIdx));
    } catch {
      return s;
    }
  };
  if (typeof s.triggerAttack === 'function') {
    const ta = s.triggerAttack.bind(s);
    s.triggerAttack = (...args: any[]) => {
      try {
        return ta(...fix(args, attackIdx));
      } catch {
        return s;
      }
    };
  }
  return inst;
}

/** Conecta un instrumento (o su efecto de salida) a un destino. */
export function wire(inst: any, dest: any) {
  guard(inst);
  (inst._out ?? inst).connect(dest);
  return inst;
}

// ---------------------------------------------------------------------------
// Percusión
// ---------------------------------------------------------------------------
export function makeDrums(Tone: ToneNS) {
  const kick = new Tone.MembraneSynth({ pitchDecay: 0.04, octaves: 6, envelope: { attack: 0.001, decay: 0.35, sustain: 0, release: 0.1 }, volume: -4 } as any);
  const snareFilter = new Tone.Filter(1800, 'bandpass');
  const snare = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.16, sustain: 0 }, volume: -12 } as any);
  snare.connect(snareFilter);
  const hatFilter = new Tone.Filter(8000, 'highpass');
  const hat = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.04, sustain: 0 }, volume: -22 } as any);
  hat.connect(hatFilter);
  const clapFilter = new Tone.Filter(1200, 'bandpass');
  const clap = new Tone.NoiseSynth({ noise: { type: 'pink' }, envelope: { attack: 0.002, decay: 0.2, sustain: 0 }, volume: -10 } as any);
  clap.connect(clapFilter);
  const tom = new Tone.MembraneSynth({ pitchDecay: 0.08, octaves: 3, envelope: { attack: 0.001, decay: 0.6, sustain: 0, release: 0.3 }, volume: -6 } as any);
  const guiroFilter = new Tone.Filter(3200, 'bandpass');
  guiroFilter.Q.value = 4;
  const guiro = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.015, decay: 0.05, sustain: 0.3, release: 0.02 }, volume: -16 } as any);
  guiro.connect(guiroFilter);
  const shakerFilter = new Tone.Filter(6000, 'highpass');
  const shaker = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.005, decay: 0.05, sustain: 0 }, volume: -24 } as any);
  shaker.connect(shakerFilter);
  const jingleFilter = new Tone.Filter(7000, 'bandpass');
  jingleFilter.Q.value = 2;
  const jingle = new Tone.MetalSynth({ envelope: { attack: 0.001, decay: 0.12, release: 0.05 }, harmonicity: 5.1, modulationIndex: 32, resonance: 6000, octaves: 1.2, volume: -28 } as any);
  jingle.frequency.value = 600;
  const block = new Tone.MembraneSynth({ pitchDecay: 0.005, octaves: 1, envelope: { attack: 0.001, decay: 0.06, sustain: 0 }, volume: -12 } as any);
  [kick, snare, hat, clap, tom, guiro, shaker, jingle, block].forEach(guard);
  return {
    kick,
    snare: { synth: snare, out: snareFilter },
    hat: { synth: hat, out: hatFilter },
    clap: { synth: clap, out: clapFilter },
    tom,
    guiro: { synth: guiro, out: guiroFilter },
    shaker: { synth: shaker, out: shakerFilter },
    jingle,
    block,
    all: [kick, snare, snareFilter, hat, hatFilter, clap, clapFilter, tom, guiro, guiroFilter, shaker, shakerFilter, jingle, jingleFilter, block],
  };
}

// ---------------------------------------------------------------------------
// Construcción de pistas
// ---------------------------------------------------------------------------
type Ev = { time: string; [k: string]: any };

export function buildTrack(Tone: ToneNS, id: TrackId, dest: any, seed = 2026): BuiltTrack {
  const output = new Tone.Gain(0).connect(dest);
  const disposables: any[] = [output];
  const parts: any[] = [];
  const layers: Layer[] = [];
  const reverb = new Tone.Reverb({ decay: id === 'misterio' ? 6 : 2.5, wet: id === 'misterio' ? 0.45 : 0.22 });
  reverb.connect(output);
  const delay = new Tone.FeedbackDelay('8n.', 0.28);
  delay.wet.value = 0.18;
  delay.connect(reverb);
  disposables.push(reverb, delay);

  const layer = (name: string, minIntensity: number, tensionOnly = false) => {
    const g = new Tone.Gain(0).connect(reverb);
    disposables.push(g);
    const l = { name, minIntensity, tensionOnly, gain: g };
    layers.push(l);
    return g;
  };
  const inst = (kind: string, out: any) => {
    const i = wire(makeInstrument(Tone, kind), out);
    disposables.push(i);
    if (i._out) disposables.push(i._out);
    return i;
  };
  const part = (events: Ev[], bars: number, cb: (time: number, ev: any) => void) => {
    const p = new Tone.Part(cb as any, events as any);
    p.loop = true;
    p.loopEnd = `${bars}m`;
    p.start(0);
    parts.push(p);
    disposables.push(p);
    return p;
  };
  const drums = makeDrums(Tone);
  disposables.push(...drums.all);
  const trig = (synth: any, time: number, dur = '16n', vel = 1) => synth.triggerAttackRelease(dur, time, vel);
  const hits = (pattern: string, bars = 1): Ev[] => {
    // pattern de 16 pasos por compás: x = golpe fuerte, o = suave, . = silencio
    const out: Ev[] = [];
    for (let b = 0; b < bars; b++)
      pattern.split('').forEach((c, i) => {
        if (c === 'x' || c === 'o') out.push({ time: `${b}:${Math.floor(i / 4)}:${i % 4}`, vel: c === 'x' ? 1 : 0.55 });
      });
    return out;
  };
  const chordEvents = (root: number, scale: number[], prog: number[], dur = '1m', size = 3, octave = 12): Ev[] =>
    prog.map((deg, bar) => ({ time: `${bar}:0:0`, notes: chordMidi(root + octave, scale, deg, size).map(midiToNote), dur }));
  const rng = mulberry32(seed);
  void rng;

  const info = TRACK_INFO[id];
  const bpm = info.bpm;

  if (id === 'navidad') {
    const root = ROOTS.F;
    const scale = SCALES.major;
    const prog = [0, 5, 3, 4, 0, 3, 1, 4];
    const padOut = layer('pad', 0);
    const pad = inst('celesta', padOut);
    part(chordEvents(root, scale, prog, '2n'), 8, (t, e) => pad.triggerAttackRelease(e.notes, '2n', t, 0.5));
    part(
      prog.map((deg, bar) => ({ time: `${bar}:2:0`, notes: chordMidi(root + 12, scale, deg).map(midiToNote) })),
      8,
      (t, e) => pad.triggerAttackRelease(e.notes, '4n', t, 0.35),
    );
    const melOut = layer('bells', 1);
    const bells = inst('bell', melOut);
    part(composeMelody({ seed, rootMidi: root, scale, progression: prog, bars: 8, density: 0.42, octave: 24 }) as Ev[], 8, (t, e) =>
      bells.triggerAttackRelease(e.note, e.dur, t, e.vel),
    );
    const jingleOut = layer('jingle', 1);
    drums.jingle.connect(jingleOut);
    part(hits('x.o.x.o.x.o.x.oo'), 1, (t, e) => drums.jingle.triggerAttackRelease('32n', t, e.vel * 0.8));
    const bassOut = layer('bass', 2);
    const bass = inst('subbass', bassOut);
    part(
      prog.flatMap((deg, bar) => [
        { time: `${bar}:0:0`, note: midiToNote(degreeToMidi(root - 12, scale, deg)) },
        { time: `${bar}:2:0`, note: midiToNote(degreeToMidi(root - 12, scale, deg + 4)) },
      ]),
      8,
      (t, e) => bass.triggerAttackRelease(e.note, '4n', t, 0.8),
    );
    const drumOut = layer('drums', 2);
    drums.kick.connect(drumOut);
    drums.clap.out.connect(drumOut);
    part(hits('x.......x.......'), 1, (t) => drums.kick.triggerAttackRelease('C1', '8n', t, 0.6));
    part(hits('....x.......x...'), 1, (t) => trig(drums.clap.synth, t, '16n', 0.35));
    const arpOut = layer('arp', 3);
    const arp = inst('musicbox', arpOut);
    part(
      prog.flatMap((deg, bar) => chordMidi(root + 24, scale, deg).concat(chordMidi(root + 24, scale, deg).reverse()).map((m, i) => ({ time: `${bar}:${Math.floor(i / 2) % 4}:${(i % 2) * 2}`, note: midiToNote(m) }))),
      8,
      (t, e) => arp.triggerAttackRelease(e.note, '16n', t, 0.4),
    );
    const tOut = layer('tension', 0, true);
    drums.hat.out.connect(tOut);
    part(hits('xoxoxoxoxoxoxoxo'), 1, (t, e) => trig(drums.hat.synth, t, '32n', e.vel));
  }

  if (id === 'parranda') {
    const root = ROOTS.G;
    const scale = SCALES.major;
    const prog = [0, 3, 4, 0, 0, 3, 4, 0];
    const percOut = layer('guiro', 0);
    drums.guiro.out.connect(percOut);
    // Güiro: raspado largo + dos cortos por tiempo.
    part(hits('x.oox.oox.oox.oo'), 1, (t, e) => drums.guiro.synth.triggerAttackRelease(e.vel > 0.9 ? '8n' : '32n', t, e.vel));
    const bassOut = layer('bass', 0);
    const bass = inst('bass', bassOut);
    part(
      prog.flatMap((deg, bar) => [
        { time: `${bar}:0:0`, note: midiToNote(degreeToMidi(root - 12, scale, deg)) },
        { time: `${bar}:1:2`, note: midiToNote(degreeToMidi(root - 12, scale, deg + 4)) },
        { time: `${bar}:2:0`, note: midiToNote(degreeToMidi(root - 12, scale, deg)) },
        { time: `${bar}:3:2`, note: midiToNote(degreeToMidi(root - 12, scale, deg + 4)) },
      ]),
      8,
      (t, e) => bass.triggerAttackRelease(e.note, '8n', t, 0.9),
    );
    const tamOut = layer('tambora', 1);
    drums.tom.connect(tamOut);
    drums.block.connect(tamOut);
    part(hits('x.......x.....o.'), 1, (t, e) => drums.tom.triggerAttackRelease(e.vel > 0.9 ? 'G1' : 'D2', '8n', t, e.vel));
    part(hits('..x...x...x...x.'), 1, (t) => drums.block.triggerAttackRelease('A4', '32n', t, 0.5));
    const melOut = layer('acordeon', 1);
    const acc = inst('accordion', melOut);
    part(composeMelody({ seed: seed + 7, rootMidi: root, scale, progression: prog, bars: 8, density: 0.62, octave: 12 }) as Ev[], 8, (t, e) =>
      acc.triggerAttackRelease(e.note, e.dur, t, e.vel),
    );
    const brassOut = layer('metales', 2);
    const brass = inst('brass', brassOut);
    part(
      prog.flatMap((deg, bar) => [
        { time: `${bar}:0:2`, notes: chordMidi(root + 12, scale, deg).map(midiToNote) },
        { time: `${bar}:2:2`, notes: chordMidi(root + 12, scale, deg).map(midiToNote) },
      ]),
      8,
      (t, e) => brass.triggerAttackRelease(e.notes, '16n', t, 0.7),
    );
    const shakeOut = layer('maracas', 2);
    drums.shaker.out.connect(shakeOut);
    part(hits('xoooxoooxoooxooo'), 1, (t, e) => trig(drums.shaker.synth, t, '32n', e.vel));
    const bellOut = layer('campanas', 3);
    const bell = inst('bell', bellOut);
    part(
      prog.map((deg, bar) => ({ time: `${bar}:0:0`, note: midiToNote(degreeToMidi(root + 24, scale, deg + 4)) })),
      8,
      (t, e) => bell.triggerAttackRelease(e.note, '2n', t, 0.5),
    );
    const tOut = layer('tension', 0, true);
    drums.snare.out.connect(tOut);
    part(hits('..o...o...o.o.oo'), 1, (t, e) => trig(drums.snare.synth, t, '16n', e.vel * 0.6));
  }

  if (id === 'kpop') {
    const root = ROOTS.A;
    const scale = SCALES.minor;
    const prog = [0, 5, 2, 6];
    const kickOut = layer('kick', 0);
    drums.kick.connect(kickOut);
    const bassOut = layer('sub', 0);
    const duck = new Tone.Gain(1).connect(bassOut);
    disposables.push(duck);
    const sub = inst('subbass', duck);
    part(hits('x...x...x...x...'), 1, (t) => {
      drums.kick.triggerAttackRelease('A0', '8n', t, 1);
      duck.gain.setValueAtTime(0.2, t);
      duck.gain.linearRampToValueAtTime(1, t + 0.2);
    });
    part(
      prog.flatMap((deg, bar) =>
        [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ time: `${bar}:${Math.floor(i / 2)}:${(i % 2) * 2}`, note: midiToNote(degreeToMidi(root - 24, scale, deg)) })),
      ),
      4,
      (t, e) => sub.triggerAttackRelease(e.note, '8n', t, 0.9),
    );
    const clapOut = layer('clap', 1);
    drums.clap.out.connect(clapOut);
    drums.hat.out.connect(clapOut);
    part(hits('....x.......x...'), 1, (t) => trig(drums.clap.synth, t, '16n', 0.9));
    part(hits('..x...x...x...x.'), 1, (t) => trig(drums.hat.synth, t, '32n', 0.8));
    const chordOut = layer('supersaw', 1);
    const saw = inst('supersaw', chordOut);
    part(
      prog.flatMap((deg, bar) =>
        ['0:0:0', '0:0:3', '0:1:2', '0:2:2', '0:3:0'].map((pos) => {
          const [, b, s] = pos.split(':');
          return { time: `${bar}:${b}:${s}`, notes: chordMidi(root + 12, scale, deg, 4).map(midiToNote) };
        }),
      ),
      4,
      (t, e) => saw.triggerAttackRelease(e.notes, '16n', t, 0.7),
    );
    const arpOut = layer('arp', 2);
    const arp = inst('pluck', arpOut);
    arp.connect(delay);
    part(
      prog.flatMap((deg, bar) => {
        const c = chordMidi(root + 24, scale, deg, 4);
        const seq = [c[0], c[1], c[2], c[3], c[2], c[1], c[0], c[2]];
        return Array.from({ length: 16 }, (_, i) => ({ time: `${bar}:${Math.floor(i / 4)}:${i % 4}`, note: midiToNote(seq[i % 8]) }));
      }),
      4,
      (t, e) => arp.triggerAttackRelease(e.note, '32n', t, 0.6),
    );
    const leadOut = layer('lead', 3);
    const lead = inst('lead', leadOut);
    lead.connect(delay);
    part(composeMelody({ seed: seed + 3, rootMidi: root, scale, progression: prog.concat(prog), bars: 8, density: 0.6, octave: 24 }) as Ev[], 8, (t, e) =>
      lead.triggerAttackRelease(e.note, e.dur, t, e.vel),
    );
    const tOut = layer('tension', 0, true);
    drums.snare.out.connect(tOut);
    part(hits('xoxoxoxoxxxxxxxx'), 1, (t, e) => trig(drums.snare.synth, t, '32n', e.vel * 0.7));
  }

  if (id === 'arcade') {
    const root = ROOTS.C;
    const scale = SCALES.major;
    const prog = [0, 4, 5, 3];
    const drumOut = layer('drums', 0);
    drums.kick.connect(drumOut);
    drums.snare.out.connect(drumOut);
    part(hits('x.....x.x.......'), 1, (t) => drums.kick.triggerAttackRelease('C1', '16n', t, 0.9));
    part(hits('....x.......x...'), 1, (t) => trig(drums.snare.synth, t, '16n', 0.8));
    const bassOut = layer('bass', 0);
    const bass = inst('triangleBass', bassOut);
    part(
      prog.flatMap((deg, bar) =>
        Array.from({ length: 8 }, (_, i) => ({ time: `${bar}:${Math.floor(i / 2)}:${(i % 2) * 2}`, note: midiToNote(degreeToMidi(root - 12, scale, deg) + (i % 2 ? 12 : 0)) })),
      ),
      4,
      (t, e) => bass.triggerAttackRelease(e.note, '16n', t, 0.9),
    );
    const leadOut = layer('lead', 1);
    const lead = inst('square', leadOut);
    part(composeMelody({ seed: seed + 11, rootMidi: root, scale, progression: prog.concat(prog), bars: 8, density: 0.7, octave: 24 }) as Ev[], 8, (t, e) =>
      lead.triggerAttackRelease(e.note, e.dur, t, e.vel),
    );
    const arpOut = layer('arp', 2);
    const arp = inst('pulse', arpOut);
    part(
      prog.flatMap((deg, bar) => {
        const c = chordMidi(root + 24, scale, deg);
        return Array.from({ length: 16 }, (_, i) => ({ time: `${bar}:${Math.floor(i / 4)}:${i % 4}`, note: midiToNote(c[i % 3] + (i % 6 >= 3 ? 12 : 0)) }));
      }),
      4,
      (t, e) => arp.triggerAttackRelease(e.note, '32n', t, 0.6),
    );
    const hatOut = layer('hats', 3);
    drums.hat.out.connect(hatOut);
    part(hits('xoxoxoxoxoxoxoxo'), 1, (t, e) => trig(drums.hat.synth, t, '32n', e.vel));
    const tOut = layer('tension', 0, true);
    const blip = inst('square', tOut);
    part(hits('x.x.x.x.x.x.x.x.'), 1, (t) => blip.triggerAttackRelease('C7', '64n', t, 0.4));
  }

  if (id === 'misterio') {
    const root = ROOTS.D;
    const scale = SCALES.minor;
    const prog = [0, 0, 5, 6];
    const pulseOut = layer('pulso', 0);
    const pulse = inst('subbass', pulseOut);
    part(
      [
        { time: '0:0:0', v: 1 },
        { time: '0:0:2', v: 0.6 },
        { time: '0:2:0', v: 1 },
        { time: '0:2:2', v: 0.6 },
      ],
      1,
      (t, e) => pulse.triggerAttackRelease('D1', '16n', t, e.v),
    );
    const padOut = layer('pad', 0);
    const pad = inst('pad', padOut);
    part(chordEvents(root, scale, prog, '1m', 3, 0), 4, (t, e) => pad.triggerAttackRelease(e.notes, '1m', t, 0.5));
    const bellOut = layer('campanas', 1);
    const bell = inst('bell', bellOut);
    bell.connect(delay);
    part(composeMelody({ seed: seed + 5, rootMidi: root, scale, progression: prog, bars: 4, density: 0.18, octave: 24 }) as Ev[], 4, (t, e) =>
      bell.triggerAttackRelease(e.note, '2n', t, e.vel * 0.7),
    );
    const tickOut = layer('reloj', 2);
    drums.block.connect(tickOut);
    part(hits('x.o.x.o.x.o.x.o.'), 1, (t, e) => drums.block.triggerAttackRelease(e.vel > 0.9 ? 'E5' : 'B4', '32n', t, e.vel * 0.6));
    const strOut = layer('cuerdas', 3);
    const str = inst('strings', strOut);
    part(chordEvents(root, scale, prog, '1m', 3, 12), 4, (t, e) => str.triggerAttackRelease(e.notes, '1m', t, 0.4));
    const tOut = layer('tension', 0, true);
    drums.hat.out.connect(tOut);
    part(hits('xxxxxxxxxxxxxxxx'), 1, (t) => trig(drums.hat.synth, t, '64n', 0.5));
  }

  if (id === 'final') {
    const root = ROOTS.D;
    const scale = SCALES.minor;
    const prog = [0, 5, 2, 6];
    const taikoOut = layer('taiko', 0);
    drums.tom.connect(taikoOut);
    drums.kick.connect(taikoOut);
    part(hits('x..x..x.x...o.o.'), 1, (t, e) => drums.tom.triggerAttackRelease(e.vel > 0.9 ? 'D1' : 'A1', '8n', t, e.vel));
    part(hits('x.......x.......'), 1, (t) => drums.kick.triggerAttackRelease('D0', '4n', t, 0.9));
    const strOut = layer('cuerdas', 0);
    const str = inst('strings', strOut);
    part(chordEvents(root, scale, prog, '1m', 3, 0), 4, (t, e) => str.triggerAttackRelease(e.notes, '1m', t, 0.6));
    const ostOut = layer('ostinato', 1);
    const ost = inst('saw', ostOut);
    part(
      prog.flatMap((deg, bar) =>
        Array.from({ length: 8 }, (_, i) => ({ time: `${bar}:${Math.floor(i / 2)}:${(i % 2) * 2}`, note: midiToNote(degreeToMidi(root, scale, deg) + (i === 3 || i === 6 ? 12 : 0)) })),
      ),
      4,
      (t, e) => ost.triggerAttackRelease(e.note, '16n', t, 0.7),
    );
    const brassOut = layer('metales', 2);
    const brass = inst('brass', brassOut);
    part(composeMelody({ seed: seed + 13, rootMidi: root, scale, progression: prog.concat(prog), bars: 8, density: 0.3, octave: 12 }) as Ev[], 8, (t, e) =>
      brass.triggerAttackRelease(e.note, e.dur === '16n' ? '8n' : e.dur, t, e.vel),
    );
    const choirOut = layer('coro', 3);
    const choir = inst('pad', choirOut);
    part(chordEvents(root, scale, prog, '1m', 3, 12), 4, (t, e) => choir.triggerAttackRelease(e.notes, '1m', t, 0.6));
    const tOut = layer('tension', 0, true);
    drums.snare.out.connect(tOut);
    part(hits('xoxoxoxoxoxoxxxx'), 1, (t, e) => trig(drums.snare.synth, t, '32n', e.vel * 0.8));
  }

  if (id === 'victoria') {
    const root = ROOTS.C;
    const scale = SCALES.major;
    const prog = [0, 3, 4, 0];
    const brassOut = layer('fanfarria', 0);
    const brass = inst('brass', brassOut);
    // Fanfarria original: arpegio ascendente de la tónica y respuesta en la dominante.
    const fan: Ev[] = [
      { time: '0:0:0', n: [0, 2, 4] },
      { time: '0:1:2', n: [4] },
      { time: '0:2:0', n: [7] },
      { time: '1:0:0', n: [3, 5, 7] },
      { time: '1:2:0', n: [5] },
      { time: '2:0:0', n: [4, 6, 8] },
      { time: '2:1:0', n: [8] },
      { time: '2:2:0', n: [9] },
      { time: '2:3:0', n: [8] },
      { time: '3:0:0', n: [7, 9, 11] },
    ].map((e) => ({ time: e.time, notes: e.n.map((d) => midiToNote(degreeToMidi(root + 12, scale, d))) }));
    part(fan, 4, (t, e) => brass.triggerAttackRelease(e.notes, '4n', t, 0.85));
    const timpOut = layer('timbales', 0);
    drums.tom.connect(timpOut);
    part(hits('x.....x.x...x.x.'), 1, (t, e) => drums.tom.triggerAttackRelease('C2', '8n', t, e.vel));
    const bellOut = layer('campanas', 1);
    const bell = inst('bell', bellOut);
    part(
      prog.flatMap((deg, bar) => chordMidi(root + 24, scale, deg).map((m, i) => ({ time: `${bar}:${i}:0`, note: midiToNote(m) }))),
      4,
      (t, e) => bell.triggerAttackRelease(e.note, '4n', t, 0.6),
    );
    const jingleOut = layer('cascabeles', 1);
    drums.jingle.connect(jingleOut);
    part(hits('xoxoxoxoxoxoxoxo'), 1, (t, e) => drums.jingle.triggerAttackRelease('32n', t, e.vel * 0.7));
    const bassOut = layer('bajo', 2);
    const bass = inst('bass', bassOut);
    part(
      prog.flatMap((deg, bar) => [0, 1, 2, 3].map((b) => ({ time: `${bar}:${b}:0`, note: midiToNote(degreeToMidi(root - 12, scale, deg + (b % 2 ? 4 : 0))) }))),
      4,
      (t, e) => bass.triggerAttackRelease(e.note, '8n', t, 0.8),
    );
    const strOut = layer('cuerdas', 3);
    const str = inst('strings', strOut);
    part(chordEvents(root, scale, prog, '1m', 3, 12), 4, (t, e) => str.triggerAttackRelease(e.notes, '1m', t, 0.5));
  }

  return { id, bpm, layers, output, disposables, parts };
}
