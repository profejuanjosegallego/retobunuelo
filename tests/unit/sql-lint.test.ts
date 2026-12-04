import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Supabase activa pg-safeupdate en las peticiones de la API: un UPDATE o DELETE sin WHERE
// falla en producción ("UPDATE requires a WHERE clause"), aunque PGlite lo acepte en las pruebas.
describe('SQL compatible con pg-safeupdate', () => {
  it('todo UPDATE y DELETE de las migraciones lleva WHERE', () => {
    const dir = join(process.cwd(), 'supabase', 'migrations');
    const bad: string[] = [];
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql'))) {
      const sql = readFileSync(join(dir, f), 'utf8').replace(/--[^\n]*/g, '');
      const re = /(?:^|\n)\s*(update\s+[\w.]+(?:\s+\w+)?\s+set\b|delete\s+from\b)[^;]*;/gi;
      for (const m of sql.matchAll(re)) {
        if (!/\bwhere\b/i.test(m[0])) bad.push(`${f}: ${m[0].trim().replace(/\s+/g, ' ').slice(0, 80)}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
