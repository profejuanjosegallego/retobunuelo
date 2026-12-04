// Suscripción a una sala: carga el estado persistido y lo mantiene sincronizado
// con Supabase Realtime. Ante cualquier reconexión, recarga todo desde la base
// (la base es la única fuente de verdad: recargar la página nunca pierde nada).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { syncClock } from '../lib/clock';
import type {
  AchievementRow,
  GameEventRow,
  GameQuestionRow,
  MemberRow,
  MusicRow,
  ParticipantRow,
  RoomRow,
  RoundRow,
  ScoreEventRow,
  SettingsRow,
  TeamRow,
} from '../game/types';

export type Role = 'host' | 'tv' | 'player';

export interface RoomData {
  room: RoomRow | null;
  settings: SettingsRow | null;
  rounds: RoundRow[];
  teams: TeamRow[];
  participants: ParticipantRow[];
  members: MemberRow[];
  questions: GameQuestionRow[];
  music: MusicRow | null;
  achievements: AchievementRow[];
  events: GameEventRow[];
  scoreEvents: ScoreEventRow[];
  powerups: { team_id: string; powerup_id: string; uses_left: number }[];
  powerupUses: { team_id: string; game_question_id: string; powerup_id: string; meta: any }[];
  submissions: {
    id: string;
    game_question_id: string;
    team_id: string;
    participant_id: string;
    answer: any;
    elapsed_ms: number;
    revision: number;
    is_correct: boolean | null;
    points: number | null;
    team_scope: boolean;
  }[];
  bets: { team_id: string; amount: number; revealed: boolean; result_delta: number | null }[];
  key: { game_question_id: string; answer: any } | null;
  tvMedia: { game_question_id: string; media: any } | null;
}

const EMPTY: RoomData = {
  room: null,
  settings: null,
  rounds: [],
  teams: [],
  participants: [],
  members: [],
  questions: [],
  music: null,
  achievements: [],
  events: [],
  scoreEvents: [],
  powerups: [],
  powerupUses: [],
  submissions: [],
  bets: [],
  key: null,
  tvMedia: null,
};

type TableKey =
  | 'room'
  | 'settings'
  | 'rounds'
  | 'teams'
  | 'participants'
  | 'members'
  | 'questions'
  | 'music'
  | 'achievements'
  | 'events'
  | 'scoreEvents'
  | 'powerups'
  | 'powerupUses'
  | 'submissions'
  | 'bets'
  | 'key'
  | 'tvMedia';

const TABLES: Record<string, TableKey[]> = {
  game_rooms: ['room', 'key'],
  game_settings: ['settings'],
  game_rounds: ['rounds'],
  teams: ['teams'],
  participants: ['participants'],
  team_members: ['members'],
  game_questions: ['questions', 'key'],
  music_settings: ['music'],
  achievements: ['achievements'],
  game_events: ['events'],
  score_events: ['scoreEvents'],
  team_powerups: ['powerups'],
  powerup_uses: ['powerupUses'],
  submissions: ['submissions'],
  final_bets: ['bets'],
  game_question_tv: ['tvMedia'],
};

export type ConnState = 'connecting' | 'live' | 'reconnecting' | 'offline';

export function useRoom(roomId: string | null, role: Role) {
  const [data, setData] = useState<RoomData>(EMPTY);
  const [conn, setConn] = useState<ConnState>('connecting');
  const [error, setError] = useState<string | null>(null);
  const dataRef = useRef<RoomData>(EMPTY);
  const pending = useRef<Set<TableKey>>(new Set());
  const timer = useRef<number | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const listeners = useRef(new Set<(ev: { event: string; payload: any }) => void>());

  const loaders = useMemo(() => {
    if (!roomId) return null;
    const one = async <T,>(q: PromiseLike<{ data: T | null; error: any }>) => {
      const { data: d, error: e } = await q;
      if (e) throw e;
      return d;
    };
    const fns: Record<TableKey, () => Promise<Partial<RoomData>>> = {
      room: async () => ({ room: await one(supabase.from('game_rooms').select('*').eq('id', roomId).maybeSingle()) as RoomRow | null }),
      settings: async () => ({ settings: (await one(supabase.from('game_settings').select('*').eq('room_id', roomId).maybeSingle())) as SettingsRow }),
      rounds: async () => ({ rounds: ((await one(supabase.from('game_rounds').select('*').eq('room_id', roomId).order('position'))) ?? []) as RoundRow[] }),
      teams: async () => ({ teams: ((await one(supabase.from('teams').select('*').eq('room_id', roomId).order('created_at'))) ?? []) as TeamRow[] }),
      participants: async () => ({
        participants: ((await one(supabase.from('participants').select('*').eq('room_id', roomId).eq('role', 'player').order('created_at'))) ??
          []) as ParticipantRow[],
      }),
      members: async () => ({ members: ((await one(supabase.from('team_members').select('*').eq('room_id', roomId))) ?? []) as MemberRow[] }),
      questions: async () => ({
        questions: ((await one(supabase.from('game_questions').select('*').eq('room_id', roomId).order('position'))) ?? []) as GameQuestionRow[],
      }),
      music: async () => ({ music: (await one(supabase.from('music_settings').select('*').eq('room_id', roomId).maybeSingle())) as MusicRow }),
      achievements: async () => ({ achievements: ((await one(supabase.from('achievements').select('*').eq('room_id', roomId))) ?? []) as AchievementRow[] }),
      events: async () => ({
        events: ((await one(supabase.from('game_events').select('*').eq('room_id', roomId).order('created_at', { ascending: false }).limit(30))) ??
          []) as GameEventRow[],
      }),
      scoreEvents: async () =>
        role === 'player'
          ? {}
          : {
              scoreEvents: ((await one(
                supabase.from('score_events').select('*').eq('room_id', roomId).order('created_at', { ascending: false }).limit(200),
              )) ?? []) as ScoreEventRow[],
            },
      powerups: async () => ({ powerups: ((await one(supabase.from('team_powerups').select('*').eq('room_id', roomId))) ?? []) as any[] }),
      powerupUses: async () => ({ powerupUses: ((await one(supabase.from('powerup_uses').select('*').eq('room_id', roomId))) ?? []) as any[] }),
      submissions: async () => {
        if (role === 'tv') return {};
        const gq = dataRef.current.room?.current_game_question_id;
        if (!gq) return { submissions: [] };
        return { submissions: ((await one(supabase.from('submissions').select('*').eq('game_question_id', gq))) ?? []) as any[] };
      },
      bets: async () => (role === 'tv' ? {} : { bets: ((await one(supabase.from('final_bets').select('*').eq('room_id', roomId))) ?? []) as any[] }),
      key: async () => {
        if (role !== 'host') return {};
        const gq = dataRef.current.room?.current_game_question_id;
        if (!gq) return { key: null };
        return { key: (await one(supabase.from('game_question_keys').select('*').eq('game_question_id', gq).maybeSingle())) as any };
      },
      tvMedia: async () => {
        if (role === 'player') return {};
        const gq = dataRef.current.room?.current_game_question_id;
        if (!gq) return { tvMedia: null };
        return { tvMedia: (await one(supabase.from('game_question_tv').select('*').eq('game_question_id', gq).maybeSingle())) as any };
      },
    };
    return fns;
  }, [roomId, role]);

  const apply = useCallback((patch: Partial<RoomData>) => {
    dataRef.current = { ...dataRef.current, ...patch };
    setData(dataRef.current);
  }, []);

  const reload = useCallback(
    async (keys?: TableKey[]) => {
      if (!loaders) return;
      try {
        // La sala primero: submissions y key dependen de la pregunta actual.
        const list = keys ?? (Object.keys(loaders) as TableKey[]);
        if (list.includes('room')) apply(await loaders.room());
        const rest = list.filter((k) => k !== 'room');
        const patches = await Promise.all(rest.map((k) => loaders[k]()));
        apply(Object.assign({}, ...patches));
        setError(null);
      } catch (e: any) {
        setError(e?.message ?? String(e));
      }
    },
    [loaders, apply],
  );

  const schedule = useCallback(
    (keys: TableKey[]) => {
      keys.forEach((k) => pending.current.add(k));
      if (timer.current) return;
      timer.current = window.setTimeout(() => {
        timer.current = null;
        const ks = [...pending.current];
        pending.current.clear();
        // Si cambió la pregunta actual, también hay que refrescar respuestas y clave.
        if (ks.includes('room')) ks.push('submissions', 'key', 'powerupUses', 'tvMedia');
        reload([...new Set(ks)]);
      }, 120);
    },
    [reload],
  );

  useEffect(() => {
    if (!roomId || !loaders) return;
    let disposed = false;
    setConn('connecting');
    syncClock().catch(() => undefined);
    reload();

    const channel = supabase.channel(`room-${roomId}-${role}-${Math.random().toString(36).slice(2, 7)}`, {
      config: { broadcast: { self: false } },
    });
    for (const table of Object.keys(TABLES)) {
      channel.on(
        'postgres_changes' as any,
        { event: '*', schema: 'public', table, filter: table === 'game_rooms' ? `id=eq.${roomId}` : `room_id=eq.${roomId}` },
        (payload: any) => {
          // Aplicación optimista de la fila de la sala para transiciones instantáneas.
          if (table === 'game_rooms' && payload.new && payload.new.id) {
            const prevGq = dataRef.current.room?.current_game_question_id;
            apply({ room: payload.new as RoomRow });
            if (payload.new.current_game_question_id !== prevGq) schedule(['submissions', 'key', 'questions', 'powerupUses', 'tvMedia']);
            return;
          }
          schedule(TABLES[table]);
        },
      );
    }
    channel.on('broadcast', { event: '*' }, (msg) => {
      listeners.current.forEach((l) => l({ event: msg.event, payload: msg.payload }));
    });
    channel.subscribe((status) => {
      if (disposed) return;
      if (status === 'SUBSCRIBED') {
        setConn('live');
        reload(); // recuperación completa tras (re)conectar
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        setConn('reconnecting');
      } else if (status === 'CLOSED') {
        setConn('offline');
      }
    });
    channelRef.current = channel;

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        syncClock().catch(() => undefined);
        reload();
      }
    };
    const onOnline = () => {
      setConn('reconnecting');
      reload();
    };
    const onOffline = () => setConn('offline');
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    // Red de seguridad: refresco periódico liviano por si se pierde algún evento.
    const poll = window.setInterval(() => reload(['room', 'teams', 'questions']), 20000);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.clearInterval(poll);
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [roomId, role, loaders, reload, schedule, apply]);

  const broadcast = useCallback((event: string, payload: Record<string, unknown>) => {
    channelRef.current?.send({ type: 'broadcast', event, payload });
  }, []);
  const onBroadcast = useCallback((fn: (ev: { event: string; payload: any }) => void) => {
    listeners.current.add(fn);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);

  const derived = useMemo(() => {
    const raw = data.questions.find((x) => x.id === data.room?.current_game_question_id) ?? null;
    // La TV y el presentador reciben además el contenido exclusivo de pantalla.
    const q =
      raw && data.tvMedia && data.tvMedia.game_question_id === raw.id ? { ...raw, media: { ...raw.media, ...data.tvMedia.media } } : raw;
    const round = data.rounds.find((r) => r.id === data.room?.current_round_id) ?? null;
    return { question: q, round };
  }, [data]);

  return { ...data, ...derived, conn, error, reload, broadcast, onBroadcast };
}

export type RoomHook = ReturnType<typeof useRoom>;
