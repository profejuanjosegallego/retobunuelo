// Constructores compactos para escribir el banco de preguntas.
import type { BankQuestion, CategoryId, Difficulty, Generation } from '../../game/types';

export type D = 'f' | 'm' | 'd' | 'e';
export type G = 't' | 'a' | 'j' | 'n';

const DIFF: Record<D, Difficulty> = { f: 'facil', m: 'media', d: 'dificil', e: 'experta' };
const TIME: Record<D, number> = { f: 20, m: 25, d: 30, e: 35 };
const GEN: Record<G, Generation> = { t: 'todas', a: 'adultos', j: 'jovenes', n: 'ninos' };
const AGES: Record<G, [number, number]> = { t: [8, 99], a: [25, 99], j: [12, 35], n: [6, 14] };

const pad = (n: number) => String(n).padStart(3, '0');

function base(cat: CategoryId, id: string, d: D, g: G, prompt: string, explanation: string, source: string) {
  return {
    id,
    category: cat,
    difficulty: DIFF[d],
    prompt,
    explanation,
    time_limit_s: TIME[d],
    generation: GEN[g],
    age_min: AGES[g][0],
    age_max: AGES[g][1],
    source,
    pool: 'main' as const,
  };
}

/** [dificultad, enunciado, correcta, incorrecta1, incorrecta2, incorrecta3, explicación, generación?, media?] */
export type McRow = [D, string, string, string, string, string, string, G?, Record<string, unknown>?];

export function mcq(cat: CategoryId, prefix: string, source: string, rows: McRow[], start = 1): BankQuestion[] {
  return rows.map(([d, prompt, ok, w1, w2, w3, explanation, g = 't', media], i) => ({
    ...base(cat, `${prefix}-${pad(start + i)}`, d, g, prompt, explanation, source),
    kind: 'mcq',
    options: [{ label: ok, correct: true }, { label: w1 }, { label: w2 }, { label: w3 }],
    media: media ?? {},
  }));
}

/** [dificultad, enunciado, respuestas aceptadas, explicación, generación?, media?] */
export type TextRow = [D, string, string[], string, G?, Record<string, unknown>?];

export function text(cat: CategoryId, prefix: string, source: string, rows: TextRow[], start = 1): BankQuestion[] {
  return rows.map(([d, prompt, accepted, explanation, g = 't', media], i) => ({
    ...base(cat, `${prefix}-${pad(start + i)}`, d, g, prompt, explanation, source),
    kind: 'text',
    time_limit_s: TIME[d] + 10,
    answer: { accepted },
    media: media ?? {},
  }));
}

/** [dificultad, enunciado, valor, unidad, explicación, generación?] */
export type NumRow = [D, string, number, string, string, G?];

export function num(prefix: string, source: string, rows: NumRow[]): BankQuestion[] {
  return rows.map(([d, prompt, value, unit, explanation, g = 't'], i) => ({
    ...base('aproximacion', `${prefix}-${pad(i + 1)}`, d, g, prompt, explanation, source),
    kind: 'number',
    time_limit_s: 30,
    answer: { value, unit },
    media: { unit },
  }));
}

/** Quién del equipo… (subtype who) o elección compartida (subtype pick). */
export function mutualWho(prefix: string, prompts: string[], start = 1): BankQuestion[] {
  return prompts.map((p, i) => ({
    ...base('mutuo', `${prefix}-${pad(start + i)}`, i % 3 === 0 ? 'm' : 'f', 't', `¿Quién del equipo es más probable que ${p}?`, 'Gana quien piensa igual que sus compañeros.', 'Pregunta de opinión: no hay respuesta única.'),
    kind: 'mutual',
    time_limit_s: 20,
    answer: { subtype: 'who' },
    media: {},
  }));
}

export type PickRow = [string, string, [string, string, string, string]];

export function mutualPick(prefix: string, rows: PickRow[], start = 1): BankQuestion[] {
  return rows.map(([prompt, majority, opts], i) => ({
    ...base('mutuo', `${prefix}-${pad(start + i)}`, i % 3 === 0 ? 'm' : 'f', 't', prompt, 'Gana quien piensa igual que sus compañeros (o que la mayoría).', 'Pregunta de opinión: no hay respuesta única.'),
    kind: 'mutual',
    time_limit_s: 20,
    options: opts.map((label) => ({ label })),
    answer: { subtype: 'pick', majority_prompt: majority },
    media: {},
  }));
}

/** [dificultad, instrucción, palabras secretas?, segundos?] */
export type ChallengeRow = [D, string, string[]?, number?];

export function challenges(prefix: string, rows: ChallengeRow[]): BankQuestion[] {
  return rows.map(([d, prompt, secrets, secs], i) => ({
    ...base('retos', `${prefix}-${pad(i + 1)}`, d, 't', prompt, 'El presentador califica el reto: +300, +600 o +1000.', 'Reto presencial original.'),
    kind: 'challenge',
    time_limit_s: secs ?? 60,
    answer: secrets?.length ? { secrets } : {},
    media: {},
  }));
}
