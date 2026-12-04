// Fuentes del banco de preguntas.
// - En línea: el presentador lo lee de Supabase (RLS: solo presentadores).
// - Sin conexión: copia guardada en este navegador o banco incrustado en la build
//   local (VITE_EMBED_BANK=true). El sitio público NO incluye el banco con respuestas.
// - Práctica: un conjunto separado que nunca se usa en partidas reales.
import { supabase } from '../lib/supabase';
import type { BankQuestion } from '../game/types';

const CACHE_KEY = 'bunuelo-bank-cache-v1';

export async function loadBankFromSupabase(): Promise<BankQuestion[]> {
  const out: BankQuestion[] = [];
  const page = 500;
  for (let from = 0; ; from += page) {
    const { data, error } = await supabase
      .from('questions')
      .select('*, question_options(position,label,is_correct)')
      .order('id')
      .range(from, from + page - 1);
    if (error) throw error;
    for (const r of data ?? []) {
      out.push({
        id: r.id,
        category: r.category_id,
        kind: r.kind,
        difficulty: r.difficulty,
        prompt: r.prompt,
        explanation: r.explanation,
        time_limit_s: r.time_limit_s,
        generation: r.generation,
        age_min: r.age_min,
        age_max: r.age_max,
        source: r.source ?? undefined,
        media: r.media ?? {},
        answer: r.answer ?? {},
        pool: r.pool,
        tags: r.tags ?? [],
        options: (r.question_options ?? [])
          .sort((a: any, b: any) => a.position - b.position)
          .map((o: any) => ({ label: o.label, correct: o.is_correct })),
        // @ts-expect-error campo extra para el panel
        active: r.active,
      });
    }
    if (!data || data.length < page) break;
  }
  return out;
}

export function cacheBank(bank: BankQuestion[]) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: new Date().toISOString(), bank }));
    return true;
  } catch {
    return false;
  }
}

export function cachedBank(): { savedAt: string; bank: BankQuestion[] } | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Banco incrustado solo si la build se hizo con VITE_EMBED_BANK=true (modo local). */
export async function embeddedBank(): Promise<BankQuestion[]> {
  const mod = await import('@bank');
  return mod.BANK as BankQuestion[];
}

export async function practiceBank(): Promise<BankQuestion[]> {
  const mod = await import('./practice');
  return mod.PRACTICE;
}

/** Mejor banco disponible sin conexión. */
export async function offlineBank(): Promise<{ bank: BankQuestion[]; source: 'embedded' | 'cache' | 'practice' }> {
  const emb = await embeddedBank();
  if (emb.length) return { bank: emb, source: 'embedded' };
  const c = cachedBank();
  if (c?.bank?.length) return { bank: c.bank, source: 'cache' };
  return { bank: await practiceBank(), source: 'practice' };
}

const USED_KEY = 'bunuelo-used-questions';
/** Preguntas usadas en partidas anteriores de esta noche (para no repetir). */
export function usedHistory(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(USED_KEY) ?? '[]'));
  } catch {
    return new Set();
  }
}
export function rememberUsed(ids: string[]) {
  const s = usedHistory();
  ids.forEach((i) => s.add(i));
  localStorage.setItem(USED_KEY, JSON.stringify([...s].slice(-2000)));
}
export function clearUsedHistory() {
  localStorage.removeItem(USED_KEY);
}
