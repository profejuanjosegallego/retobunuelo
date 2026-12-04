// Motor del modo de contingencia (sin internet, un solo computador).
// El estado se guarda en localStorage y se transmite a la ventana de TV con
// BroadcastChannel. Usa las mismas reglas de puntuación que el servidor.
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AchievementRow,
  AnswerKey,
  CustomQuestion,
  EventType,
  GameQuestionRow,
  MusicRow,
  Phase,
  PresetKey,
  RoomRow,
  RoundRow,
  TeamRow,
  TrackId,
} from '../game/types';
import { approximationPoints, rankTeams, streakBonus, textMatches } from '../game/scoring';

export interface LocalMark {
  correct?: boolean;
  value?: number;
  text?: string;
}

export interface LocalState {
  room: RoomRow | null;
  rounds: RoundRow[];
  teams: TeamRow[];
  questions: GameQuestionRow[];
  keys: Record<string, AnswerKey>;
  marks: Record<string, LocalMark>;
  bets: Record<string, number>;
  achievements: AchievementRow[];
  music: MusicRow;
  log: { id: string; team_id: string; delta: number; reason: string; at: string }[];
  usedIds: string[];
}

interface Actions {
  newGame: (p: { title: string; preset: PresetKey; rounds: string[]; qpr: number }) => void;
  reset: () => void;
  addTeam: (t: { name: string; color: string; avatar: string; emblem: string }) => void;
  updateTeam: (id: string, patch: Partial<TeamRow>) => void;
  removeTeam: (id: string) => void;
  setPhase: (p: Phase) => void;
  startRound: (roundId: string) => void;
  present: (q: CustomQuestion, sourceId?: string | null, special?: 'final' | 'tiebreak' | null) => void;
  open: () => void;
  close: () => void;
  mark: (teamId: string, m: LocalMark) => void;
  reveal: () => void;
  award: (teamId: string, delta: number, reason: string) => void;
  triggerEvent: (type: EventType) => void;
  pause: () => void;
  resume: () => void;
  adjustTime: (s: number) => void;
  setBet: (teamId: string, amount: number) => void;
  setMusic: (patch: Partial<MusicRow>) => void;
}

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
const nowIso = (offsetMs = 0) => new Date(Date.now() + offsetMs).toISOString();

const defaultMusic = (): MusicRow => ({
  room_id: 'local',
  track: null,
  intensity: 1,
  master_volume: 0.8,
  music_volume: 0.7,
  sfx_volume: 0.9,
  muted: false,
  cue: null,
});

const EMPTY: LocalState = {
  room: null,
  rounds: [],
  teams: [],
  questions: [],
  keys: {},
  marks: {},
  bets: {},
  achievements: [],
  music: defaultMusic(),
  log: [],
  usedIds: [],
};

export const CHANNEL = 'bunuelo-local';
let channel: BroadcastChannel | null = null;
function broadcast(state: LocalState) {
  try {
    channel = channel ?? new BroadcastChannel(CHANNEL);
    channel.postMessage({ type: 'state', state: publicState(state) });
  } catch {
    /* navegadores sin BroadcastChannel: la TV usa el evento storage */
  }
}

/** La TV nunca recibe las claves de respuesta antes de revelar. */
export function publicState(s: LocalState): LocalState {
  return { ...s, keys: {}, marks: {} };
}

function patchRoom(s: LocalState, patch: Partial<RoomRow>): RoomRow {
  return { ...(s.room as RoomRow), ...patch, version: (s.room?.version ?? 0) + 1 };
}

function applyScore(teams: TeamRow[], deltas: Record<string, number>) {
  return teams.map((t) => (deltas[t.id] ? { ...t, score: t.score + deltas[t.id] } : t));
}

export const useLocalGame = create<LocalState & Actions>()(
  persist(
    (set, get) => {
      const commit = (fn: (s: LocalState) => Partial<LocalState>) => {
        set((s) => fn(s));
        broadcast(get());
      };
      return {
        ...EMPTY,
        newGame: ({ title, preset, rounds, qpr }) =>
          commit(() => {
            const roomId = uid();
            return {
              ...EMPTY,
              music: defaultMusic(),
              usedIds: get().usedIds,
              room: {
                id: roomId,
                code: 'LOCAL',
                host_id: 'local',
                title,
                participation_mode: 'personalizado',
                preset,
                phase: 'LOBBY',
                phase_started_at: nowIso(),
                phase_deadline: null,
                paused: false,
                paused_remaining_ms: null,
                current_round_id: null,
                current_game_question_id: null,
                active_event: null,
                armed_events: [],
                status: 'open',
                version: 1,
                created_at: nowIso(),
              },
              rounds: rounds.map((k, i) => ({
                id: uid(),
                room_id: roomId,
                round_key: k,
                position: i + 1,
                status: 'pending',
                questions_planned: k === 'final' ? 1 : qpr,
              })),
            };
          }),
        reset: () => commit(() => ({ ...EMPTY, music: defaultMusic(), usedIds: get().usedIds })),
        addTeam: (t) =>
          commit((s) => ({
            teams: [
              ...s.teams,
              {
                id: uid(),
                room_id: s.room?.id ?? 'local',
                name: t.name.slice(0, 24),
                color: t.color,
                avatar: t.avatar,
                emblem: t.emblem,
                is_solo: false,
                score: 0,
                streak: 0,
                best_streak: 0,
                correct_count: 0,
                bet_locked: false,
                created_at: nowIso(),
              },
            ],
          })),
        updateTeam: (id, patch) => commit((s) => ({ teams: s.teams.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
        removeTeam: (id) => commit((s) => ({ teams: s.teams.filter((t) => t.id !== id) })),
        setPhase: (phase) =>
          commit((s) => {
            const extra: Partial<LocalState> = {};
            let rounds = s.rounds;
            if (phase === 'ROUND_COMPLETE' && s.room?.current_round_id) rounds = rounds.map((r) => (r.id === s.room!.current_round_id ? { ...r, status: 'done' } : r));
            if (phase === 'FINAL_BET') {
              extra.bets = {};
              extra.teams = s.teams.map((t) => ({ ...t, bet_locked: false }));
            }
            if (phase === 'GAME_OVER') extra.achievements = localAchievements(s);
            return {
              ...extra,
              rounds,
              room: patchRoom(s, { phase, phase_started_at: nowIso(), phase_deadline: null, paused: false, paused_remaining_ms: null, status: phase === 'GAME_OVER' ? 'finished' : 'open' }),
            };
          }),
        startRound: (roundId) =>
          commit((s) => ({
            rounds: s.rounds.map((r) => (r.id === roundId ? { ...r, status: 'active' } : r.status === 'active' ? { ...r, status: 'done' } : r)),
            room: patchRoom(s, { current_round_id: roundId, phase: 'ROUND_INTRO', phase_started_at: nowIso(), phase_deadline: null }),
          })),
        present: (q, sourceId = null, special = null) =>
          commit((s) => {
            const id = uid();
            const media = { ...(q.media ?? {}), ...(q.tv_media ?? {}) };
            const row: GameQuestionRow = {
              id,
              room_id: s.room!.id,
              round_id: s.room!.current_round_id,
              position: s.questions.length + 1,
              source_question_id: sourceId,
              kind: q.kind === 'mutual' ? 'mcq' : q.kind,
              scope: 'team',
              special: special ?? q.special ?? null,
              category: q.category,
              difficulty: q.difficulty,
              prompt: q.prompt,
              options: q.options ?? [],
              media,
              time_limit_s: q.time_limit_s ?? 25,
              points_base: q.points_base ?? 1000,
              status: 'preview',
              opened_at: null,
              closes_at: null,
              paused_ms: 0,
              removed_options: [],
              modifiers: [],
              answer_count: 0,
              answered_team_ids: [],
              reveal: null,
            };
            const memo = Number(media.memorize_s ?? 0);
            return {
              questions: [...s.questions, row],
              keys: { ...s.keys, [id]: q.key },
              marks: {},
              usedIds: sourceId ? [...new Set([...s.usedIds, sourceId])] : s.usedIds,
              room: patchRoom(s, { current_game_question_id: id, phase: 'QUESTION_PREVIEW', phase_started_at: nowIso(), phase_deadline: memo ? nowIso(memo * 1000) : null }),
            };
          }),
        open: () =>
          commit((s) => {
            const q = s.questions.find((x) => x.id === s.room?.current_game_question_id);
            if (!q || q.status !== 'preview') return {};
            const mods = q.special ? [] : s.room!.armed_events;
            let extra = 0;
            let removed: string[] = [];
            if (mods.some((m) => m.type === 'natilla')) extra += 15;
            if (mods.some((m) => m.type === 'grinch') && q.options.length >= 3) removed = removeWrong(q, s.keys[q.id], 2);
            const closes = nowIso((q.time_limit_s + extra) * 1000);
            return {
              questions: s.questions.map((x) => (x.id === q.id ? { ...x, status: 'active', opened_at: nowIso(), closes_at: closes, modifiers: mods, removed_options: removed } : x)),
              room: patchRoom(s, { phase: 'QUESTION_ACTIVE', phase_started_at: nowIso(), phase_deadline: closes, armed_events: q.special ? s.room!.armed_events : [] }),
            };
          }),
        close: () =>
          commit((s) => {
            const qid = s.room?.current_game_question_id;
            return {
              questions: s.questions.map((x) => (x.id === qid && x.status === 'active' ? { ...x, status: 'closed' } : x)),
              room: s.room?.phase === 'QUESTION_ACTIVE' ? patchRoom(s, { phase: 'QUESTION_CLOSED', phase_started_at: nowIso(), phase_deadline: null, paused: false }) : s.room,
            };
          }),
        mark: (teamId, m) =>
          commit((s) => {
            const marks = { ...s.marks, [teamId]: { ...s.marks[teamId], ...m } };
            const answered = Object.keys(marks).filter((k) => marks[k].correct != null || marks[k].value != null || marks[k].text);
            const qid = s.room?.current_game_question_id;
            return { marks, questions: s.questions.map((x) => (x.id === qid ? { ...x, answered_team_ids: answered, answer_count: answered.length } : x)) };
          }),
        reveal: () =>
          commit((s) => {
            const q = s.questions.find((x) => x.id === s.room?.current_game_question_id);
            if (!q || q.status === 'revealed') return {};
            const key = s.keys[q.id] ?? {};
            const res = scoreLocal(s, q, key);
            const teams = applyScore(
              s.teams.map((t) => {
                const r = res.results.find((x) => x.team_id === t.id);
                if (!r || q.special || q.kind === 'challenge') return t;
                const streak = r.correct ? t.streak + 1 : 0;
                return { ...t, streak, best_streak: Math.max(t.best_streak, streak), correct_count: t.correct_count + (r.correct ? 1 : 0) };
              }),
              Object.fromEntries(res.results.map((r) => [r.team_id, r.points])),
            );
            const log = [...res.results.filter((r) => r.points).map((r) => ({ id: uid(), team_id: r.team_id, delta: r.points, reason: q.special === 'final' ? 'apuesta final' : 'respuesta', at: nowIso() })), ...s.log];
            return {
              teams,
              log,
              questions: s.questions.map((x) => (x.id === q.id ? { ...x, status: 'revealed', reveal: { ...key, results: res.results, counts: {}, majority: [] } as any } : x)),
              room: patchRoom(s, { phase: 'ANSWER_REVEAL', phase_started_at: nowIso(), phase_deadline: null, active_event: null, paused: false }),
            };
          }),
        award: (teamId, delta, reason) =>
          commit((s) => ({
            teams: applyScore(s.teams, { [teamId]: delta }),
            log: [{ id: uid(), team_id: teamId, delta, reason, at: nowIso() }, ...s.log],
            room: patchRoom(s, {}),
          })),
        triggerEvent: (type) =>
          commit((s) => {
            const q = s.questions.find((x) => x.id === s.room?.current_game_question_id);
            let payload: any = {};
            let teams = s.teams;
            let questions = s.questions;
            let room = s.room!;
            let applied = false;
            const ranked = rankTeams(s.teams);
            if (type === 'revancha') payload = { teams: ranked.slice(Math.ceil(ranked.length / 2)).map((t) => t.id) };
            if (type === 'contra_lider') payload = { leader: ranked[0]?.id };
            if (type === 'duelo' && ranked.length >= 2) {
              let best = [ranked[0], ranked[1]];
              for (let i = 0; i < ranked.length - 1; i++) if (Math.abs(ranked[i].score - ranked[i + 1].score) < Math.abs(best[0].score - best[1].score)) best = [ranked[i], ranked[i + 1]];
              payload = { a: best[0].id, b: best[1].id };
            }
            if (type === 'regalo' && ranked.length) {
              const bottom = ranked.slice(Math.floor(ranked.length / 2));
              const t = bottom[Math.floor(Math.random() * bottom.length)];
              payload = { team_id: t.id, gift: 'puntos' };
              teams = applyScore(teams, { [t.id]: 500 });
              applied = true;
            }
            if (type === 'natilla' && q?.status === 'active') {
              const closes = new Date(new Date(q.closes_at!).getTime() + 15000).toISOString();
              questions = questions.map((x) => (x.id === q.id ? { ...x, closes_at: closes } : x));
              room = { ...room, phase_deadline: closes };
              applied = true;
            }
            if (type === 'grinch' && q?.status === 'active' && q.options.length >= 3) {
              const removed = removeWrong(q, s.keys[q.id], 2);
              questions = questions.map((x) => (x.id === q.id ? { ...x, removed_options: [...x.removed_options, ...removed] } : x));
              applied = true;
            }
            const armed = applied ? room.armed_events : [...room.armed_events.filter((e) => e.type !== type), { type, payload }];
            const show = !['QUESTION_ACTIVE', 'QUESTION_PREVIEW', 'QUESTION_CLOSED', 'FINAL_BET', 'GAME_OVER'].includes(room.phase);
            return {
              teams,
              questions,
              room: {
                ...room,
                armed_events: armed,
                active_event: { type, payload, at: nowIso(), applied },
                phase: show ? 'SPECIAL_EVENT' : room.phase,
                phase_started_at: show ? nowIso() : room.phase_started_at,
                version: room.version + 1,
              },
            };
          }),
        pause: () =>
          commit((s) => (s.room?.paused ? {} : { room: patchRoom(s, { paused: true, paused_remaining_ms: s.room?.phase_deadline ? Math.max(0, new Date(s.room.phase_deadline).getTime() - Date.now()) : null }) })),
        resume: () =>
          commit((s) => {
            if (!s.room?.paused) return {};
            const deadline = s.room.paused_remaining_ms != null ? nowIso(s.room.paused_remaining_ms) : null;
            const qid = s.room.current_game_question_id;
            return {
              questions: s.questions.map((x) => (x.id === qid && x.status === 'active' ? { ...x, closes_at: deadline } : x)),
              room: patchRoom(s, { paused: false, paused_remaining_ms: null, phase_deadline: deadline }),
            };
          }),
        adjustTime: (sec) =>
          commit((s) => {
            if (s.room?.phase !== 'QUESTION_ACTIVE' || !s.room.phase_deadline) return {};
            const d = nowIso(Math.max(3000, new Date(s.room.phase_deadline).getTime() - Date.now() + sec * 1000));
            const qid = s.room.current_game_question_id;
            return { questions: s.questions.map((x) => (x.id === qid ? { ...x, closes_at: d } : x)), room: patchRoom(s, { phase_deadline: d }) };
          }),
        setBet: (teamId, amount) =>
          commit((s) => ({
            bets: { ...s.bets, [teamId]: amount },
            teams: s.teams.map((t) => (t.id === teamId ? { ...t, bet_locked: true } : t)),
          })),
        setMusic: (patch) =>
          commit((s) => ({
            music: { ...s.music, ...patch, cue: patch.cue ? { ...(patch.cue as any), id: uid() } : s.music.cue },
          })),
      };
    },
    { name: 'bunuelo-local-v1' },
  ),
);

function removeWrong(q: GameQuestionRow, key: AnswerKey | undefined, n: number) {
  const correct = key?.correct ?? [];
  return q.options
    .filter((o) => !correct.includes(o.id) && !q.removed_options.includes(o.id))
    .sort(() => Math.random() - 0.5)
    .slice(0, n)
    .map((o) => o.id);
}

/** Puntuación local: el presentador marca aciertos (o ingresa estimaciones y apuestas). */
export function scoreLocal(s: LocalState, q: GameQuestionRow, key: AnswerKey) {
  const mods = q.modifiers ?? [];
  const dorado = mods.some((m) => m.type === 'dorado');
  const lluvia = mods.some((m) => m.type === 'lluvia');
  const racha = mods.some((m) => m.type === 'racha');
  const revancha = mods.find((m) => m.type === 'revancha')?.payload?.teams ?? [];
  const results: { team_id: string; answered: boolean; correct: boolean; points: number; label: string | null }[] = [];

  if (q.kind === 'number') {
    const guesses = s.teams.filter((t) => s.marks[t.id]?.value != null).map((t) => ({ id: t.id, value: Number(s.marks[t.id].value) }));
    const eligible = q.special === 'tiebreak' && key.teams?.length ? guesses.filter((g) => key.teams!.includes(g.id)) : guesses;
    const pts = approximationPoints(Number(key.value), eligible);
    const best = Math.max(0, ...Object.values(pts));
    for (const t of s.teams) {
      const p = pts[t.id] ?? 0;
      const correct = p > 0 && p === best;
      const base = q.special === 'tiebreak' ? (correct ? 100 : 0) : p;
      const mult = !q.special && base > 0 ? Math.min(4, (dorado ? 2 : 1) * (revancha.includes(t.id) ? 2 : 1)) : 1;
      results.push({ team_id: t.id, answered: s.marks[t.id]?.value != null, correct, points: Math.round(base * mult), label: s.marks[t.id]?.value != null ? String(s.marks[t.id].value) : null });
    }
    return { results };
  }

  for (const t of s.teams) {
    const m = s.marks[t.id] ?? {};
    let correct = !!m.correct;
    if (q.kind === 'text' && m.text && m.correct == null) correct = textMatches(m.text, key.accepted ?? []);
    const answered = m.correct != null || !!m.text;
    if (q.special === 'final') {
      const bet = s.bets[t.id] ?? 0;
      results.push({ team_id: t.id, answered, correct, points: correct ? bet : -bet, label: null });
      continue;
    }
    if (q.kind === 'challenge') {
      results.push({ team_id: t.id, answered: false, correct: false, points: 0, label: null });
      continue;
    }
    let points = 0;
    if (correct) {
      const mult = Math.min(4, (dorado ? 2 : 1) * (revancha.includes(t.id) ? 2 : 1));
      points = q.points_base * mult + (lluvia ? 500 : 0);
      const newStreak = t.streak + 1;
      points += streakBonus(newStreak);
      if (racha && newStreak >= 3) points += 750;
    }
    results.push({ team_id: t.id, answered, correct, points, label: m.text ?? null });
  }
  return { results: results.sort((a, b) => b.points - a.points) };
}

function localAchievements(s: LocalState): AchievementRow[] {
  const ranked = rankTeams(s.teams);
  const out: AchievementRow[] = [];
  const add = (key: string, title: string, description: string, teamId?: string) =>
    teamId && out.push({ id: uid(), room_id: s.room?.id ?? 'local', team_id: teamId, award_key: key, title, description });
  add('bunuelo_legendario', 'Buñuelo legendario', 'Campeones absolutos de la noche.', ranked[0]?.id);
  const brain = [...s.teams].sort((a, b) => b.correct_count - a.correct_count)[0];
  if (brain?.correct_count) add('cerebro_navidad', 'Cerebro de la Navidad', 'Más respuestas correctas.', brain.id);
  const streak = [...s.teams].sort((a, b) => b.best_streak - a.best_streak)[0];
  if (streak?.best_streak >= 3) add('parrandero_oficial', 'Parrandero oficial', `Racha de ${streak.best_streak} aciertos seguidos.`, streak.id);
  return out;
}

export const LOCAL_TRACKS: TrackId[] = ['navidad', 'parranda', 'kpop', 'arcade', 'misterio', 'final', 'victoria'];
