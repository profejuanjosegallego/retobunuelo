// Tipos compartidos por el presentador, la TV, los jugadores y el modo local.

export const PHASES = [
  'LOBBY',
  'TEAM_SELECTION',
  'ROUND_INTRO',
  'QUESTION_PREVIEW',
  'QUESTION_ACTIVE',
  'QUESTION_CLOSED',
  'ANSWER_REVEAL',
  'LEADERBOARD',
  'SPECIAL_EVENT',
  'ROUND_COMPLETE',
  'FINAL_BET',
  'GAME_OVER',
] as const;
export type Phase = (typeof PHASES)[number];

export type ParticipationMode =
  | 'individual'
  | 'madres_hijas'
  | 'parejas'
  | 'amigos'
  | 'aleatorio'
  | 'multigeneracional'
  | 'personalizado';

export type PresetKey = 'expres' | 'parranda' | 'familiar' | 'legendario' | 'infinito' | 'personalizado';
export type Difficulty = 'facil' | 'media' | 'dificil' | 'experta';
export type Generation = 'todas' | 'adultos' | 'jovenes' | 'ninos';
export type BankKind = 'mcq' | 'text' | 'number' | 'mutual' | 'challenge';
export type GameKind = 'mcq' | 'text' | 'number' | 'sequence' | 'reflex' | 'mutual' | 'majority' | 'challenge';
export type CategoryId =
  | 'general'
  | 'ciencia'
  | 'colombia'
  | 'navidad'
  | 'nostalgia'
  | 'juvenil'
  | 'kpop'
  | 'videojuegos'
  | 'logica'
  | 'peliculas'
  | 'emoji'
  | 'aproximacion'
  | 'mutuo'
  | 'retos'
  | 'memoria'
  | 'musica'
  | 'reflejos'
  | 'farandula'
  | 'infantil';

export type TrackId = 'navidad' | 'parranda' | 'kpop' | 'arcade' | 'misterio' | 'final' | 'victoria';

/** Pregunta del banco (fuente de verdad en src/content y en la tabla questions). */
export interface BankQuestion {
  id: string;
  category: CategoryId;
  kind: BankKind;
  difficulty: Difficulty;
  prompt: string;
  options?: { label: string; correct?: boolean }[];
  explanation: string;
  time_limit_s: number;
  generation: Generation;
  age_min: number;
  age_max: number;
  source?: string;
  media?: Record<string, unknown>;
  /** text: {accepted}, number: {value, unit}, mutual: {subtype, majority_prompt}, challenge: {secrets} */
  answer?: Record<string, unknown>;
  pool?: 'main' | 'practice';
  tags?: string[];
}

export interface PublicOption {
  id: string;
  label: string;
}

/** Media pública de una pregunta en juego (sin la respuesta). */
export interface QuestionMedia {
  emoji?: string;
  unit?: string;
  keep_order?: boolean;
  subtype?: 'who' | 'pick';
  /** Generadores procedurales */
  game?: 'memory' | 'ear' | 'sequence' | 'reflex';
  memorize_s?: number;
  memory?: MemoryScene;
  memoryAfter?: MemoryScene;
  ear?: EarSpec;
  sequence?: { colors: number[]; stepMs: number };
  seqLength?: number;
  reflex?: ReflexSpec;
  performer_id?: string;
  performer_team_id?: string;
  has_secret?: boolean;
  challenge?: { type: string; seconds?: number };
  [k: string]: unknown;
}

export interface MemoryScene {
  cols: number;
  rows: number;
  cells: ({ icon: string; color?: string } | null)[];
  numbered?: boolean;
}

export interface EarSpec {
  mode: 'instrument' | 'repeat' | 'tempo' | 'contour' | 'genre' | 'count' | 'rhythm';
  seed: number;
  /** clips a reproducir en orden */
  clips: EarClip[];
}
export interface EarClip {
  instrument: string;
  notes: { n: string; d: string; t: number }[];
  bpm: number;
  label?: string;
  style?: TrackId;
  drum?: boolean;
}

export interface ReflexSpec {
  variant: 'golden' | 'oddone';
  /** golden: ms antes de que aparezca el buñuelo (por semilla) */
  seed: number;
  distractors?: number;
  grid?: { cols: number; icons: string[] };
}

export interface CustomQuestion {
  kind: GameKind;
  scope?: 'team' | 'participant';
  special?: 'final' | 'tiebreak';
  category: CategoryId | string;
  difficulty: Difficulty;
  prompt: string;
  options?: PublicOption[];
  media?: QuestionMedia;
  /** Contenido que solo ve la TV (delataría la respuesta en un celular). */
  tv_media?: QuestionMedia;
  time_limit_s?: number;
  points_base?: number;
  key: AnswerKey;
}

export interface AnswerKey {
  correct?: string[];
  accepted?: string[];
  value?: number;
  unit?: string;
  seq?: number[];
  variant?: string;
  cell?: number;
  explanation?: string;
  source?: string;
  secret?: string;
  teams?: string[];
  [k: string]: unknown;
}

export interface Reveal extends AnswerKey {
  results: { team_id: string; answered: boolean; correct: boolean; points: number; label: string | null }[];
  counts: Record<string, number>;
  majority: string[];
}

// ---------------------------------------------------------------------------
// Filas de Supabase (vista del cliente)
// ---------------------------------------------------------------------------
export interface RoomRow {
  id: string;
  code: string;
  host_id: string;
  title: string;
  participation_mode: ParticipationMode;
  preset: PresetKey;
  phase: Phase;
  phase_started_at: string;
  phase_deadline: string | null;
  paused: boolean;
  paused_remaining_ms: number | null;
  current_round_id: string | null;
  current_game_question_id: string | null;
  active_event: { type: EventType; payload: any; at: string; applied?: boolean } | null;
  armed_events: { type: EventType; payload: any }[];
  status: 'open' | 'finished' | 'archived';
  version: number;
  created_at: string;
}
export interface SettingsRow {
  room_id: string;
  speed_bonus: boolean;
  default_time_s: number;
  difficulty_mix: Record<Difficulty, number>;
  team_max: number;
  players_create_teams: boolean;
  random_events: boolean;
  questions_per_round: number;
}
export interface RoundRow {
  id: string;
  room_id: string;
  round_key: string;
  position: number;
  status: 'pending' | 'active' | 'done';
  questions_planned: number;
}
export interface TeamRow {
  id: string;
  room_id: string;
  name: string;
  color: string;
  avatar: string;
  emblem: string;
  is_solo: boolean;
  /** Marcado por el capitán: "Somos mamá e hija" (preguntas de conocerse). */
  is_family?: boolean;
  score: number;
  streak: number;
  best_streak: number;
  correct_count: number;
  bet_locked: boolean;
  created_at: string;
}
export interface ParticipantRow {
  id: string;
  room_id: string;
  user_id: string;
  role: 'player' | 'tv';
  nickname: string;
  avatar: string;
  generation: 'nino' | 'joven' | 'adulto' | null;
  last_seen_at: string;
  created_at: string;
}
export interface MemberRow {
  participant_id: string;
  team_id: string;
  room_id: string;
  is_captain: boolean;
}
export interface GameQuestionRow {
  id: string;
  room_id: string;
  round_id: string | null;
  position: number;
  source_question_id: string | null;
  kind: GameKind;
  scope: 'team' | 'participant';
  special: 'final' | 'tiebreak' | null;
  category: string;
  difficulty: Difficulty;
  prompt: string;
  options: PublicOption[];
  media: QuestionMedia;
  time_limit_s: number;
  points_base: number;
  status: 'preview' | 'active' | 'closed' | 'revealed';
  opened_at: string | null;
  closes_at: string | null;
  paused_ms: number;
  removed_options: string[];
  modifiers: { type: EventType; payload?: any }[];
  answer_count: number;
  answered_team_ids: string[];
  reveal: Reveal | null;
}
export interface MusicRow {
  room_id: string;
  track: TrackId | null;
  intensity: number;
  master_volume: number;
  music_volume: number;
  sfx_volume: number;
  muted: boolean;
  cue: { id: string; action: string; [k: string]: unknown } | null;
}
export interface ScoreEventRow {
  id: string;
  room_id: string;
  team_id: string;
  game_question_id: string | null;
  delta: number;
  reason: string;
  created_at: string;
}
export interface AchievementRow {
  id: string;
  room_id: string;
  team_id: string;
  award_key: string;
  title: string;
  description: string;
}
export interface GameEventRow {
  id: string;
  room_id: string;
  type: string;
  payload: any;
  created_at: string;
}

export type EventType =
  | 'lluvia'
  | 'natilla'
  | 'grinch'
  | 'dorado'
  | 'milagro'
  | 'racha'
  | 'revancha'
  | 'duelo'
  | 'contra_lider'
  | 'regalo'
  | 'cambio';

export type PowerupId = 'mitad' | 'doble' | 'tiempo';
