// Build pública: el banco con respuestas NO se incluye en el navegador.
// El presentador lo obtiene de Supabase (protegido por RLS).
import type { BankQuestion } from '../game/types';
export const BANK: BankQuestion[] = [];
