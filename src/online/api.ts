// Envoltorios de las funciones RPC de Supabase con mensajes en español.
import { supabase } from '../lib/supabase';
import type { CustomQuestion, EventType, PowerupId } from '../game/types';

const MESSAGES: Record<string, string> = {
  ROOM_NOT_FOUND: 'No encontramos esa sala. Revisa el código.',
  ROOM_CLOSED: 'Esa partida ya terminó.',
  NICK_TAKEN: 'Ese apodo ya está en uso en esta sala.',
  NAME_NOT_ALLOWED: 'Ese nombre no está permitido. Prueba otro.',
  BAD_NICKNAME: 'El apodo debe tener entre 2 y 16 caracteres.',
  BAD_TEAM_NAME: 'El nombre del equipo debe tener entre 2 y 24 caracteres.',
  TEAM_FULL: 'Ese equipo ya está completo.',
  TEAMS_LOCKED: 'En esta modalidad los equipos los define el presentador.',
  ONLY_BEFORE_START: 'Solo se puede hacer antes de empezar.',
  NOT_CAPTAIN: 'Solo el capitán del equipo confirma la respuesta.',
  QUESTION_NOT_ACTIVE: 'La pregunta ya está cerrada.',
  TIME_UP: '¡Se acabó el tiempo!',
  ALREADY_ANSWERED: 'Tu equipo ya respondió.',
  INVALID_OPTION: 'Esa opción no está disponible.',
  NO_TEAM: 'Primero únete a un equipo.',
  NO_USES_LEFT: 'Ya no te quedan usos de ese comodín.',
  ALREADY_USED: 'Ya usaste ese comodín en esta pregunta.',
  NOT_FOR_THIS_KIND: 'Ese comodín no sirve en este tipo de reto.',
  NOT_IN_FINAL: 'Los comodines no se usan en la gran final.',
  INVALID_BET: 'La apuesta debe estar entre 0 y la mitad de tus puntos.',
  NOT_BETTING_TIME: 'Aún no es momento de apostar.',
  CAPTAIN_ACTIVE: 'Tu capitán sigue conectado.',
  NOT_HOST: 'Solo el presentador puede hacer esto.',
  HOST_REQUIRES_ACCOUNT: 'El presentador debe iniciar sesión con correo.',
  CLOSE_QUESTION_FIRST: 'Primero cierra la pregunta activa.',
  VERSION_CONFLICT: 'Otro dispositivo cambió la partida. Se actualizó el estado; intenta de nuevo.',
  NOT_OPENED: 'La pregunta aún no se ha abierto.',
  QUESTION_ALREADY_USED: 'Esa pregunta ya se usó.',
  NEEDS_PARTNERS: 'Esa pregunta necesita equipos de al menos dos personas.',
  NEED_TWO_TEAMS: 'Se necesitan al menos dos equipos.',
  NOT_AUTHENTICATED: 'Tu sesión expiró. Recarga la página.',
  NOT_IN_ROOM: 'No estás en esta sala. Vuelve a entrar con el código.',
};

export class GameError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export function friendly(err: unknown): string {
  if (err instanceof GameError) return err.message;
  const msg = (err as { message?: string })?.message ?? String(err);
  const code = Object.keys(MESSAGES).find((k) => msg.includes(k));
  if (code) return MESSAGES[code];
  if (/fetch|network|Failed to/i.test(msg)) return 'Sin conexión. Reintentando…';
  return msg;
}

async function call<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    const code = Object.keys(MESSAGES).find((k) => error.message.includes(k)) ?? 'ERROR';
    throw new GameError(code, MESSAGES[code] ?? error.message);
  }
  return data as T;
}

export const api = {
  // Presentador
  createRoom: (p: { title: string; mode: string; preset: string; settings: Record<string, unknown>; rounds: string[] }) =>
    call<{ room_id: string; code: string }>('host_create_room', {
      p_title: p.title,
      p_mode: p.mode,
      p_preset: p.preset,
      p_settings: p.settings,
      p_rounds: p.rounds,
    }),
  updateSettings: (room: string, patch: Record<string, unknown>) => call('host_update_settings', { p_room: room, p_patch: patch }),
  setRounds: (room: string, rounds: string[]) => call('host_set_rounds', { p_room: room, p_rounds: rounds }),
  setPhase: (room: string, phase: string, expectedVersion?: number) =>
    call<number>('host_set_phase', { p_room: room, p_phase: phase, p_expected_version: expectedVersion ?? null }),
  startRound: (room: string, round: string) => call('host_start_round', { p_room: room, p_round: round }),
  presentBank: (room: string, questionId: string, overrides: Record<string, unknown> = {}) =>
    call<string>('host_present_question', { p_room: room, p_source_id: questionId, p_custom: null, p_overrides: overrides }),
  presentCustom: (room: string, q: CustomQuestion, overrides: Record<string, unknown> = {}) =>
    call<string>('host_present_question_tv', { p_room: room, p_custom: q, p_overrides: overrides }),
  open: (room: string) => call<string>('host_open_question', { p_room: room }),
  close: (room: string) => call('host_close_question', { p_room: room }),
  reveal: (room: string) => call('host_reveal_question', { p_room: room }),
  pause: (room: string) => call('host_pause', { p_room: room }),
  resume: (room: string) => call('host_resume', { p_room: room }),
  adjustTime: (room: string, seconds: number) => call('host_adjust_time', { p_room: room, p_seconds: seconds }),
  award: (room: string, team: string, delta: number, reason: string, key?: string) =>
    call<boolean>('host_award_points', { p_room: room, p_team: team, p_delta: delta, p_reason: reason, p_key: key ?? null }),
  triggerEvent: (room: string, type: EventType, payload: Record<string, unknown> = {}, show = true) =>
    call('host_trigger_event', { p_room: room, p_type: type, p_payload: payload, p_show: show }),
  createTeam: (room: string, t: { name: string; color: string; avatar: string; emblem: string }) =>
    call<string>('host_create_team', { p_room: room, p_name: t.name, p_color: t.color, p_avatar: t.avatar, p_emblem: t.emblem }),
  updateTeam: (team: string, patch: Record<string, unknown>) => call('host_update_team', { p_team: team, p_patch: patch }),
  deleteTeam: (team: string) => call('host_delete_team', { p_team: team }),
  assign: (participant: string, team: string | null, captain = false) =>
    call('host_assign_participant', { p_participant: participant, p_team: team, p_captain: captain }),
  kick: (participant: string) => call('host_kick_participant', { p_participant: participant }),
  shuffle: (room: string, size: number, multigen: boolean) =>
    call<number>('host_shuffle_teams', { p_room: room, p_size: size, p_multigen: multigen }),
  setMusic: (room: string, patch: Record<string, unknown>) => call('host_set_music', { p_room: room, p_patch: patch }),
  upsertQuestion: (item: Record<string, unknown>) => call<string>('host_upsert_question', { p_item: item }),

  // Jugadores y TV
  join: (code: string, nickname: string, avatar: string, generation: string | null) =>
    call<{ room_id: string; participant_id: string; team_id: string | null; code: string }>('join_room', {
      p_code: code,
      p_nickname: nickname,
      p_avatar: avatar,
      p_generation: generation,
    }),
  joinTv: (code: string) => call<string>('join_as_tv', { p_code: code }),
  playerCreateTeam: (room: string, t: { name: string; color: string; avatar: string; emblem: string }) =>
    call<string>('create_team', { p_room: room, p_name: t.name, p_color: t.color, p_avatar: t.avatar, p_emblem: t.emblem }),
  setTeamFamily: (team: string, value: boolean) => call('set_team_family', { p_team: team, p_value: value }),
  joinTeam: (team: string) => call('join_team', { p_team: team }),
  leaveTeam: (room: string) => call('leave_team', { p_room: room }),
  claimCaptain: (room: string) => call('claim_captain', { p_room: room }),
  heartbeat: (room: string) => call('heartbeat', { p_room: room }),
  submit: (gq: string, answer: Record<string, unknown>) => call<{ ok: boolean; revision: number }>('submit_answer', { p_gq: gq, p_answer: answer }),
  usePowerup: (gq: string, powerup: PowerupId) => call<{ removed?: string[]; powerup: string }>('use_powerup', { p_gq: gq, p_powerup: powerup }),
  bet: (room: string, amount: number) => call<number>('place_bet', { p_room: room, p_amount: amount }),
  challengeSecret: (gq: string) => call<string | null>('get_challenge_secret', { p_gq: gq }),
};
