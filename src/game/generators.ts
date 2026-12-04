// Generadores procedurales de retos: memoria, secuencias, oído musical y reflejos.
// Todos son deterministas a partir de una semilla: el presentador genera el reto,
// envía la parte pública a la sala y guarda la respuesta en la clave privada.
import { mulberry32, pick, randInt, sample, shuffle, type Rng } from '../lib/rng';
import type { CustomQuestion, Difficulty, EarClip, MemoryScene, PublicOption } from './types';
import type { GeneratorId } from './rounds';

export const MEMORY_ICONS = [
  '🎁', '⭐', '🔔', '🕯️', '🎄', '🧦', '🍬', '☕', '🎺', '🥁', '🦜', '🌺', '☂️', '🎸', '⚽', '🚲',
  '🍌', '🥑', '🐢', '🦋', '🍓', '🧸', '🎈', '🚂', '🌙', '🍪', '🧤', '🪁', '🦉', '🐸', '🍍', '🎩',
];
export const ICON_NAMES: Record<string, string> = {
  '🎁': 'regalo', '⭐': 'estrella', '🔔': 'campana', '🕯️': 'vela', '🎄': 'árbol', '🧦': 'media', '🍬': 'dulce',
  '☕': 'café', '🎺': 'trompeta', '🥁': 'tambor', '🦜': 'loro', '🌺': 'flor', '☂️': 'paraguas', '🎸': 'guitarra',
  '⚽': 'balón', '🚲': 'bicicleta', '🍌': 'banano', '🥑': 'aguacate', '🐢': 'tortuga', '🦋': 'mariposa',
  '🍓': 'fresa', '🧸': 'osito', '🎈': 'globo', '🚂': 'tren', '🌙': 'luna', '🍪': 'galleta', '🧤': 'guantes',
  '🪁': 'cometa', '🦉': 'búho', '🐸': 'rana', '🍍': 'piña', '🎩': 'sombrero',
};
export const MEMORY_COLORS = [
  { name: 'Rojo', hex: '#ef4444' },
  { name: 'Verde', hex: '#22c55e' },
  { name: 'Azul', hex: '#3b82f6' },
  { name: 'Amarillo', hex: '#facc15' },
  { name: 'Morado', hex: '#a855f7' },
  { name: 'Naranja', hex: '#f97316' },
];
export const SEQ_COLORS = [
  { name: 'Rojo', hex: '#ef4444' },
  { name: 'Verde', hex: '#22c55e' },
  { name: 'Dorado', hex: '#f5b82e' },
  { name: 'Azul', hex: '#3b82f6' },
];

const ids = 'abcdefgh';
const toOptions = (labels: string[]): PublicOption[] => labels.map((label, i) => ({ id: ids[i], label }));
function mcqFrom(rng: Rng, correct: string, wrong: string[]): { options: PublicOption[]; correctId: string } {
  const labels = shuffle(rng, [correct, ...wrong.slice(0, 3)]);
  const options = toOptions(labels);
  return { options, correctId: options[labels.indexOf(correct)].id };
}

const DIFF_LEVEL: Record<Difficulty, number> = { facil: 0, media: 1, dificil: 2, experta: 3 };

// ---------------------------------------------------------------------------
// Memoria
// ---------------------------------------------------------------------------
export function genMemory(seed: number, difficulty: Difficulty): CustomQuestion {
  const rng = mulberry32(seed);
  const lvl = DIFF_LEVEL[difficulty];
  const [cols, rows, items, memorize] = [
    [3, 3, 5, 9],
    [3, 3, 7, 8],
    [4, 3, 9, 8],
    [4, 4, 12, 7],
  ][lvl];
  const variant = pick(rng, lvl === 0 ? ['missing', 'position', 'color'] : ['missing', 'position', 'color', 'count', 'changed'] as const);
  const n = cols * rows;
  const slots = sample(rng, [...Array(n).keys()], items);
  let icons = sample(rng, MEMORY_ICONS, items);
  if (variant === 'count') {
    // Repetir un objeto varias veces.
    const target = icons[0];
    const reps = randInt(rng, 2, Math.min(5, items - 2));
    icons = icons.map((ic, i) => (i < reps ? target : ic));
    icons = shuffle(rng, icons);
  }
  const cells: MemoryScene['cells'] = Array(n).fill(null);
  slots.forEach((s, i) => {
    cells[s] = { icon: icons[i], color: variant === 'color' ? pick(rng, MEMORY_COLORS).hex : undefined };
  });
  const scene: MemoryScene = { cols, rows, cells, numbered: variant === 'position' };
  const base = {
    kind: 'mcq' as const,
    category: 'memoria',
    difficulty,
    time_limit_s: 15,
  };

  if (variant === 'missing' || variant === 'changed') {
    const idx = randInt(rng, 0, items - 1);
    const slot = slots[idx];
    const icon = icons[idx];
    const after: MemoryScene = { ...scene, cells: cells.map((c) => (c ? { ...c } : null)) };
    let correct = ICON_NAMES[icon];
    let prompt = '¿Qué objeto desapareció?';
    if (variant === 'missing') {
      after.cells[slot] = null;
    } else {
      const newIcon = pick(rng, MEMORY_ICONS.filter((i) => !icons.includes(i)));
      after.cells[slot] = { icon: newIcon };
      correct = ICON_NAMES[newIcon];
      prompt = '¿Qué objeto es NUEVO en la imagen?';
    }
    const present = icons.filter((i) => i !== icon).map((i) => ICON_NAMES[i]);
    const absent = MEMORY_ICONS.filter((i) => !icons.includes(i)).map((i) => ICON_NAMES[i]);
    const wrong = variant === 'missing' ? sample(rng, [...sample(rng, present, 2), ...sample(rng, absent, 1)], 3) : sample(rng, present, 3);
    const { options, correctId } = mcqFrom(rng, correct, wrong);
    return {
      ...base,
      prompt,
      options,
      media: { game: 'memory', memorize_s: memorize },
      tv_media: { memory: scene, memoryAfter: after },
      key: { correct: [correctId], explanation: `La respuesta era: ${correct}.` },
    };
  }
  if (variant === 'position') {
    const idx = randInt(rng, 0, items - 1);
    const correct = String(slots[idx] + 1);
    const wrong = sample(rng, slots.filter((s) => s !== slots[idx]).map((s) => String(s + 1)), 3);
    const { options, correctId } = mcqFrom(rng, correct, wrong);
    const empty: MemoryScene = { ...scene, cells: Array(n).fill(null), numbered: true };
    return {
      ...base,
      prompt: `¿En qué casilla estaba ${articulo(ICON_NAMES[icons[idx]])}?`,
      options,
      media: { game: 'memory', memorize_s: memorize },
      tv_media: { memory: scene, memoryAfter: empty, target: icons[idx] },
      key: { correct: [correctId], explanation: `Estaba en la casilla ${correct}.` },
    };
  }
  if (variant === 'color') {
    const idx = randInt(rng, 0, items - 1);
    const hex = cells[slots[idx]]!.color!;
    const correct = MEMORY_COLORS.find((c) => c.hex === hex)!.name;
    const wrong = sample(rng, MEMORY_COLORS.filter((c) => c.name !== correct).map((c) => c.name), 3);
    const { options, correctId } = mcqFrom(rng, correct, wrong);
    const gray: MemoryScene = { ...scene, cells: cells.map((c) => (c ? { icon: c.icon } : null)) };
    return {
      ...base,
      prompt: `¿De qué color era el fondo ${deArticulo(ICON_NAMES[icons[idx]])}?`,
      options,
      media: { game: 'memory', memorize_s: memorize },
      tv_media: { memory: scene, memoryAfter: gray, target: icons[idx] },
      key: { correct: [correctId], explanation: `Era ${correct.toLowerCase()}.` },
    };
  }
  // count
  const target = icons.reduce<Record<string, number>>((acc, i) => ((acc[i] = (acc[i] || 0) + 1), acc), {});
  const [icon, count] = Object.entries(target).sort((a, b) => b[1] - a[1])[0];
  const correct = String(count);
  const wrong = shuffle(rng, [count - 1, count + 1, count + 2, count - 2].filter((x) => x > 0 && x !== count)).map(String);
  const { options, correctId } = mcqFrom(rng, correct, wrong);
  return {
    ...base,
    prompt: `¿Cuántas veces ${articulo(ICON_NAMES[icon]).startsWith("los ") ? "aparecían" : "aparecía"} ${articulo(ICON_NAMES[icon])}?`,
    options,
    media: { game: 'memory', memorize_s: memorize },
    tv_media: { memory: scene, memoryAfter: { ...scene, cells: Array(n).fill(null) }, target: icon },
    key: { correct: [correctId], explanation: `Aparecía ${count} veces.` },
  };
}

function articulo(name: string) {
  const fem = /a$|ión$/.test(name) && !['planeta', 'mapa', 'día'].includes(name);
  const plural = name.endsWith('es') || name === 'guantes';
  if (plural) return `los ${name}`;
  return `${fem ? 'la' : 'el'} ${name}`;
}

// ---------------------------------------------------------------------------
// Secuencias de colores (tipo "Simón dice")
// ---------------------------------------------------------------------------
export function genSequence(seed: number, difficulty: Difficulty): CustomQuestion {
  const rng = mulberry32(seed);
  const lvl = DIFF_LEVEL[difficulty];
  const len = [4, 5, 7, 9][lvl];
  const stepMs = [750, 650, 550, 450][lvl];
  const colors: number[] = [];
  for (let i = 0; i < len; i++) {
    let c = randInt(rng, 0, 3);
    if (i > 0 && c === colors[i - 1] && rng() < 0.6) c = (c + 1 + randInt(rng, 0, 2)) % 4;
    colors.push(c);
  }
  return {
    kind: 'sequence',
    category: 'memoria',
    difficulty,
    prompt: `Repite la secuencia de ${len} colores en tu celular`,
    time_limit_s: 12 + len * 2,
    media: { game: 'sequence', seqLength: len, memorize_s: Math.ceil((len * stepMs) / 1000) + 3 },
    tv_media: { sequence: { colors, stepMs } },
    key: { seq: colors, explanation: 'Secuencia: ' + colors.map((c) => SEQ_COLORS[c].name).join(' → ') },
  };
}

// ---------------------------------------------------------------------------
// Oído musical (las notas se reproducen en la TV con el MusicEngine)
// ---------------------------------------------------------------------------
export const EAR_INSTRUMENTS = ['Campanas', 'Marimba', 'Flauta', 'Guitarra', 'Órgano', 'Sintetizador', 'Bajo', 'Caja de música'];
const SCALE = ['C4', 'D4', 'E4', 'G4', 'A4', 'C5', 'D5', 'E5', 'G5', 'A5'];

function melody(rng: Rng, len: number, startIdx?: number): EarClip['notes'] {
  let i = startIdx ?? randInt(rng, 2, 6);
  const notes: EarClip['notes'] = [];
  let t = 0;
  for (let k = 0; k < len; k++) {
    const dur = rng() < 0.25 ? '4n' : '8n';
    notes.push({ n: SCALE[i], d: dur, t });
    t += dur === '4n' ? 1 : 0.5;
    i = Math.max(0, Math.min(SCALE.length - 1, i + pick(rng, [-2, -1, -1, 1, 1, 2, 0])));
  }
  return notes;
}

export function genEar(seed: number, difficulty: Difficulty, forceMode?: string): CustomQuestion {
  const rng = mulberry32(seed);
  const lvl = DIFF_LEVEL[difficulty];
  const modes = ['instrument', 'repeat', 'tempo', 'contour', 'count', 'genre'];
  const mode = forceMode ?? pick(rng, modes);
  const base = { kind: 'mcq' as const, category: 'musica', difficulty, time_limit_s: 20 };
  const bpm = 100;

  if (mode === 'instrument') {
    const inst = pick(rng, EAR_INSTRUMENTS);
    const notes = melody(rng, 6);
    const wrong = sample(rng, EAR_INSTRUMENTS.filter((x) => x !== inst), 3);
    const { options, correctId } = mcqFrom(rng, inst, wrong);
    return {
      ...base,
      prompt: '¿Qué instrumento sintetizado está sonando?',
      options,
      media: { game: 'ear' },
      tv_media: { ear: { mode: 'instrument', seed, clips: [{ instrument: inst, notes, bpm }] } },
      key: { correct: [correctId], explanation: `Sonaba: ${inst}.` },
    };
  }
  if (mode === 'repeat') {
    const n = lvl >= 2 ? 4 : 3;
    const len = 4 + lvl;
    const inst = pick(rng, ['Marimba', 'Campanas', 'Flauta']);
    const clips: EarClip[] = [];
    for (let i = 0; i < n; i++) clips.push({ instrument: inst, notes: melody(rng, len), bpm, label: `Melodía ${i + 1}` });
    const which = randInt(rng, 0, n - 1);
    clips.push({ ...clips[which], label: 'Otra vez…' });
    const labels = ['Primera', 'Segunda', 'Tercera', 'Cuarta'].slice(0, n);
    const options = toOptions(labels);
    return {
      ...base,
      time_limit_s: 15,
      prompt: `Escucha ${n} melodías y una repetición. ¿Cuál se repitió?`,
      options,
      media: { game: 'ear' },
      tv_media: { ear: { mode: 'repeat', seed, clips } },
      key: { correct: [options[which].id], explanation: `Se repitió la ${labels[which].toLowerCase()} melodía.` },
    };
  }
  if (mode === 'tempo') {
    const notes = melody(rng, 8);
    const change = pick(rng, ['faster', 'slower', 'same'] as const);
    const delta = [30, 22, 14, 9][lvl];
    const bpm2 = change === 'faster' ? bpm + delta : change === 'slower' ? bpm - delta : bpm;
    const labels = ['Se aceleró', 'Se hizo más lenta', 'Quedó igual'];
    const options = toOptions(labels);
    const idx = change === 'faster' ? 0 : change === 'slower' ? 1 : 2;
    return {
      ...base,
      prompt: 'La misma melodía suena dos veces. En la segunda vez…',
      options,
      media: { game: 'ear' },
      tv_media: {
        ear: { mode: 'tempo', seed, clips: [{ instrument: 'Marimba', notes, bpm, label: 'Primera vez' }, { instrument: 'Marimba', notes, bpm: bpm2, label: 'Segunda vez' }] },
      },
      key: { correct: [options[idx].id], explanation: `${labels[idx]} (${bpm} → ${bpm2} pulsos por minuto).` },
    };
  }
  if (mode === 'contour') {
    const len = 5 + lvl;
    const start = randInt(rng, 3, 6);
    const notes = melody(rng, len, start);
    const dir = pick(rng, ['up', 'down'] as const);
    const endIdx = dir === 'up' ? Math.min(SCALE.length - 1, start + randInt(rng, 3, 4)) : Math.max(0, start - randInt(rng, 3, 4));
    notes[notes.length - 1] = { ...notes[notes.length - 1], n: SCALE[endIdx] };
    const labels = ['Más aguda que al inicio', 'Más grave que al inicio'];
    const options = toOptions(labels);
    const idx = dir === 'up' ? 0 : 1;
    return {
      ...base,
      prompt: '¿Cómo termina la melodía comparada con su primera nota?',
      options,
      media: { game: 'ear' },
      tv_media: { ear: { mode: 'contour', seed, clips: [{ instrument: 'Flauta', notes, bpm }] } },
      key: { correct: [options[idx].id], explanation: `Termina ${labels[idx].toLowerCase()}.` },
    };
  }
  if (mode === 'count') {
    const len = randInt(rng, 5 + lvl, 7 + lvl * 2);
    const notes = melody(rng, len);
    const wrong = [len - 1, len + 1, len + 2].map(String);
    const { options, correctId } = mcqFrom(rng, String(len), wrong);
    return {
      ...base,
      prompt: '¿Cuántas notas sonaron?',
      options,
      media: { game: 'ear' },
      tv_media: { ear: { mode: 'count', seed, clips: [{ instrument: 'Campanas', notes, bpm: 90 }] } },
      key: { correct: [correctId], explanation: `Sonaron ${len} notas.` },
    };
  }
  // genre
  const styles = [
    { style: 'parranda', label: 'Parranda decembrina (güiro, bajo saltarín)' },
    { style: 'kpop', label: 'Pop electrónico (bombo constante, sintetizadores brillantes)' },
    { style: 'arcade', label: 'Música de videojuego retro (ondas cuadradas)' },
    { style: 'misterio', label: 'Suspenso (pulsos lentos, ambiente)' },
    { style: 'navidad', label: 'Villancico con campanas' },
  ] as const;
  const chosen = pick(rng, styles);
  const wrong = sample(rng, styles.filter((s) => s.style !== chosen.style).map((s) => s.label), 3);
  const { options, correctId } = mcqFrom(rng, chosen.label, wrong);
  return {
    ...base,
    prompt: '¿Qué estilo musical está sonando?',
    options,
    media: { game: 'ear' },
      tv_media: { ear: { mode: 'genre', seed, clips: [{ instrument: 'style', notes: [], bpm: 0, style: chosen.style }] } },
    key: { correct: [correctId], explanation: `Era: ${chosen.label}.` },
  };
}

/** Ritmos para la ronda K-pop: se escucha un patrón y se elige su notación. */
export function genRhythm(seed: number, difficulty: Difficulty): CustomQuestion {
  const rng = mulberry32(seed);
  const lvl = DIFF_LEVEL[difficulty];
  const steps = lvl >= 2 ? 8 : 6;
  const make = () => {
    const p = Array.from({ length: steps }, (_, i) => (i === 0 ? 1 : rng() < 0.5 ? 1 : 0));
    return p;
  };
  const target = make();
  const toStr = (p: number[]) => p.map((x) => (x ? '●' : '○')).join(' ');
  const variants = new Set<string>([toStr(target)]);
  const wrong: string[] = [];
  let guard = 0;
  while (wrong.length < 3 && guard++ < 200) {
    // Distractores cercanos: cambian 1 o 2 golpes (más difícil = más parecidos).
    const p = target.slice();
    const flips = lvl >= 2 ? 1 : randInt(rng, 1, 2);
    for (let f = 0; f < flips; f++) {
      const i = randInt(rng, 1, steps - 1);
      p[i] = p[i] ? 0 : 1;
    }
    const s = toStr(p);
    if (!variants.has(s)) {
      variants.add(s);
      wrong.push(s);
    }
  }
  const { options, correctId } = mcqFrom(rng, toStr(target), wrong);
  const notes = target.map((x, i) => (x ? { n: 'C2', d: '16n', t: i * 0.5 } : null)).filter(Boolean) as EarClip['notes'];
  return {
    kind: 'mcq',
    category: 'kpop',
    difficulty,
    prompt: 'Escucha el ritmo dos veces. ¿Cuál es su patrón? (● golpe, ○ silencio)',
    options,
    time_limit_s: 20,
    media: { game: 'ear' },
    tv_media: {
      ear: {
        mode: 'rhythm',
        seed,
        clips: [
          { instrument: 'drum', drum: true, notes, bpm: 110, label: 'Escucha' },
          { instrument: 'drum', drum: true, notes, bpm: 110, label: 'Otra vez' },
        ],
      },
    },
    key: { correct: [correctId], explanation: `El patrón era ${toStr(target)}.` },
  };
}

// ---------------------------------------------------------------------------
// Reflejos (se juegan en cada celular; puntos por niveles en el servidor)
// ---------------------------------------------------------------------------
export function genReflexGolden(seed: number, difficulty: Difficulty): CustomQuestion {
  const lvl = DIFF_LEVEL[difficulty];
  return {
    kind: 'reflex',
    scope: 'participant',
    category: 'reflejos',
    difficulty,
    prompt: 'Toca SOLO cuando aparezca el buñuelo dorado. ¡Cuidado con los distractores!',
    time_limit_s: 15,
    media: { game: 'reflex', reflex: { variant: 'golden', seed, distractors: [1, 2, 3, 4][lvl] } },
    key: { variant: 'golden', explanation: 'Puntos por niveles de tiempo de reacción medidos en cada celular.' },
  };
}

export function genOddOne(seed: number, difficulty: Difficulty): CustomQuestion {
  const rng = mulberry32(seed);
  const lvl = DIFF_LEVEL[difficulty];
  const pairs: [string, string][] = [
    ['🎄', '🌲'],
    ['⭐', '🌟'],
    ['🔔', '🛎️'],
    ['🍪', '🥠'],
    ['🎁', '📦'],
    ['🧦', '🧤'],
    ['🐢', '🐊'],
    ['🍓', '🍒'],
    ['🌙', '🌛'],
    ['😀', '😃'],
    ['🙂', '🙃'],
    ['🐸', '🐢'],
  ];
  // A mayor dificultad, pares más parecidos (al final de la lista) y cuadrícula más grande.
  const pool = lvl >= 2 ? pairs.slice(6) : pairs.slice(0, 8);
  const [common, odd] = pick(rng, pool);
  const cols = [4, 5, 5, 6][lvl];
  const total = cols * cols;
  const cell = randInt(rng, 0, total - 1);
  const icons = Array.from({ length: total }, (_, i) => (i === cell ? odd : common));
  return {
    kind: 'reflex',
    scope: 'participant',
    category: 'reflejos',
    difficulty,
    prompt: '¡Encuentra el diferente y tócalo lo más rápido posible!',
    time_limit_s: 20,
    media: { game: 'reflex', reflex: { variant: 'oddone', seed, grid: { cols, icons } } },
    key: { variant: 'oddone', cell, explanation: `El diferente era ${odd}, en la casilla ${cell + 1}.` },
  };
}

/** Duración estimada (s) de los clips de oído musical, para la fase de escucha. */
export function earSeconds(clips: EarClip[]): number {
  return clips.reduce((sum, c) => {
    if (c.style) return sum + 7.6;
    const beats = c.notes.reduce((m, n) => Math.max(m, n.t + (n.d === '4n' ? 1 : 0.5)), 0);
    return sum + (beats * 60) / (c.bpm || 100) + 1.45;
  }, 0);
}

export function generate(gen: GeneratorId, seed: number, difficulty: Difficulty): CustomQuestion {
  const q = generateRaw(gen, seed, difficulty);
  if (q.tv_media?.ear) q.media = { ...(q.media ?? {}), memorize_s: Math.ceil(earSeconds(q.tv_media.ear.clips)) + 2 };
  return q;
}

function generateRaw(gen: GeneratorId, seed: number, difficulty: Difficulty): CustomQuestion {
  switch (gen) {
    case 'memory':
      return genMemory(seed, difficulty);
    case 'sequence':
      return genSequence(seed, difficulty);
    case 'ear':
      return genEar(seed, difficulty);
    case 'rhythm':
      return genRhythm(seed, difficulty);
    case 'reflex':
      return genReflexGolden(seed, difficulty);
    case 'oddone':
      return genOddOne(seed, difficulty);
  }
}

/** Retardos del reflejo "buñuelo dorado" (iguales en todos los celulares por la semilla). */
export function reflexTimeline(seed: number, distractors: number) {
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const events: { at: number; type: 'distractor' | 'golden'; icon: string }[] = [];
  let t = 1500 + Math.floor(rng() * 1500);
  for (let i = 0; i < distractors; i++) {
    events.push({ at: t, type: 'distractor', icon: pick(rng, ['burnt', 'coal', 'grinch']) });
    t += 900 + Math.floor(rng() * 1400);
  }
  events.push({ at: t, type: 'golden', icon: 'golden' });
  return events;
}

/** "de" + artículo con contracción: "del regalo", "de la estrella". */
function deArticulo(name: string) {
  const a = articulo(name);
  return a.startsWith('el ') ? `del ${a.slice(3)}` : `de ${a}`;
}
