import { describe, it, expect, beforeAll } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { bootDb, newUid, rpc, asUser } from './pg-harness';
import { generate } from '../../src/game/generators';
import { BANK } from '../../src/content/bank/index';

describe('Supabase SQL — seed, banco y medios exclusivos de la TV', () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await bootDb({ seed: true });
  });

  it('el seed carga todo el banco con sus opciones', async () => {
    const n = await db.query<{ c: number }>('select count(*)::int as c from public.questions');
    expect(n.rows[0].c).toBeGreaterThanOrEqual(BANK.length);
    const bad = await db.query<{ id: string }>(
      `select q.id from public.questions q where q.kind = 'mcq'
       and (select count(*) from public.question_options o where o.question_id = q.id and o.is_correct) <> 1`,
    );
    expect(bad.rows).toEqual([]);
  });

  it('el seed guarda las etiquetas (preguntas de mamá e hija)', async () => {
    const n = await db.query<{ c: number }>("select count(*)::int as c from public.questions where 'mama_hija' = any(tags)");
    expect(n.rows[0].c).toBe(BANK.filter((q) => q.tags?.includes('mama_hija')).length);
    expect(n.rows[0].c).toBeGreaterThan(0);
  });

  it('el seed es idempotente', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    await db.exec(readFileSync(join(process.cwd(), 'supabase', 'seed.sql'), 'utf8'));
    const n = await db.query<{ c: number }>("select count(*)::int as c from public.question_options where question_id = 'gen-001'");
    expect(n.rows[0].c).toBe(4);
  });

  it('equipos de una persona: "nos conocemos" se juega como mayoría', async () => {
    const host = newUid();
    const room = await rpc<any>(db, host, 'host_create_room', ['Solos', 'madres_hijas', 'expres', '{}', ['conocemos']]);
    const a = newUid();
    const b = newUid();
    await rpc(db, a, 'join_room', [room.code, 'Juan', 'natilla', 'adulto'], true);
    await rpc(db, b, 'join_room', [room.code, 'Laura', 'velita', 'adulto'], true);
    await rpc(db, a, 'create_team', [room.room_id, 'Equipo Juan', '#ec4899', 'natilla', 'heart'], true);
    await rpc(db, b, 'create_team', [room.room_id, 'Equipo Laura', '#22c55e', 'velita', 'star'], true);
    // Las preguntas "quién" necesitan compañeros: el servidor las rechaza.
    await expect(rpc(db, host, 'host_present_question', [room.room_id, 'mut-001', null, '{}'])).rejects.toThrow(/NEEDS_PARTNERS/);
    const gq = await rpc<string>(db, host, 'host_present_question', [room.room_id, 'mut-021', null, '{}']);
    const rows = await asUser<any>(db, a, 'select kind, scope from public.game_questions where id = $1', [gq]);
    expect(rows[0]).toMatchObject({ kind: 'majority', scope: 'participant' });
    await rpc(db, host, 'host_open_question', [room.room_id]);
    const opts = (await asUser<any>(db, a, 'select options from public.game_questions where id = $1', [gq]))[0].options;
    await rpc(db, a, 'submit_answer', [gq, { option: opts[0].id }], true);
    await rpc(db, b, 'submit_answer', [gq, { option: opts[0].id }], true);
    await rpc(db, host, 'host_reveal_question', [room.room_id]);
    const scores = await asUser<any>(db, host, 'select score from public.teams where room_id = $1', [room.room_id]);
    expect(scores.map((t: any) => t.score)).toEqual([1000, 1000]);
  });

  it('con un equipo de dos, "nos conocemos" sigue siendo de coincidencias', async () => {
    const host = newUid();
    const room = await rpc<any>(db, host, 'host_create_room', ['Dúo', 'madres_hijas', 'expres', '{}', ['conocemos']]);
    const a = newUid();
    const b = newUid();
    await rpc(db, a, 'join_room', [room.code, 'Mamá', 'natilla', 'adulto'], true);
    await rpc(db, b, 'join_room', [room.code, 'Hija', 'velita', 'nino'], true);
    const team = await rpc<string>(db, a, 'create_team', [room.room_id, 'Dúo', '#ec4899', 'natilla', 'heart'], true);
    await rpc(db, b, 'join_team', [team], true);
    const gq = await rpc<string>(db, host, 'host_present_question', [room.room_id, 'mut-001', null, '{}']);
    const rows = await asUser<any>(db, a, 'select kind from public.game_questions where id = $1', [gq]);
    expect(rows[0].kind).toBe('mutual');
  });

  it('sala mixta: el equipo de una persona gana si elige lo de la mayoría; los dúos, por coincidir', async () => {
    const host = newUid();
    const room = await rpc<any>(db, host, 'host_create_room', ['Mixta', 'madres_hijas', 'expres', '{}', ['conocemos']]);
    const [m, h, s1] = [newUid(), newUid(), newUid()];
    await rpc(db, m, 'join_room', [room.code, 'Mamá', 'natilla', 'adulto'], true);
    await rpc(db, h, 'join_room', [room.code, 'Hija', 'velita', 'nino'], true);
    await rpc(db, s1, 'join_room', [room.code, 'Tía', 'bunuelo', 'adulto'], true);
    const duo = await rpc<string>(db, m, 'create_team', [room.room_id, 'Dúo', '#ec4899', 'natilla', 'heart'], true);
    await rpc(db, h, 'join_team', [duo], true);
    await rpc(db, m, 'set_team_family', [duo, true], true);
    const solo = await rpc<string>(db, s1, 'create_team', [room.room_id, 'Sola', '#22c55e', 'bunuelo', 'star'], true);
    // Solo el capitán marca "mamá e hija".
    await expect(rpc(db, h, 'set_team_family', [duo, false], true)).rejects.toThrow(/NOT_CAPTAIN/);
    const fam = await asUser<any>(db, host, 'select is_family from public.teams where id = $1', [duo]);
    expect(fam[0].is_family).toBe(true);
    const gq = await rpc<string>(db, host, 'host_present_question', [room.room_id, 'mut-053', null, '{}']);
    const rows = await asUser<any>(db, m, 'select kind, options from public.game_questions where id = $1', [gq]);
    expect(rows[0].kind).toBe('mutual');
    const [a, b] = rows[0].options;
    await rpc(db, host, 'host_open_question', [room.room_id]);
    await rpc(db, m, 'submit_answer', [gq, { option: a.id }], true);
    await rpc(db, h, 'submit_answer', [gq, { option: a.id }], true);
    await rpc(db, s1, 'submit_answer', [gq, { option: a.id }], true);
    await rpc(db, host, 'host_reveal_question', [room.room_id]);
    const sc = await asUser<any>(db, host, 'select id, score from public.teams where room_id = $1', [room.room_id]);
    const by = Object.fromEntries(sc.map((t: any) => [t.id, t.score]));
    expect(by[duo]).toBe(1000);
    expect(by[solo]).toBe(1000);
    void b;
  });

  it('presenta una pregunta del banco con opciones barajadas y clave oculta', async () => {
    const host = newUid();
    const room = await rpc<any>(db, host, 'host_create_room', ['Banco', 'individual', 'parranda', '{}', ['colombia']]);
    const p = newUid();
    await rpc(db, p, 'join_room', [room.code, 'Ana', 'bunuelo', null], true);
    const gq = await rpc<string>(db, host, 'host_present_question', [room.room_id, 'col-011', null, '{}']);
    const rows = await asUser<any>(db, p, 'select options, media from public.game_questions where id = $1', [gq]);
    expect(rows[0].options.length).toBe(4);
    expect(JSON.stringify(rows[0])).not.toContain('correct');
    const key = await asUser<any>(db, host, 'select answer from public.game_question_keys where game_question_id = $1', [gq]);
    expect(key[0].answer.correct.length).toBe(1);
  });

  it('las escenas de memoria solo llegan a la TV y al presentador', async () => {
    const host = newUid();
    const room = await rpc<any>(db, host, 'host_create_room', ['Memoria', 'individual', 'parranda', '{}', ['memoria']]);
    const player = newUid();
    await rpc(db, player, 'join_room', [room.code, 'Luis', 'bunuelo', null], true);
    const tv = newUid();
    await rpc(db, tv, 'join_as_tv', [room.code], true);
    const custom = generate('memory', 1234, 'media');
    expect(custom.tv_media).toBeTruthy();
    const gq = await rpc<string>(db, host, 'host_present_question_tv', [room.room_id, custom, '{}']);

    const pub = await asUser<any>(db, player, 'select media from public.game_questions where id = $1', [gq]);
    expect(pub[0].media.memory).toBeUndefined();
    expect(pub[0].media.memoryAfter).toBeUndefined();
    const playerTv = await asUser(db, player, 'select * from public.game_question_tv', []);
    expect(playerTv.length).toBe(0);

    const tvRows = await asUser<any>(db, tv, 'select media from public.game_question_tv where game_question_id = $1', [gq]);
    expect(tvRows.length).toBe(1);
    expect(tvRows[0].media.memory).toBeTruthy();
    const hostRows = await asUser(db, host, 'select * from public.game_question_tv where game_question_id = $1', [gq]);
    expect(hostRows.length).toBe(1);
  });

  it('un jugador no puede presentar preguntas ni leer el banco', async () => {
    const host = newUid();
    const room = await rpc<any>(db, host, 'host_create_room', ['X', 'individual', 'parranda', '{}', ['colombia']]);
    const p = newUid();
    await rpc(db, p, 'join_room', [room.code, 'Mara', 'bunuelo', null], true);
    await expect(rpc(db, p, 'host_present_question_tv', [room.room_id, generate('sequence', 9, 'facil'), '{}'], true)).rejects.toThrow();
    const bank = await asUser(db, p, 'select id from public.questions limit 1', [], true);
    expect(bank.length).toBe(0);
  });

  it('el presentador puede desactivar preguntas del banco', async () => {
    const host = newUid();
    await rpc(db, host, 'host_create_room', ['Y', 'individual', 'parranda', '{}', ['colombia']]);
    await asUser(db, host, "update public.questions set active = false where id = 'gen-002'");
    const r = await db.query<{ active: boolean }>("select active from public.questions where id = 'gen-002'");
    expect(r.rows[0].active).toBe(false);
  });
});
