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

  it('el seed es idempotente', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    await db.exec(readFileSync(join(process.cwd(), 'supabase', 'seed.sql'), 'utf8'));
    const n = await db.query<{ c: number }>("select count(*)::int as c from public.question_options where question_id = 'gen-001'");
    expect(n.rows[0].c).toBe(4);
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
