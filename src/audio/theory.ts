// Teoría musical mínima para componer de forma coherente (no notas al azar):
// progresiones por grados, notas del acorde en tiempos fuertes, motivos que se repiten.
import { mulberry32, pick, type Rng } from '../lib/rng';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  pentaMajor: [0, 2, 4, 7, 9],
  pentaMinor: [0, 3, 5, 7, 10],
};
export type ScaleName = keyof typeof SCALES;

export function midiToNote(m: number): string {
  return NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
}
export function noteToMidi(n: string): number {
  const m = /^([A-G]#?)(-?\d)$/.exec(n);
  if (!m) return 60;
  return NOTE_NAMES.indexOf(m[1]) + (parseInt(m[2], 10) + 1) * 12;
}

/** Grado de escala (0 = tónica, admite negativos y >7) a MIDI. */
export function degreeToMidi(rootMidi: number, scale: number[], degree: number): number {
  const len = scale.length;
  const oct = Math.floor(degree / len);
  const idx = ((degree % len) + len) % len;
  return rootMidi + oct * 12 + scale[idx];
}

/** Triada (o cuatriada) sobre un grado de la escala diatónica. */
export function chordMidi(rootMidi: number, scale: number[], degree: number, size = 3): number[] {
  return Array.from({ length: size }, (_, i) => degreeToMidi(rootMidi, scale, degree + i * 2));
}

export interface MelodyNote {
  time: string; // "compás:tiempo:dieciseisavo"
  note: string;
  dur: string;
  vel: number;
}

/**
 * Compone una frase de 2 compases a partir de un motivo rítmico; la frase se repite
 * con variación (estructura A A' B A) para que suene intencional.
 */
export function composeMelody(opts: {
  seed: number;
  rootMidi: number;
  scale: number[];
  progression: number[]; // grados por compás
  bars: number;
  density?: number; // 0..1
  octave?: number;
}): MelodyNote[] {
  const rng = mulberry32(opts.seed);
  const density = opts.density ?? 0.55;
  const root = opts.rootMidi + (opts.octave ?? 12);
  // Motivo rítmico de un compás en dieciseisavos (16 pasos), con acentos en 0 y 8.
  const rhythmA = makeRhythm(rng, density);
  const rhythmB = makeRhythm(rng, density * 0.85);
  const notes: MelodyNote[] = [];
  let lastDeg = 2;
  const motifDegrees: number[][] = [];

  for (let bar = 0; bar < opts.bars; bar++) {
    const section = Math.floor(bar / 2) % 4; // A A' B A
    const rhythm = section === 2 ? rhythmB : rhythmA;
    const chordDeg = opts.progression[bar % opts.progression.length];
    const chordTones = [chordDeg, chordDeg + 2, chordDeg + 4];
    const steps = rhythm.map((on, i) => (on ? i : -1)).filter((i) => i >= 0);
    const barDegrees: number[] = [];
    steps.forEach((step, k) => {
      let deg: number;
      const reuse = (section === 1 || section === 3) && motifDegrees[bar % 2]?.[k] !== undefined;
      if (reuse) {
        deg = motifDegrees[bar % 2][k] + (section === 1 && k === steps.length - 1 ? 1 : 0);
      } else if (step % 4 === 0) {
        // Tiempo fuerte: nota del acorde más cercana a la anterior.
        deg = chordTones.reduce((best, t) => {
          const cand = t + 7 * Math.round((lastDeg - t) / 7);
          return Math.abs(cand - lastDeg) < Math.abs(best - lastDeg) ? cand : best;
        }, chordTones[0]);
      } else {
        deg = lastDeg + pick(rng, [-1, 1, 1, -1, 2, -2]);
      }
      deg = Math.max(-2, Math.min(9, deg));
      barDegrees.push(deg);
      lastDeg = deg;
      const next = steps[k + 1] ?? 16;
      const lenSteps = Math.min(4, next - step);
      notes.push({
        time: `${bar}:${Math.floor(step / 4)}:${step % 4}`,
        note: midiToNote(degreeToMidi(root, opts.scale, deg)),
        dur: lenSteps >= 4 ? '4n' : lenSteps >= 2 ? '8n' : '16n',
        vel: step % 8 === 0 ? 0.9 : step % 4 === 0 ? 0.75 : 0.6,
      });
    });
    if (section === 0) motifDegrees[bar % 2] = barDegrees;
  }
  // Cadencia: la última nota cae en la tónica.
  if (notes.length) {
    const last = notes[notes.length - 1];
    last.note = midiToNote(degreeToMidi(root, opts.scale, 0));
    last.dur = '4n';
  }
  return notes;
}

function makeRhythm(rng: Rng, density: number): boolean[] {
  const r = Array.from({ length: 16 }, (_, i) => {
    if (i === 0) return true;
    if (i % 4 === 0) return rng() < density + 0.25;
    if (i % 2 === 0) return rng() < density * 0.7;
    return rng() < density * 0.25;
  });
  return r;
}

export const ROOTS: Record<string, number> = { C: 48, D: 50, E: 52, F: 53, G: 55, A: 57, Bb: 58 };
