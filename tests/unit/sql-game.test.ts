import { describe, it, expect, beforeAll } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { bootDb, newUid, rpc, asUser } from './pg-harness';

const mcq = (prompt = '¿Cuál es la capital de Antioquia?') => ({
  kind: 'mcq',
  prompt,
  category: 'colombia',
  difficulty: 'facil',
  time_limit_s: 20,
  options: [
    { id: 'a', label: 'Medellín' },
    { id: 'b', label: 'Cali' },
    { id: 'c', label: 'Pereira' },
    { id: 'd', label: 'Bogotá' },
  ],
  key: { correct: ['a'], explanation: 'Medellín es la capital de Antioquia.' },
});

async function setupRoom(db: PGlite, mode = 'individual', players = 3) {
  const host = newUid();
  const room = await rpc<any>(db, host, 'host_create_room', ['Prueba', mode, 'parranda', '{}', ['calentando', 'colombia']]);
  const ps: { uid: string; info: any }[] = [];
  for (let i = 0; i < players; i++) {
    const uid = newUid();
    const info = await rpc<any>(db, uid, 'join_room', [room.code, `Jugador${i + 1}`, 'bunuelo', null], true);
    ps.push({ uid, info });
  }
  return { host, room, ps };
}

describe('Supabase SQL — flujo de juego', () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await bootDb();
  });

  it('un usuario anónimo no puede crear salas', async () => {
    await expect(rpc(db, newUid(), 'host_create_room', ['x', 'individual', 'expres', '{}', ['calentando']], true)).rejects.toThrow(
      /HOST_REQUIRES_ACCOUNT/,
    );
  });

  it('crea sala, une jugadores y crea equipos individuales', async () => {
    const { room, ps } = await setupRoom(db);
    expect(room.code).toMatch(/^[A-Z0-9]{5}$/);
    expect(ps[0].info.team_id).toBeTruthy();
    const teams = await asUser(db, ps[0].uid, 'select * from public.teams where room_id = $1', [room.room_id]);
    expect(teams.length).toBe(3);
  });

  it('rechaza apodos repetidos e inapropiados', async () => {
    const { room } = await setupRoom(db, 'individual', 1);
    await expect(rpc(db, newUid(), 'join_room', [room.code, 'jugador1', 'x', null], true)).rejects.toThrow(/NICK_TAKEN/);
    await expect(rpc(db, newUid(), 'join_room', [room.code, 'idiota', 'x', null], true)).rejects.toThrow(/NAME_NOT_ALLOWED/);
  });

  it('la respuesta correcta no es visible para jugadores ni TV antes de revelar', async () => {
    const { host, room, ps } = await setupRoom(db);
    const gq = await rpc<string>(db, host, 'host_present_question', [room.room_id, null, mcq(), '{}']);
    const keysPlayer = await asUser(db, ps[0].uid, 'select * from public.game_question_keys where game_question_id = $1', [gq]);
    expect(keysPlayer.length).toBe(0);
    const tv = newUid();
    await rpc(db, tv, 'join_as_tv', [room.code], true);
    const keysTv = await asUser(db, tv, 'select * from public.game_question_keys', []);
    expect(keysTv.length).toBe(0);
    const gqRow = await asUser<any>(db, ps[0].uid, 'select * from public.game_questions where id = $1', [gq]);
    expect(gqRow[0].reveal).toBeNull();
    expect(JSON.stringify(gqRow[0])).not.toContain('explanation');
    const bank = await asUser(db, ps[0].uid, 'select * from public.questions', []);
    expect(bank.length).toBe(0);
    const keysHost = await asUser(db, host, 'select * from public.game_question_keys where game_question_id = $1', [gq]);
    expect(keysHost.length).toBe(1);
  });

  it('otra sala no es visible para un jugador ajeno', async () => {
    const a = await setupRoom(db, 'individual', 1);
    const b = await setupRoom(db, 'individual', 1);
    const rows = await asUser(db, a.ps[0].uid, 'select id from public.game_rooms where id = $1', [b.room.room_id]);
    expect(rows.length).toBe(0);
  });

  it('puntúa en el servidor: correcta + bono, incorrecta cero, duplicados rechazados', async () => {
    const { host, room, ps } = await setupRoom(db);
    const gq = await rpc<string>(db, host, 'host_present_question', [room.room_id, null, mcq(), '{}']);
    await rpc(db, host, 'host_open_question', [room.room_id]);
    await rpc(db, ps[0].uid, 'submit_answer', [gq, { option: 'a' }], true);
    await rpc(db, ps[1].uid, 'submit_answer', [gq, { option: 'b' }], true);
    // Reenviar la misma respuesta es idempotente; cambiarla no está permitido.
    const dup = await rpc<any>(db, ps[0].uid, 'submit_answer', [gq, { option: 'a' }], true);
    expect(dup.duplicate).toBe(true);
    await expect(rpc(db, ps[0].uid, 'submit_answer', [gq, { option: 'c' }], true)).rejects.toThrow(/ALREADY_ANSWERED/);
    // Un jugador no puede otorgarse puntos.
    await expect(rpc(db, ps[0].uid, 'host_award_points', [room.room_id, ps[0].info.team_id, 5000, 'trampa', null], true)).rejects.toThrow(
      /NOT_HOST/,
    );
    // Ni modificar su equipo directamente.
    await expect(asUser(db, ps[0].uid, 'update public.teams set score = 99999 where id = $1', [ps[0].info.team_id], true)).rejects.toThrow();

    const reveal = await rpc<any>(db, host, 'host_reveal_question', [room.room_id]);
    expect(reveal.correct).toEqual(['a']);
    const teams = await asUser<any>(db, host, 'select id, score, streak from public.teams where room_id = $1', [room.room_id]);
    const t0 = teams.find((t: any) => t.id === ps[0].info.team_id);
    const t1 = teams.find((t: any) => t.id === ps[1].info.team_id);
    expect(t0.score).toBeGreaterThanOrEqual(1000);
    expect(t0.score).toBeLessThanOrEqual(1500);
    expect(t0.streak).toBe(1);
    expect(t1.score).toBe(0);
    // Revelar dos veces no duplica puntos.
    await rpc(db, host, 'host_reveal_question', [room.room_id]);
    const again = await asUser<any>(db, host, 'select score from public.teams where id = $1', [ps[0].info.team_id]);
    expect(again[0].score).toBe(t0.score);
    // Ya revelada, la pregunta muestra la explicación.
    const pub = await asUser<any>(db, ps[2].uid, 'select reveal from public.game_questions where id = $1', [gq]);
    expect(pub[0].reveal.explanation).toContain('Medellín');
    // No se puede responder tras revelar.
    await expect(rpc(db, ps[2].uid, 'submit_answer', [gq, { option: 'a' }], true)).rejects.toThrow(/QUESTION_NOT_ACTIVE/);
  });

  it('modo sin bono de velocidad da exactamente 1000', async () => {
    const host = newUid();
    const room = await rpc<any>(db, host, 'host_create_room', ['Sin bono', 'individual', 'expres', { speed_bonus: false }, ['calentando']]);
    const uid = newUid();
    const info = await rpc<any>(db, uid, 'join_room', [room.code, 'Pensador', 'tamal', null], true);
    const gq = await rpc<string>(db, host, 'host_present_question', [room.room_id, null, mcq(), '{}']);
    await rpc(db, host, 'host_open_question', [room.room_id]);
    await rpc(db, uid, 'submit_answer', [gq, { option: 'a' }], true);
    await rpc(db, host, 'host_reveal_question', [room.room_id]);
    const t = await asUser<any>(db, host, 'select score from public.teams where id = $1', [info.team_id]);
    expect(t[0].score).toBe(1000);
  });

  it('solo el capitán confirma en equipos de varios dispositivos', async () => {
    const host = newUid();
    const room = await rpc<any>(db, host, 'host_create_room', ['Equipos', 'amigos', 'expres', '{}', ['calentando']]);
    const cap = newUid();
    const mate = newUid();
    const ci = await rpc<any>(db, cap, 'join_room', [room.code, 'Capi', 'arepa', 'adulto'], true);
    await rpc(db, mate, 'join_room', [room.code, 'Mate', 'tamal', 'nino'], true);
    const team = await rpc<string>(db, cap, 'create_team', [ci.room_id, 'Los Rápidos', '#e2363f', 'arepa', 'zap'], true);
    await rpc(db, mate, 'join_team', [team], true);
    const gq = await rpc<string>(db, host, 'host_present_question', [room.room_id, null, mcq(), '{}']);
    await rpc(db, host, 'host_open_question', [room.room_id]);
    await expect(rpc(db, mate, 'submit_answer', [gq, { option: 'a' }], true)).rejects.toThrow(/NOT_CAPTAIN/);
    await rpc(db, cap, 'submit_answer', [gq, { option: 'a' }], true);
    // El compañero puede ver la respuesta de su equipo.
    const seen = await asUser(db, mate, 'select * from public.submissions where game_question_id = $1', [gq]);
    expect(seen.length).toBe(1);
  });

  it('comodines: mitad elimina dos incorrectas, doble duplica', async () => {
    const { host, room, ps } = await setupRoom(db, 'individual', 2);
    const gq = await rpc<string>(db, host, 'host_present_question', [room.room_id, null, mcq(), '{}']);
    await rpc(db, host, 'host_open_question', [room.room_id]);
    const half = await rpc<any>(db, ps[0].uid, 'use_powerup', [gq, 'mitad'], true);
    expect(half.removed.length).toBe(2);
    expect(half.removed).not.toContain('a');
    await expect(rpc(db, ps[0].uid, 'use_powerup', [gq, 'mitad'], true)).rejects.toThrow(/NO_USES_LEFT|ALREADY_USED/);
    await rpc(db, ps[1].uid, 'use_powerup', [gq, 'doble'], true);
    await rpc(db, ps[0].uid, 'submit_answer', [gq, { option: 'a' }], true);
    await rpc(db, ps[1].uid, 'submit_answer', [gq, { option: 'a' }], true);
    await rpc(db, host, 'host_reveal_question', [room.room_id]);
    const t = await asUser<any>(db, host, 'select id, score from public.teams where room_id = $1', [room.room_id]);
    const s0 = t.find((x: any) => x.id === ps[0].info.team_id).score;
    const s1 = t.find((x: any) => x.id === ps[1].info.team_id).score;
    expect(s1).toBeGreaterThanOrEqual(2000);
    expect(s0).toBeLessThan(1501);
  });

  it('eventos: buñuelo dorado duplica y lluvia suma 500', async () => {
    const { host, room, ps } = await setupRoom(db, 'individual', 1);
    await rpc(db, host, 'host_set_phase', [room.room_id, 'LEADERBOARD', null]);
    await rpc(db, host, 'host_trigger_event', [room.room_id, 'dorado', '{}', true]);
    await rpc(db, host, 'host_trigger_event', [room.room_id, 'lluvia', '{}', true]);
    const st = await asUser<any>(db, host, 'select phase, armed_events from public.game_rooms where id = $1', [room.room_id]);
    expect(st[0].phase).toBe('SPECIAL_EVENT');
    expect(st[0].armed_events.length).toBe(2);
    const gq = await rpc<string>(db, host, 'host_present_question', [room.room_id, null, mcq(), '{}']);
    await rpc(db, host, 'host_open_question', [room.room_id]);
    await rpc(db, ps[0].uid, 'submit_answer', [gq, { option: 'a' }], true);
    await rpc(db, host, 'host_reveal_question', [room.room_id]);
    const t = await asUser<any>(db, host, 'select score from public.teams where id = $1', [ps[0].info.team_id]);
    expect(t[0].score).toBeGreaterThanOrEqual(2500);
    const after = await asUser<any>(db, host, 'select armed_events from public.game_rooms where id = $1', [room.room_id]);
    expect(after[0].armed_events).toEqual([]);
  });

  it('aproximación: el más cercano gana 1000, luego 600 y 300', async () => {
    const { host, room, ps } = await setupRoom(db, 'individual', 3);
    const gq = await rpc<string>(db, host, 'host_present_question', [
      room.room_id,
      null,
      { kind: 'number', prompt: '¿Cuántos metros mide...?', category: 'aproximacion', key: { value: 100, unit: 'm' } },
      '{}',
    ]);
    await rpc(db, host, 'host_open_question', [room.room_id]);
    await rpc(db, ps[0].uid, 'submit_answer', [gq, { value: 98 }], true);
    await rpc(db, ps[1].uid, 'submit_answer', [gq, { value: 150 }], true);
    await rpc(db, ps[2].uid, 'submit_answer', [gq, { value: 10 }], true);
    await rpc(db, host, 'host_reveal_question', [room.room_id]);
    const t = await asUser<any>(db, host, 'select id, score from public.teams where room_id = $1', [room.room_id]);
    const by = (i: number) => t.find((x: any) => x.id === ps[i].info.team_id).score;
    expect(by(0)).toBe(1000);
    expect(by(1)).toBe(600);
    expect(by(2)).toBe(300);
  });

  it('texto abierto tolera tildes y artículos', async () => {
    const { host, room, ps } = await setupRoom(db, 'individual', 2);
    const gq = await rpc<string>(db, host, 'host_present_question', [
      room.room_id,
      null,
      { kind: 'text', prompt: 'Película: 🦁👑', category: 'emoji', key: { accepted: ['El Rey León', 'Rey Leon'] } },
      '{}',
    ]);
    await rpc(db, host, 'host_open_question', [room.room_id]);
    await rpc(db, ps[0].uid, 'submit_answer', [gq, { text: 'el rey leon' }], true);
    await rpc(db, ps[1].uid, 'submit_answer', [gq, { text: 'Toy Story' }], true);
    const rev = await rpc<any>(db, host, 'host_reveal_question', [room.room_id]);
    const r0 = rev.results.find((r: any) => r.team_id === ps[0].info.team_id);
    const r1 = rev.results.find((r: any) => r.team_id === ps[1].info.team_id);
    expect(r0.correct).toBe(true);
    expect(r1.correct).toBe(false);
  });

  it('conocimiento mutuo: coincidencias dentro del equipo', async () => {
    const host = newUid();
    const room = await rpc<any>(db, host, 'host_create_room', ['Parejas', 'parejas', 'expres', '{}', ['conocemos']]);
    const a = newUid();
    const b = newUid();
    const ai = await rpc<any>(db, a, 'join_room', [room.code, 'Mamá', 'natilla', 'adulto'], true);
    const bi = await rpc<any>(db, b, 'join_room', [room.code, 'Hija', 'velita', 'nino'], true);
    const team = await rpc<string>(db, a, 'create_team', [room.room_id, 'Dúo dinámico', '#ec4899', 'natilla', 'heart'], true);
    await rpc(db, b, 'join_team', [team], true);
    const gq = await rpc<string>(db, host, 'host_present_question', [
      room.room_id,
      null,
      { kind: 'mutual', scope: 'participant', prompt: '¿Quién tarda más en arreglarse?', media: { subtype: 'who' }, key: {} },
      '{}',
    ]);
    await rpc(db, host, 'host_open_question', [room.room_id]);
    await rpc(db, a, 'submit_answer', [gq, { option: bi.participant_id }], true);
    // Antes de revelar, B no puede ver lo que respondió A.
    const peek = await asUser(db, b, 'select * from public.submissions where game_question_id = $1', [gq]);
    expect(peek.length).toBe(0);
    await rpc(db, b, 'submit_answer', [gq, { option: bi.participant_id }], true);
    await rpc(db, host, 'host_reveal_question', [room.room_id]);
    const t = await asUser<any>(db, host, 'select score from public.teams where id = $1', [team]);
    expect(t[0].score).toBe(1000);
    void ai;
  });

  it('reflejos: puntos por niveles y salida en falso = 0', async () => {
    const { host, room, ps } = await setupRoom(db, 'individual', 3);
    const gq = await rpc<string>(db, host, 'host_present_question', [
      room.room_id,
      null,
      { kind: 'reflex', prompt: '¡Toca el buñuelo dorado!', category: 'reflejos', key: { variant: 'golden' } },
      '{}',
    ]);
    await rpc(db, host, 'host_open_question', [room.room_id]);
    await rpc(db, ps[0].uid, 'submit_answer', [gq, { ms: 380 }], true);
    await rpc(db, ps[1].uid, 'submit_answer', [gq, { ms: 395 }], true);
    await rpc(db, ps[2].uid, 'submit_answer', [gq, { ms: 300, false_start: true }], true);
    await rpc(db, host, 'host_reveal_question', [room.room_id]);
    const t = await asUser<any>(db, host, 'select id, score from public.teams where room_id = $1', [room.room_id]);
    const by = (i: number) => t.find((x: any) => x.id === ps[i].info.team_id).score;
    // 15 ms de diferencia no cambian el premio.
    expect(by(0)).toBe(by(1));
    expect(by(2)).toBe(0);
  });

  it('apuesta final: máximo 50 %, oculta y se suma o resta', async () => {
    const { host, room, ps } = await setupRoom(db, 'individual', 2);
    await rpc(db, host, 'host_award_points', [room.room_id, ps[0].info.team_id, 2000, 'reto', 'k1']);
    await rpc(db, host, 'host_award_points', [room.room_id, ps[1].info.team_id, 2000, 'reto', 'k2']);
    // Idempotencia de puntos manuales.
    expect(await rpc(db, host, 'host_award_points', [room.room_id, ps[1].info.team_id, 2000, 'reto', 'k2'])).toBe(false);
    await rpc(db, host, 'host_set_phase', [room.room_id, 'FINAL_BET', null]);
    await expect(rpc(db, ps[0].uid, 'place_bet', [room.room_id, 1500], true)).rejects.toThrow(/INVALID_BET/);
    await rpc(db, ps[0].uid, 'place_bet', [room.room_id, 1000], true);
    await rpc(db, ps[1].uid, 'place_bet', [room.room_id, 800], true);
    const peek = await asUser(db, ps[1].uid, 'select * from public.final_bets where room_id = $1', [room.room_id]);
    expect(peek.length).toBe(1); // solo la propia
    const gq = await rpc<string>(db, host, 'host_present_question', [room.room_id, null, mcq('Pregunta final'), { special: 'final' }]);
    await rpc(db, host, 'host_open_question', [room.room_id]);
    await rpc(db, ps[0].uid, 'submit_answer', [gq, { option: 'a' }], true);
    await rpc(db, ps[1].uid, 'submit_answer', [gq, { option: 'd' }], true);
    await rpc(db, host, 'host_reveal_question', [room.room_id]);
    const t = await asUser<any>(db, host, 'select id, score from public.teams where room_id = $1', [room.room_id]);
    expect(t.find((x: any) => x.id === ps[0].info.team_id).score).toBe(3000);
    expect(t.find((x: any) => x.id === ps[1].info.team_id).score).toBe(1200);
    const all = await asUser(db, ps[1].uid, 'select * from public.final_bets where room_id = $1', [room.room_id]);
    expect(all.length).toBe(2); // reveladas
    await rpc(db, host, 'host_set_phase', [room.room_id, 'GAME_OVER', null]);
    const ach = await asUser<any>(db, ps[0].uid, 'select award_key, team_id from public.achievements where room_id = $1', [room.room_id]);
    expect(ach.find((a: any) => a.award_key === 'bunuelo_legendario').team_id).toBe(ps[0].info.team_id);
  });

  it('pausa congela el temporizador y reanudar lo restaura', async () => {
    const { host, room } = await setupRoom(db, 'individual', 1);
    await rpc(db, host, 'host_present_question', [room.room_id, null, mcq(), '{}']);
    await rpc(db, host, 'host_open_question', [room.room_id]);
    await rpc(db, host, 'host_pause', [room.room_id]);
    let st = await asUser<any>(db, host, 'select paused, paused_remaining_ms from public.game_rooms where id = $1', [room.room_id]);
    expect(st[0].paused).toBe(true);
    expect(st[0].paused_remaining_ms).toBeGreaterThan(15000);
    await rpc(db, host, 'host_resume', [room.room_id]);
    st = await asUser<any>(db, host, 'select paused, phase_deadline from public.game_rooms where id = $1', [room.room_id]);
    expect(st[0].paused).toBe(false);
    expect(st[0].phase_deadline).toBeTruthy();
  });

  it('control de concurrencia por versión', async () => {
    const { host, room } = await setupRoom(db, 'individual', 1);
    const v = await asUser<any>(db, host, 'select version from public.game_rooms where id = $1', [room.room_id]);
    await rpc(db, host, 'host_set_phase', [room.room_id, 'TEAM_SELECTION', v[0].version]);
    await expect(rpc(db, host, 'host_set_phase', [room.room_id, 'LEADERBOARD', v[0].version])).rejects.toThrow(/VERSION_CONFLICT/);
  });

  it('reparto aleatorio multigeneracional', async () => {
    const host = newUid();
    const room = await rpc<any>(db, host, 'host_create_room', ['Mezcla', 'multigeneracional', 'expres', '{}', ['calentando']]);
    const gens = ['nino', 'nino', 'adulto', 'adulto', 'joven', 'adulto'];
    for (let i = 0; i < gens.length; i++) await rpc(db, newUid(), 'join_room', [room.code, `P${i}x`, 'arepa', gens[i]], true);
    const n = await rpc<number>(db, host, 'host_shuffle_teams', [room.room_id, 2, true]);
    expect(n).toBe(3);
    const mix = await asUser<any>(
      db,
      host,
      `select tm.team_id, array_agg(p.generation order by p.generation) g, bool_or(tm.is_captain) cap
       from public.team_members tm join public.participants p on p.id = tm.participant_id
       where tm.room_id = $1 group by tm.team_id`,
      [room.room_id],
    );
    expect(mix.length).toBe(3);
    for (const m of mix) {
      expect(m.cap).toBe(true);
      expect(m.g.includes('adulto')).toBe(true);
    }
  });
});
