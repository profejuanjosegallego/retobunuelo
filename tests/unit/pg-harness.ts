// Arnés de pruebas: ejecuta las migraciones reales en PGlite (Postgres en WASM)
// simulando auth.uid() / auth.jwt() y los roles de Supabase.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const MIGRATIONS = join(process.cwd(), 'supabase', 'migrations');

export async function bootDb(opts: { seed?: boolean } = {}) {
  const db = new PGlite();
  await db.exec(`
    create schema if not exists auth;
    create table auth.users (id uuid primary key);
    create or replace function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create or replace function auth.jwt() returns jsonb language sql stable as
      $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
      if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
    end $$;
    grant usage on schema public to authenticated, anon;
    grant usage on schema auth to authenticated, anon;
    grant execute on all functions in schema auth to authenticated, anon;
  `);
  for (const f of readdirSync(MIGRATIONS).filter((x) => x.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(join(MIGRATIONS, f), 'utf8'));
  }
  if (opts.seed) {
    await db.exec(readFileSync(join(process.cwd(), 'supabase', 'seed.sql'), 'utf8'));
  }
  return db;
}

let counter = 0;
export function newUid() {
  counter++;
  return `00000000-0000-4000-8000-${counter.toString().padStart(12, '0')}`;
}

/** Ejecuta SQL como un usuario autenticado (o anónimo de Supabase). */
export async function asUser<T = any>(db: PGlite, uid: string, sql: string, params: unknown[] = [], anonymous = false) {
  await db.query(`insert into auth.users (id) values ($1) on conflict do nothing`, [uid]);
  await db.query(`select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`, [
    uid,
    JSON.stringify({ sub: uid, is_anonymous: anonymous }),
  ]);
  await db.exec('set role authenticated');
  try {
    const res = await db.query<T>(sql, params);
    return res.rows;
  } finally {
    await db.exec('reset role');
  }
}

export async function rpc<T = any>(db: PGlite, uid: string, fn: string, args: unknown[], anonymous = false): Promise<T> {
  const placeholders = args.map((_, i) => `$${i + 1}`).join(', ');
  const rows = await asUser<{ r: T }>(db, uid, `select public.${fn}(${placeholders}) as r`, args, anonymous);
  return rows[0].r;
}
