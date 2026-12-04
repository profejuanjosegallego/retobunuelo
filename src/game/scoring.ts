// Reglas de puntuación en TypeScript. El modo en línea puntúa en Supabase
// (host_reveal_question); estas funciones replican las mismas reglas para el
// modo local sin conexión y el modo práctica, y se prueban con Vitest.
import type { BankQuestion, CustomQuestion, PublicOption } from './types';
import { shuffle, type Rng } from '../lib/rng';

export const BASE_POINTS = 1000;
export const MAX_SPEED_BONUS = 500;

export function speedBonus(elapsedMs: number, limitS: number): number {
  const limit = Math.max(1000, limitS * 1000);
  return Math.max(0, Math.round(MAX_SPEED_BONUS * (1 - elapsedMs / limit)));
}

export function normalize(t: string): string {
  const map: Record<string, string> = { á: 'a', à: 'a', ä: 'a', â: 'a', ã: 'a', é: 'e', è: 'e', ë: 'e', ê: 'e', í: 'i', ì: 'i', ï: 'i', î: 'i', ó: 'o', ò: 'o', ö: 'o', ô: 'o', õ: 'o', ú: 'u', ù: 'u', ü: 'u', û: 'u', ñ: 'n', ç: 'c' };
  return (t || '')
    .toLowerCase()
    .replace(/[áàäâãéèëêíìïîóòöôõúùüûñç]/g, (c) => map[c] ?? c)
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(el|la|los|las|un|una|the) /, '');
}

export function textMatches(answer: string, accepted: string[]): boolean {
  const na = normalize(answer);
  if (!na) return false;
  return accepted.some((a) => {
    const nacc = normalize(a);
    if (!nacc) return false;
    if (na === nacc || na.replace(/ /g, '') === nacc.replace(/ /g, '')) return true;
    return nacc.length >= 4 && na.includes(nacc) && na.length <= nacc.length + 14;
  });
}

/** Puntos de aproximación: 1000 / 600 / 300 por cercanía, +500 si es exacto (empates comparten puesto). */
export function approximationPoints(target: number, guesses: { id: string; value: number }[]) {
  const dists = guesses.map((g) => ({ id: g.id, dist: Math.abs(g.value - target) }));
  const unique = [...new Set(dists.map((d) => d.dist))].sort((a, b) => a - b);
  const table = [1000, 600, 300];
  return Object.fromEntries(
    dists.map((d) => {
      const rank = unique.indexOf(d.dist);
      return [d.id, (table[rank] ?? 0) + (d.dist === 0 ? 500 : 0)];
    }),
  ) as Record<string, number>;
}

export function reflexPoints(ms: number, falseStart = false, ok = true): number {
  if (falseStart || !ok || ms < 120) return 0;
  if (ms <= 450) return 1000;
  if (ms <= 700) return 800;
  if (ms <= 1000) return 600;
  if (ms <= 1500) return 400;
  if (ms <= 3000) return 200;
  return 100;
}

/** Coincidencias en conocimiento mutuo: 1000 · (mayor acuerdo − 1) / (respuestas − 1). */
export function mutualPoints(answers: string[]): number {
  if (answers.length < 2) return 0;
  const counts = answers.reduce<Record<string, number>>((acc, a) => ((acc[a] = (acc[a] || 0) + 1), acc), {});
  const mx = Math.max(...Object.values(counts));
  return mx >= 2 ? Math.round((1000 * (mx - 1)) / (answers.length - 1)) : 0;
}

/**
 * Equipo de una persona en una pregunta de elección de "nos conocemos": no puede coincidir
 * consigo mismo, así que gana 1000 si eligió una de las opciones más votadas de toda la sala.
 * Espejo de host_reveal_question (migración 0008).
 */
export function soloMutualPoints(answer: string, roomAnswers: string[]): number {
  const counts = roomAnswers.reduce<Record<string, number>>((acc, a) => ((acc[a] = (acc[a] || 0) + 1), acc), {});
  const mx = Math.max(0, ...Object.values(counts));
  return mx > 0 && counts[answer] === mx ? 1000 : 0;
}

export function maxBet(score: number) {
  return Math.max(0, Math.floor(score * 0.5));
}

export function streakBonus(newStreak: number) {
  return newStreak > 0 && newStreak % 3 === 0 ? 250 : 0;
}

/** Convierte una pregunta del banco al formato de juego, barajando opciones. */
export function bankToCustom(q: BankQuestion, rng: Rng = Math.random): CustomQuestion {
  const ids = 'abcdefgh';
  let options: PublicOption[] = [];
  let correct: string[] = [];
  if (q.options?.length) {
    const opts = q.media?.keep_order ? q.options : shuffle(rng, q.options);
    options = opts.map((o, i) => ({ id: ids[i], label: o.label }));
    correct = opts.map((o, i) => (o.correct ? ids[i] : null)).filter(Boolean) as string[];
  }
  return {
    kind: q.kind === 'mutual' ? 'mutual' : q.kind,
    scope: q.kind === 'mutual' ? 'participant' : 'team',
    category: q.category,
    difficulty: q.difficulty,
    prompt: q.prompt,
    options,
    media: { ...(q.media ?? {}) },
    time_limit_s: q.time_limit_s,
    key: { ...(q.answer ?? {}), correct, explanation: q.explanation, source: q.source },
  };
}

export function rankTeams<T extends { id: string; score: number }>(teams: T[]): (T & { rank: number })[] {
  const sorted = [...teams].sort((a, b) => b.score - a.score);
  let rank = 0;
  let prev: number | null = null;
  return sorted.map((t, i) => {
    if (t.score !== prev) rank = i + 1;
    prev = t.score;
    return { ...t, rank };
  });
}
