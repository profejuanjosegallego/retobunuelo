import { describe, expect, it } from 'vitest';
import { BANK, TRIVIA } from '../../src/content/bank/index';
import { PRACTICE } from '../../src/content/practice';
import { nameAllowed } from '../../src/lib/names';

const count = (cat: string) => BANK.filter((q) => q.category === cat).length;

describe('banco de preguntas', () => {
  it('cumple la distribución mínima por categoría', () => {
    const min: Record<string, number> = {
      general: 50,
      colombia: 40,
      navidad: 35,
      nostalgia: 40,
      juvenil: 45,
      kpop: 35,
      videojuegos: 40,
      logica: 50,
      peliculas: 30,
      ciencia: 20,
      emoji: 20,
      retos: 40,
      mutuo: 40,
      aproximacion: 30,
    };
    for (const [cat, n] of Object.entries(min)) expect(count(cat), cat).toBeGreaterThanOrEqual(n);
    expect(TRIVIA.length).toBeGreaterThanOrEqual(400);
  });

  it('tiene IDs únicos y válidos, también frente a la práctica', () => {
    const ids = [...BANK, ...PRACTICE].map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]{2,40}$/);
  });

  it('cada pregunta tiene los campos completos', () => {
    for (const q of [...BANK, ...PRACTICE]) {
      expect(q.prompt.length, q.id).toBeGreaterThanOrEqual(3);
      expect(q.prompt.length, q.id).toBeLessThanOrEqual(500);
      expect(q.explanation.length, q.id).toBeGreaterThan(3);
      expect(q.source, q.id).toBeTruthy();
      expect(q.time_limit_s, q.id).toBeGreaterThanOrEqual(5);
      expect(q.age_min, q.id).toBeLessThan(q.age_max);
      if (q.kind === 'mcq') {
        expect(q.options?.length, q.id).toBe(4);
        expect(q.options!.filter((o) => o.correct).length, q.id).toBe(1);
        const labels = q.options!.map((o) => o.label.trim().toLowerCase());
        expect(new Set(labels).size, `${q.id} opciones repetidas`).toBe(4);
      }
      if (q.kind === 'text') expect((q.answer as any)?.accepted?.length, q.id).toBeGreaterThan(0);
      if (q.kind === 'number') expect(typeof (q.answer as any)?.value, q.id).toBe('number');
      if (q.kind === 'mutual') expect(['who', 'pick']).toContain((q.answer as any)?.subtype);
      if (q.kind === 'mutual' && (q.answer as any).subtype === 'pick') {
        expect(q.options?.length, q.id).toBe(4);
        expect((q.answer as any).majority_prompt, q.id).toBeTruthy();
      }
    }
  });

  it('no repite enunciados en una misma categoría', () => {
    const seen = new Set<string>();
    for (const q of TRIVIA.filter((x) => x.category !== 'emoji')) {
      const k = `${q.category}|${q.prompt.toLowerCase()}`;
      expect(seen.has(k), `repetida: ${q.id}`).toBe(false);
      seen.add(k);
    }
  });

  it('la mezcla de dificultad se acerca a 15/35/35/15', () => {
    const n = TRIVIA.length;
    const pct = (d: string) => (100 * TRIVIA.filter((q) => q.difficulty === d).length) / n;
    expect(pct('facil')).toBeGreaterThan(10);
    expect(pct('facil')).toBeLessThan(25);
    expect(pct('media')).toBeGreaterThan(28);
    expect(pct('media')).toBeLessThan(45);
    expect(pct('dificil')).toBeGreaterThan(25);
    expect(pct('dificil')).toBeLessThan(42);
    expect(pct('experta')).toBeGreaterThan(7);
    expect(pct('experta')).toBeLessThan(20);
  });

  it('las palabras secretas de los retos pasan el filtro de lenguaje', () => {
    for (const q of BANK.filter((x) => x.kind === 'challenge')) {
      for (const s of ((q.answer as any)?.secrets ?? []) as string[]) expect(nameAllowed(s), s).toBe(true);
    }
  });

  it('el banco de práctica no se mezcla con el principal', () => {
    expect(PRACTICE.every((q) => q.pool === 'practice')).toBe(true);
    const prompts = new Set(BANK.map((q) => q.prompt));
    expect(PRACTICE.some((q) => prompts.has(q.prompt))).toBe(false);
  });
});
