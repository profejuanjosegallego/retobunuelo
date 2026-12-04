// Genera supabase/seed.sql a partir del banco en src/content (fuente de verdad).
// Uso: npm run seed
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BANK } from '../src/content/bank/index';
import { PRACTICE } from '../src/content/practice';

const q = (s: string | null | undefined) => (s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`);
const j = (o: unknown) => `${q(JSON.stringify(o ?? {}))}::jsonb`;

const all = [...BANK, ...PRACTICE];
const tags = (t?: string[]) => (t?.length ? `array[${t.map(q).join(', ')}]::text[]` : `'{}'`);
const lines: string[] = [
  '-- Generado por scripts/gen-seed.ts. No editar a mano: edita src/content y ejecuta `npm run seed`.',
  '-- Es idempotente: actualiza las preguntas existentes y reemplaza sus opciones.',
  'begin;',
];

for (const it of all) {
  lines.push(
    `insert into public.questions (id, category_id, kind, difficulty, prompt, explanation, time_limit_s, generation, age_min, age_max, source, media, answer, pool, tags) values (` +
      [q(it.id), q(it.category), q(it.kind), q(it.difficulty), q(it.prompt), q(it.explanation), it.time_limit_s, q(it.generation), it.age_min, it.age_max, q(it.source), j(it.media), j(it.answer), q(it.pool ?? 'main'), tags(it.tags)].join(', ') +
      `) on conflict (id) do update set category_id = excluded.category_id, kind = excluded.kind, difficulty = excluded.difficulty, prompt = excluded.prompt, explanation = excluded.explanation, time_limit_s = excluded.time_limit_s, generation = excluded.generation, age_min = excluded.age_min, age_max = excluded.age_max, source = excluded.source, media = excluded.media, answer = excluded.answer, pool = excluded.pool, tags = excluded.tags, updated_at = now();`,
  );
  lines.push(`delete from public.question_options where question_id = ${q(it.id)};`);
  if (it.options?.length) {
    lines.push(
      `insert into public.question_options (question_id, position, label, is_correct) values ` +
        it.options.map((o, i) => `(${q(it.id)}, ${i + 1}, ${q(o.label)}, ${o.correct ? 'true' : 'false'})`).join(', ') +
        ';',
    );
  }
}
lines.push('commit;', '');

const out = join(process.cwd(), 'supabase', 'seed.sql');
writeFileSync(out, lines.join('\n'), 'utf8');
console.log(`seed.sql: ${all.length} preguntas (${BANK.length} del banco + ${PRACTICE.length} de práctica) → ${out}`);
