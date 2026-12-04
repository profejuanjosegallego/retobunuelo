import type { BankKind, CategoryId, ParticipationMode, PresetKey, TrackId } from './types';

export type ThemeId =
  | 'aceite'
  | 'generaciones'
  | 'kpop'
  | 'colombia'
  | 'navidad'
  | 'cerebros'
  | 'gamer'
  | 'emoji'
  | 'memoria'
  | 'precio'
  | 'conocemos'
  | 'oido'
  | 'reflejos'
  | 'fuera'
  | 'final';

export type GeneratorId = 'memory' | 'ear' | 'rhythm' | 'sequence' | 'reflex' | 'oddone';

export interface RoundDef {
  key: string;
  number: number;
  title: string;
  tagline: string;
  description: string;
  theme: ThemeId;
  track: TrackId;
  accent: string;
  categories: CategoryId[];
  kinds?: BankKind[];
  /** Generadores que se intercalan (cada `extraEvery` preguntas) o que forman la ronda completa. */
  generators?: GeneratorId[];
  extraEvery?: number;
  onlyGenerators?: boolean;
  alternateGenerations?: boolean;
  needsPhones?: boolean;
}

export const ROUNDS: RoundDef[] = [
  {
    key: 'calentando',
    number: 1,
    title: 'Calentando el aceite',
    tagline: 'Para entrar en calor… y se va subiendo.',
    description: 'Películas, series, novelas, música y farándula, de menos a más.',
    theme: 'aceite',
    track: 'navidad',
    accent: '#f5b82e',
    categories: ['infantil', 'farandula', 'peliculas'],
    kinds: ['mcq'],
  },
  {
    key: 'generaciones',
    number: 2,
    title: 'Duelo de generaciones',
    tagline: 'Nokia contra Roblox. VHS contra Minecraft.',
    description: 'Una pregunta de nostalgia adulta, otra de cultura juvenil. Nadie juega de local todo el tiempo.',
    theme: 'generaciones',
    track: 'arcade',
    accent: '#38bdf8',
    categories: ['nostalgia', 'juvenil', 'peliculas'],
    kinds: ['mcq'],
    alternateGenerations: true,
  },
  {
    key: 'pantalla',
    number: 0,
    title: 'Pantalla de niñas',
    tagline: 'Frozen, Encanto, Bluey, Miraculous y compañía.',
    description: 'Series, películas y personajes favoritos de las niñas. Las mamás también juegan… si se acuerdan.',
    theme: 'generaciones',
    track: 'arcade',
    accent: '#a78bfa',
    categories: ['infantil'],
    kinds: ['mcq'],
  },
  {
    key: 'farandula',
    number: 0,
    title: 'Novelas, música y farándula',
    tagline: 'Betty, los Reyes, Karol G y el cuartel de las feas.',
    description: 'Telenovelas colombianas, realities, famosos y canciones de pop y reguetón.',
    theme: 'colombia',
    track: 'parranda',
    accent: '#fb7185',
    categories: ['farandula'],
    kinds: ['mcq'],
  },
  {
    key: 'kpop',
    number: 3,
    title: 'Guerreras K-pop',
    tagline: 'Luces, fandom y demonios con buena coreografía.',
    description: 'Trivia de K-pop y KPop Demon Hunters, con retos de ritmo y secuencias de colores.',
    theme: 'kpop',
    track: 'kpop',
    accent: '#f472b6',
    categories: ['kpop'],
    kinds: ['mcq'],
    generators: ['rhythm', 'sequence'],
    extraEvery: 3,
  },
  {
    key: 'colombia',
    number: 4,
    title: 'Colombia tiene talento',
    tagline: 'Del Pacífico a La Guajira, sin salir de la sala.',
    description: 'Departamentos, comida, deporte, música, expresiones y Medellín.',
    theme: 'colombia',
    track: 'parranda',
    accent: '#facc15',
    categories: ['colombia'],
    kinds: ['mcq'],
  },
  {
    key: 'navidad',
    number: 5,
    title: 'Navidad a la colombiana',
    tagline: 'Velitas, novena, natilla y aguinaldos.',
    description: 'Todo lo que hace que diciembre en Colombia sea diciembre.',
    theme: 'navidad',
    track: 'parranda',
    accent: '#ef4444',
    categories: ['navidad'],
    kinds: ['mcq'],
  },
  {
    key: 'cerebros',
    number: 6,
    title: 'Cerebros en llamas',
    tagline: 'Aquí no gana el que más sabe, sino el que mejor piensa.',
    description: 'Deducción, secuencias, acertijos, pensamiento lateral y preguntas capciosas. Mejor en equipo.',
    theme: 'cerebros',
    track: 'misterio',
    accent: '#a78bfa',
    categories: ['logica'],
    kinds: ['mcq'],
  },
  {
    key: 'gamer',
    number: 7,
    title: 'Universo gamer',
    tagline: 'Bloques, monedas, anillos y bailes de victoria.',
    description: 'Trivia de videojuegos de ayer y de hoy, con minijuegos de ojo rápido.',
    theme: 'gamer',
    track: 'arcade',
    accent: '#4ade80',
    categories: ['videojuegos'],
    kinds: ['mcq'],
    generators: ['oddone'],
    extraEvery: 3,
    needsPhones: true,
  },
  {
    key: 'emoji',
    number: 8,
    title: 'Emoji enigma',
    tagline: 'Una imagen vale más que mil palabras. Tres emojis, también.',
    description: 'Películas, canciones, refranes y videojuegos escondidos en pictogramas.',
    theme: 'emoji',
    track: 'arcade',
    accent: '#fb923c',
    categories: ['emoji'],
    kinds: ['mcq', 'text'],
  },
  {
    key: 'memoria',
    number: 9,
    title: 'Memoria extrema',
    tagline: 'Mira bien. Ahora ya no está.',
    description: 'Objetos que desaparecen, posiciones, colores y cambios. Cada vez más difícil.',
    theme: 'memoria',
    track: 'misterio',
    accent: '#22d3ee',
    categories: ['memoria'],
    generators: ['memory', 'sequence'],
    onlyGenerators: true,
  },
  {
    key: 'precio',
    number: 10,
    title: 'El precio justo',
    tagline: 'No hay que saberlo exacto: hay que acercarse más que los demás.',
    description: 'Distancias, alturas, fechas, cantidades y precios. Gana quien más se acerque.',
    theme: 'precio',
    track: 'parranda',
    accent: '#34d399',
    categories: ['aproximacion'],
    kinds: ['number'],
  },
  {
    key: 'conocemos',
    number: 11,
    title: '¿Qué tanto nos conocemos?',
    tagline: 'Cada quien responde por su lado. Los puntos salen de coincidir.',
    description: 'Parejas, madres e hijas, hermanos o amigos. En modo individual: adivina lo que dirá la mayoría.',
    theme: 'conocemos',
    track: 'navidad',
    accent: '#f472b6',
    categories: ['mutuo'],
    kinds: ['mutual'],
    needsPhones: true,
  },
  {
    key: 'oido',
    number: 12,
    title: 'Oído musical',
    tagline: 'Afinen las orejas.',
    description: 'Instrumentos, melodías repetidas, cambios de ritmo y estilos, todo compuesto en vivo por la máquina.',
    theme: 'oido',
    track: 'misterio',
    accent: '#c084fc',
    categories: ['musica'],
    generators: ['ear'],
    onlyGenerators: true,
  },
  {
    key: 'reflejos',
    number: 13,
    title: 'Reflejos',
    tagline: 'Dedos listos. Ojo con el buñuelo quemado.',
    description: 'Minijuegos de velocidad en el celular. Puntos por niveles: la red no decide nada.',
    theme: 'reflejos',
    track: 'arcade',
    accent: '#fde047',
    categories: ['reflejos'],
    generators: ['reflex', 'oddone'],
    onlyGenerators: true,
    needsPhones: true,
  },
  {
    key: 'fuera',
    number: 14,
    title: 'Fuera del celular',
    tagline: 'Guarden el teléfono. Esto se juega con el cuerpo.',
    description: 'Mímica, dibujos, trabalenguas, tarareos y retos de coordinación. El presentador califica.',
    theme: 'fuera',
    track: 'parranda',
    accent: '#f87171',
    categories: ['retos'],
    kinds: ['challenge'],
  },
  {
    key: 'final',
    number: 15,
    title: 'El buñuelo definitivo',
    tagline: 'Apuesten hasta la mitad. Un reto experto. Un solo trofeo.',
    description: 'Apuestas ocultas, pregunta de dificultad experta y desempate por aproximación.',
    theme: 'final',
    track: 'final',
    accent: '#fbbf24',
    categories: ['general', 'colombia', 'navidad', 'logica', 'ciencia'],
    kinds: ['mcq'],
  },
];

export const ROUND_BY_KEY = Object.fromEntries(ROUNDS.map((r) => [r.key, r])) as Record<string, RoundDef>;

// Numeración en el orden de la lista.
ROUNDS.forEach((r, i) => (r.number = i + 1));

export function roundDef(key: string | null | undefined): RoundDef {
  return (key && ROUND_BY_KEY[key]) || ROUNDS[0];
}

export interface PresetDef {
  key: PresetKey;
  title: string;
  minutes: number | null;
  description: string;
  rounds: string[];
  questionsPerRound: number;
  roundCounts?: Record<string, number>;
}

export const PRESETS: PresetDef[] = [
  {
    key: 'expres',
    title: 'Buñuelo exprés',
    minutes: 20,
    description: 'Seis rondas cortas para abrir la noche.',
    rounds: ['calentando', 'pantalla', 'farandula', 'kpop', 'navidad', 'final'],
    questionsPerRound: 3,
    roundCounts: { final: 1 },
  },
  {
    key: 'parranda',
    title: 'Parranda competitiva',
    minutes: 50,
    description: 'Lo mejor del juego con minijuegos de reflejos.',
    rounds: ['calentando', 'pantalla', 'farandula', 'generaciones', 'kpop', 'navidad', 'emoji', 'reflejos', 'final'],
    questionsPerRound: 4,
    roundCounts: { final: 1 },
  },
  {
    key: 'familiar',
    title: 'Batalla familiar',
    minutes: 60,
    description: 'Diez rondas: series, novelas, música, memoria y conocimiento mutuo.',
    rounds: ['calentando', 'pantalla', 'farandula', 'generaciones', 'kpop', 'navidad', 'emoji', 'memoria', 'conocemos', 'final'],
    questionsPerRound: 4,
    roundCounts: { final: 1 },
  },
  {
    key: 'legendario',
    title: 'Campeonato legendario',
    minutes: 90,
    description: 'Todas las rondas completas.',
    rounds: ROUNDS.map((r) => r.key),
    questionsPerRound: 4,
    roundCounts: { fuera: 3, final: 1 },
  },
  {
    key: 'infinito',
    title: 'Modo infinito',
    minutes: null,
    description: 'Todas las rondas disponibles; el presentador decide cuándo terminar.',
    rounds: ROUNDS.map((r) => r.key),
    questionsPerRound: 50,
    roundCounts: { final: 1 },
  },
  {
    key: 'personalizado',
    title: 'Modo personalizado',
    minutes: null,
    description: 'Tú eliges rondas, dificultades, tiempos y categorías.',
    rounds: ['calentando', 'kpop', 'navidad', 'final'],
    questionsPerRound: 5,
    roundCounts: { final: 1 },
  },
];

export const PRESET_BY_KEY = Object.fromEntries(PRESETS.map((p) => [p.key, p])) as Record<PresetKey, PresetDef>;

export interface ModeDef {
  key: ParticipationMode;
  title: string;
  description: string;
  teamMax: number;
  playersCreateTeams: boolean;
}

export const MODES: ModeDef[] = [
  { key: 'individual', title: 'Todos contra todos', description: 'Cada persona juega desde su celular.', teamMax: 1, playersCreateTeams: false },
  { key: 'madres_hijas', title: 'Madres e hijas', description: 'Equipos familiares de una o dos personas.', teamMax: 2, playersCreateTeams: true },
  { key: 'parejas', title: 'Parejas', description: 'Esposos, novios o parejas de juego (también se vale solo).', teamMax: 2, playersCreateTeams: true },
  { key: 'amigos', title: 'Amigos contra amigos', description: 'Equipos elegidos libremente (hasta 4).', teamMax: 4, playersCreateTeams: true },
  { key: 'aleatorio', title: 'Equipos aleatorios', description: 'La app reparte a todos al azar.', teamMax: 4, playersCreateTeams: false },
  {
    key: 'multigeneracional',
    title: 'Multigeneracional',
    description: 'Mezcla niños, jóvenes y adultos en cada equipo.',
    teamMax: 4,
    playersCreateTeams: false,
  },
  { key: 'personalizado', title: 'Equipos personalizados', description: 'De 1 a 4 integrantes, como quieras.', teamMax: 4, playersCreateTeams: true },
];
export const MODE_BY_KEY = Object.fromEntries(MODES.map((m) => [m.key, m])) as Record<ParticipationMode, ModeDef>;
