import { describe, expect, it } from 'vitest';
import { useLocalGame, scoreLocal, publicState } from '../../src/local/localGame';
import { bankToCustom } from '../../src/game/scoring';
import { BANK } from '../../src/content/bank/index';

const g = () => useLocalGame.getState();

describe('modo local de contingencia', () => {
  it('juega una pregunta completa con puntaje, racha y eventos', () => {
    g().newGame({ title: 'Prueba', preset: 'familiar', rounds: ['calentando', 'final'], qpr: 3 });
    g().addTeam({ name: 'Natillas', color: '#f00', avatar: 'bunuelo', emblem: 'star' });
    g().addTeam({ name: 'Buñuelos', color: '#0f0', avatar: 'bunuelo', emblem: 'star' });
    const [a, b] = g().teams;
    g().startRound(g().rounds[0].id);
    expect(g().room!.phase).toBe('ROUND_INTRO');

    g().triggerEvent('dorado');
    expect(g().room!.armed_events.map((e) => e.type)).toContain('dorado');

    const q = BANK.find((x) => x.id === 'gen-001')!;
    g().present(bankToCustom(q), q.id);
    expect(g().room!.phase).toBe('QUESTION_PREVIEW');
    // La TV nunca recibe las claves.
    expect(Object.keys(publicState(g()).keys).length).toBe(0);
    g().open();
    expect(g().room!.armed_events.length).toBe(0);
    g().mark(a.id, { correct: true });
    g().mark(b.id, { correct: false });
    g().close();
    g().reveal();
    const ta = g().teams.find((t) => t.id === a.id)!;
    const tb = g().teams.find((t) => t.id === b.id)!;
    expect(ta.score).toBe(2000); // 1000 × 2 por buñuelo dorado
    expect(tb.score).toBe(0);
    expect(ta.streak).toBe(1);
    // Revelar dos veces no vuelve a sumar.
    g().reveal();
    expect(g().teams.find((t) => t.id === a.id)!.score).toBe(2000);
  });

  it('aproximación y apuesta final', () => {
    g().newGame({ title: 'Final', preset: 'familiar', rounds: ['final'], qpr: 1 });
    g().addTeam({ name: 'A', color: '#f00', avatar: 'bunuelo', emblem: 'star' });
    g().addTeam({ name: 'B', color: '#0f0', avatar: 'bunuelo', emblem: 'star' });
    const [a, b] = g().teams;
    g().award(a.id, 2000, 'test');
    g().award(b.id, 1000, 'test');
    g().startRound(g().rounds[0].id);
    g().setPhase('FINAL_BET');
    g().setBet(a.id, 1000);
    g().setBet(b.id, 500);
    const fq = BANK.find((x) => x.id === 'gen-050')!;
    g().present(bankToCustom(fq), fq.id, 'final');
    g().open();
    g().mark(a.id, { correct: false });
    g().mark(b.id, { correct: true });
    g().close();
    g().reveal();
    expect(g().teams.find((t) => t.id === a.id)!.score).toBe(1000);
    expect(g().teams.find((t) => t.id === b.id)!.score).toBe(1500);
  });

  it('scoreLocal calcula aproximaciones por cercanía', () => {
    const s = g();
    const q = { ...s.questions[0], kind: 'number' as const, special: null, modifiers: [] };
    const res = scoreLocal({ ...s, marks: { [s.teams[0].id]: { value: 100 }, [s.teams[1].id]: { value: 300 } } }, q, { value: 110 });
    expect(res.results.find((r) => r.team_id === s.teams[0].id)!.points).toBe(1000);
    expect(res.results.find((r) => r.team_id === s.teams[1].id)!.points).toBe(600);
  });
});
