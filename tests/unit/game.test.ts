import { describe, expect, it } from 'vitest';
import { approximationPoints, bankToCustom, maxBet, mutualPoints, soloMutualPoints, rankTeams, reflexPoints, speedBonus, streakBonus, textMatches } from '../../src/game/scoring';
import { difficultyPlan, pickNext } from '../../src/game/selector';
import { generate } from '../../src/game/generators';
import { ROUNDS, roundDef, PRESETS } from '../../src/game/rounds';
import { BANK } from '../../src/content/bank/index';
import { mulberry32 } from '../../src/lib/rng';
import { nameAllowed, validateNickname } from '../../src/lib/names';
import { composeMelody, noteToMidi, SCALES } from '../../src/audio/theory';

describe('puntuación (espejo del servidor)', () => {
  it('bono de velocidad va de 500 a 0', () => {
    expect(speedBonus(0, 20)).toBe(500);
    expect(speedBonus(10000, 20)).toBe(250);
    expect(speedBonus(25000, 20)).toBe(0);
  });
  it('aproximación premia 1000/600/300', () => {
    const p = approximationPoints(100, [
      { id: 'a', value: 98 },
      { id: 'b', value: 120 },
      { id: 'c', value: 10 },
      { id: 'd', value: 500 },
    ]);
    expect(p.a).toBe(1000);
    expect(p.b).toBe(600);
    expect(p.c).toBe(300);
    expect(p.d ?? 0).toBe(0);
  });
  it('reflejos por niveles y salida en falso', () => {
    expect(reflexPoints(400)).toBe(1000);
    expect(reflexPoints(650)).toBe(800);
    expect(reflexPoints(400, true)).toBe(0);
    expect(reflexPoints(50)).toBe(0);
  });
  it('conocimiento mutuo y racha', () => {
    expect(mutualPoints(['x', 'x', 'x'])).toBe(1000);
    expect(mutualPoints(['x', 'y', 'z'])).toBe(0);
    // Equipo de una persona: acierta si coincide con lo más votado de la sala.
    expect(soloMutualPoints('a', ['a', 'a', 'b'])).toBe(1000);
    expect(soloMutualPoints('b', ['a', 'a', 'b'])).toBe(0);
    expect(soloMutualPoints('b', ['a', 'b'])).toBe(1000);
    expect(streakBonus(3)).toBe(250);
    expect(streakBonus(4)).toBe(0);
  });
  it('apuesta máxima 50 % y nunca negativa', () => {
    expect(maxBet(3001)).toBe(1500);
    expect(maxBet(-200)).toBe(0);
  });
  it('texto abierto tolera tildes, artículos y mayúsculas', () => {
    expect(textMatches('el rey leon', ['El Rey León'])).toBe(true);
    expect(textMatches('SHREK', ['Shrek'])).toBe(true);
    expect(textMatches('Nemo', ['Shrek'])).toBe(false);
  });
  it('clasificación con empates', () => {
    const r = rankTeams([
      { id: 'a', score: 10 },
      { id: 'b', score: 30 },
      { id: 'c', score: 30 },
    ]);
    expect(r.map((x) => x.rank)).toEqual([1, 1, 3]);
  });
});

describe('selección de preguntas', () => {
  it('plan de dificultad respeta la mezcla y va de fácil a difícil', () => {
    const plan = difficultyPlan(20);
    expect(plan.filter((d) => d === 'facil').length).toBe(3);
    expect(plan.filter((d) => d === 'media').length).toBe(7);
    expect(plan[0]).toBe('facil');
    expect(plan[19]).toBe('experta');
  });

  it('cada ronda encuentra preguntas en el banco sin repetir', () => {
    for (const r of ROUNDS) {
      const used = new Set<string>();
      for (let i = 0; i < 6; i++) {
        const pick = pickNext({ round: r, indexInRound: i, plannedInRound: 6, usedIds: used, bank: BANK, individual: false, hasPhones: true });
        expect(pick.type, `${r.key} #${i}`).not.toBe('none');
        if (pick.type === 'bank') {
          expect(used.has(pick.question.id)).toBe(false);
          used.add(pick.question.id);
          if (r.key !== 'final') expect(r.categories).toContain(pick.question.category);
        }
      }
    }
  });

  it('en modo individual no aparecen preguntas "¿quién del equipo…?"', () => {
    const used = new Set<string>();
    for (let i = 0; i < 25; i++) {
      const pick = pickNext({ round: roundDef('conocemos'), indexInRound: i, plannedInRound: 25, usedIds: used, bank: BANK, individual: true, hasPhones: true });
      if (pick.type !== 'bank') break;
      expect((pick.question.answer as any).subtype).toBe('pick');
      used.add(pick.question.id);
    }
  });

  it('las preguntas de mamá e hija solo salen si hay equipos marcados', () => {
    const run = (family: boolean) => {
      const used = new Set<string>();
      const ids: string[] = [];
      for (let i = 0; i < 40; i++) {
        const pick = pickNext({ round: roundDef('conocemos'), indexInRound: i, plannedInRound: 40, usedIds: used, bank: BANK, family, hasPhones: true });
        if (pick.type !== 'bank') break;
        used.add(pick.question.id);
        ids.push(pick.question.id);
      }
      return ids.map((id) => BANK.find((q) => q.id === id)!);
    };
    expect(run(false).some((q) => q.tags?.includes('mama_hija'))).toBe(false);
    expect(run(true).some((q) => q.tags?.includes('mama_hija'))).toBe(true);
  });

  it('la final elige preguntas expertas de opción múltiple', () => {
    const pick = pickNext({ round: roundDef('final'), indexInRound: 0, plannedInRound: 1, usedIds: new Set(), bank: BANK });
    expect(pick.type).toBe('bank');
    if (pick.type === 'bank') {
      expect(pick.question.kind).toBe('mcq');
      expect(pick.question.difficulty).toBe('experta');
    }
  });

  it('los presets referencian rondas existentes', () => {
    const keys = new Set(ROUNDS.map((r) => r.key));
    for (const p of PRESETS) for (const k of p.rounds) expect(keys.has(k), `${p.key}:${k}`).toBe(true);
  });

  it('bankToCustom baraja sin perder la respuesta correcta', () => {
    const q = BANK.find((x) => x.id === 'col-011')!;
    const c = bankToCustom(q, mulberry32(7));
    expect(c.options!.length).toBe(4);
    const correctLabel = q.options!.find((o) => o.correct)!.label;
    expect(c.options!.find((o) => o.id === c.key.correct![0])!.label).toBe(correctLabel);
  });
});

describe('generadores procedurales', () => {
  const gens = ['memory', 'sequence', 'ear', 'rhythm', 'reflex', 'oddone'] as const;
  it('son deterministas con la misma semilla', () => {
    for (const g of gens) expect(JSON.stringify(generate(g, 42, 'media'))).toBe(JSON.stringify(generate(g, 42, 'media')));
  });
  it('la media pública nunca contiene la respuesta', () => {
    for (const g of gens)
      for (const d of ['facil', 'media', 'dificil', 'experta'] as const)
        for (let s = 1; s < 25; s++) {
          const q = generate(g, s * 977, d);
          const pub = JSON.stringify(q.media ?? {});
          expect(pub, `${g}/${d}`).not.toMatch(/"(memory|memoryAfter|sequence|ear)":/);
          expect(q.prompt.length).toBeGreaterThanOrEqual(3);
          if (q.kind === 'mcq') {
            expect(q.key.correct?.length, `${g}/${d}/${s}`).toBe(1);
            const labels = q.options!.map((o) => o.label);
            expect(new Set(labels).size, `${g}/${d}/${s} opciones repetidas`).toBe(labels.length);
            expect(q.options!.some((o) => o.id === q.key.correct![0])).toBe(true);
          }
          if (q.kind === 'sequence') expect(q.key.seq!.length).toBe(q.media!.seqLength);
        }
  });
});

describe('seguridad infantil y música', () => {
  it('filtra apodos inapropiados y acepta apodos normales', () => {
    expect(nameAllowed('Buñuelo Veloz')).toBe(true);
    expect(nameAllowed('idiota')).toBe(false);
    expect(nameAllowed('1d10ta')).toBe(false);
    expect(validateNickname('a')).not.toBeNull();
  });
  it('las melodías terminan en la tónica y usan la escala', () => {
    const notes = composeMelody({ seed: 3, rootMidi: 60, scale: SCALES.major, progression: [0, 4, 5, 3], bars: 8, density: 0.6, octave: 0 });
    expect(notes.length).toBeGreaterThan(8);
    const last = noteToMidi(notes[notes.length - 1].note);
    expect((((last - 60) % 12) + 12) % 12).toBe(0);
    const allowed = new Set(SCALES.major.map((x: number) => x % 12));
    for (const n of notes) expect(allowed.has((((noteToMidi(n.note) - 60) % 12) + 12) % 12), n.note).toBe(true);
  });
});
