// Selección de preguntas: progresión de dificultad, alternancia generacional
// e intercalado de minijuegos procedurales.
import type { BankQuestion, Difficulty, Generation } from './types';
import type { GeneratorId, RoundDef } from './rounds';
import { newSeed } from '../lib/rng';

export const DIFFS: Difficulty[] = ['facil', 'media', 'dificil', 'experta'];
export const DEFAULT_MIX: Record<Difficulty, number> = { facil: 15, media: 35, dificil: 35, experta: 15 };

/** Reparte n preguntas según la mezcla (residuo mayor) y las ordena de fácil a experta. */
export function difficultyPlan(n: number, mix: Record<Difficulty, number> = DEFAULT_MIX): Difficulty[] {
  const total = DIFFS.reduce((s, d) => s + (mix[d] || 0), 0) || 1;
  const raw = DIFFS.map((d) => ((mix[d] || 0) / total) * n);
  const counts = raw.map(Math.floor);
  let rest = n - counts.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (rest <= 0) break;
    counts[i]++;
    rest--;
  }
  const plan: Difficulty[] = [];
  DIFFS.forEach((d, i) => {
    for (let k = 0; k < counts[i]; k++) plan.push(d);
  });
  return plan;
}

export type NextPick =
  | { type: 'bank'; question: BankQuestion }
  | { type: 'generator'; generator: GeneratorId; seed: number; difficulty: Difficulty }
  | { type: 'none' };

export interface PickContext {
  round: RoundDef;
  indexInRound: number;
  plannedInRound: number;
  mix?: Record<Difficulty, number>;
  usedIds: Set<string>;
  bank: BankQuestion[];
  /** Generación objetivo forzada (evento "cambio generacional"). */
  forceGeneration?: Generation;
  lastGeneration?: Generation;
  /** Sin preguntas "¿quién del equipo…?" (modo individual o equipos de una persona). */
  individual?: boolean;
  /** Hay equipos "mamá e hija": se usan (y se prefieren) sus preguntas de conocerse. */
  family?: boolean;
  hasPhones?: boolean;
}

const near = (d: Difficulty) => {
  const i = DIFFS.indexOf(d);
  return [d, DIFFS[i + 1], DIFFS[i - 1], DIFFS[i + 2], DIFFS[i - 2], DIFFS[i + 3], DIFFS[i - 3]].filter(Boolean) as Difficulty[];
};

export function pickNext(ctx: PickContext): NextPick {
  const { round, indexInRound } = ctx;
  const plan = difficultyPlan(Math.max(ctx.plannedInRound, indexInRound + 1), ctx.mix);
  const target = plan[Math.min(indexInRound, plan.length - 1)] ?? 'media';
  const gens = (round.generators ?? []).filter((g) => ctx.hasPhones !== false || !['reflex', 'oddone', 'sequence'].includes(g));

  if (round.key === 'final') {
    // La final usa preguntas expertas de cualquier categoría de conocimiento.
    const pool = ctx.bank.filter((q) => q.kind === 'mcq' && q.pool !== 'practice' && !ctx.usedIds.has(q.id) && round.categories.includes(q.category));
    const expert = pool.filter((q) => q.difficulty === 'experta');
    const q = randomOf(expert.length ? expert : pool.filter((x) => x.difficulty === 'dificil'));
    return q ? { type: 'bank', question: q } : { type: 'none' };
  }

  if (gens.length && (round.onlyGenerators || (round.extraEvery && (indexInRound + 1) % round.extraEvery === 0))) {
    const generator = gens[indexInRound % gens.length];
    return { type: 'generator', generator, seed: newSeed(), difficulty: target };
  }
  if (round.onlyGenerators) return { type: 'none' };

  let pool = ctx.bank.filter(
    (q) =>
      q.pool !== 'practice' &&
      round.categories.includes(q.category) &&
      (!round.kinds || round.kinds.includes(q.kind)) &&
      !ctx.usedIds.has(q.id),
  );
  if (round.key === 'conocemos' && ctx.individual) {
    pool = pool.filter((q) => (q.answer as any)?.subtype !== 'who');
  }
  const isFamilyQ = (q: BankQuestion) => !!q.tags?.includes('mama_hija');
  if (!ctx.family) pool = pool.filter((q) => !isFamilyQ(q));
  else if (round.key === 'conocemos' && Math.random() < 0.6) {
    const fam = pool.filter(isFamilyQ);
    if (fam.length) pool = fam;
  }

  let wantGen: Generation | undefined = ctx.forceGeneration;
  if (!wantGen && round.alternateGenerations) {
    wantGen = ctx.lastGeneration === 'adultos' ? 'jovenes' : 'adultos';
  }
  if (wantGen) {
    const genPool = pool.filter((q) => matchesGeneration(q.generation, wantGen!));
    if (genPool.length) pool = genPool;
  }

  for (const d of near(target)) {
    const candidates = pool.filter((q) => q.difficulty === d);
    if (candidates.length) return { type: 'bank', question: randomOf(candidates)! };
  }
  return { type: 'none' };
}

export function matchesGeneration(qGen: Generation, want: Generation) {
  if (want === 'adultos') return qGen === 'adultos';
  return qGen === 'jovenes' || qGen === 'ninos';
}

export function oppositeGeneration(g?: Generation): Generation {
  return g === 'adultos' ? 'jovenes' : 'adultos';
}

function randomOf<T>(arr: T[]): T | undefined {
  return arr.length ? arr[Math.floor(Math.random() * arr.length)] : undefined;
}
