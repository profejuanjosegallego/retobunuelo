// Banco completo de preguntas. Solo se incluye en el navegador en la build local
// (VITE_EMBED_BANK=true) y en las pruebas; en línea se lee desde Supabase.
import type { BankQuestion } from '../../game/types';
import { GENERAL } from './general';
import { COLOMBIA } from './colombia';
import { NAVIDAD } from './navidad';
import { NOSTALGIA } from './nostalgia';
import { JUVENIL } from './juvenil';
import { KPOP } from './kpop';
import { VIDEOJUEGOS } from './videojuegos';
import { LOGICA } from './logica';
import { PELICULAS } from './peliculas';
import { CIENCIA } from './ciencia';
import { EMOJI } from './emoji';
import { FARANDULA } from './farandula';
import { INFANTIL } from './infantil';
import { APROXIMACION, MUTUO, RETOS } from './especiales';

export const TRIVIA: BankQuestion[] = [
  ...GENERAL,
  ...COLOMBIA,
  ...NAVIDAD,
  ...NOSTALGIA,
  ...JUVENIL,
  ...KPOP,
  ...VIDEOJUEGOS,
  ...LOGICA,
  ...PELICULAS,
  ...CIENCIA,
  ...EMOJI,
  ...FARANDULA,
  ...INFANTIL,
];

export const BANK: BankQuestion[] = [...TRIVIA, ...APROXIMACION, ...MUTUO, ...RETOS];
