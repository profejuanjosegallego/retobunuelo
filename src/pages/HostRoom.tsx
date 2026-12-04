// Panel de control del presentador durante la partida.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bot,
  ChevronRight,
  Crown,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Minus,
  Music2,
  Pause,
  Play as PlayIcon,
  Plus,
  RefreshCw,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
  UserMinus,
  Users,
} from 'lucide-react';
import { onlineConfigured, siteUrl, supabase } from '../lib/supabase';
import { api, friendly } from '../online/api';
import { useRoom, type RoomHook } from '../online/useRoom';
import { roundDef, MODE_BY_KEY, PRESET_BY_KEY, ROUNDS } from '../game/rounds';
import { EVENTS } from '../game/events';
import { oppositeGeneration, pickNext } from '../game/selector';
import { generate } from '../game/generators';
import type { BankQuestion, EventType, GameQuestionRow, Generation, Difficulty } from '../game/types';
import type { GeneratorId } from '../game/rounds';
import { cacheBank, loadBankFromSupabase, rememberUsed, usedHistory } from '../content/bankSource';
import { Avatar, AVATARS, Emblem, EMBLEMS, TEAM_COLORS } from '../ui/avatars';
import { ConnBadge, DIFF_COLOR, DIFF_LABEL, Leaderboard, QR, TimerRing, Toasts, useCountdown, useToasts } from '../ui/widgets';
import { CATEGORY_LABEL, OPTION_STYLE } from '../views/shared';
import { TRACK_INFO } from '../audio/tracks';
import { rankTeams } from '../game/scoring';
import { serverNow } from '../lib/clock';
import { OfflineNotice } from './Play';
import { Loading } from '../App';

type Tab = 'equipos' | 'rondas' | 'eventos' | 'puntos' | 'musica' | 'banco' | 'bitacora';

export default function HostRoom() {
  const { roomId = '' } = useParams();
  if (!onlineConfigured) return <OfflineNotice />;
  return <HostRoomInner roomId={roomId} />;
}

function HostRoomInner({ roomId }: { roomId: string }) {
  const room = useRoom(roomId, 'host');
  const [bank, setBank] = useState<BankQuestion[] | null>(null);
  const [bankErr, setBankErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>('equipos');
  const [autopilot, setAutopilot] = useState(true);
  const [showKey, setShowKey] = useState(true);
  const [suggestion, setSuggestion] = useState<EventType | null>(null);
  const toasts = useToasts();
  const history = useRef(usedHistory());

  useEffect(() => {
    loadBankFromSupabase()
      .then((b) => {
        setBank(b);
        cacheBank(b); // copia para el modo sin internet
      })
      .catch((e) => setBankErr(friendly(e)));
  }, []);

  const run = useCallback(
    async (label: string, fn: () => Promise<unknown>) => {
      if (busy) return;
      setBusy(true);
      try {
        await fn();
      } catch (e: any) {
        toasts.push(`${label}: ${friendly(e)}`, '#ef4444');
        if (e?.code === 'VERSION_CONFLICT') room.reload();
      } finally {
        setBusy(false);
      }
    },
    [busy, room, toasts],
  );

  const r = room.room;
  const rounds = useMemo(() => [...room.rounds].sort((a, b) => a.position - b.position), [room.rounds]);
  const currentRound = room.round;
  const rd = roundDef(currentRound?.round_key);
  const inRound = room.questions.filter((q) => q.round_id === currentRound?.id && !q.special);
  const finalQ = room.questions.filter((q) => q.round_id === currentRound?.id && q.special === 'final');
  const nextRound = rounds.find((x) => x.status === 'pending');
  const usedIds = useMemo(() => {
    const s = new Set(history.current);
    room.questions.forEach((q) => q.source_question_id && s.add(q.source_question_id));
    return s;
  }, [room.questions]);
  const activeBank = useMemo(() => (bank ?? []).filter((q) => (q as any).active !== false), [bank]);
  // Sin ningún equipo de 2 o más, "¿Qué tanto nos conocemos?" se juega como en el modo individual
  // (el servidor hace lo mismo en host_present_question).
  // Con algún equipo de una persona tampoco hay preguntas "¿quién del equipo…?".
  const { noPartners, anySolo, family } = useMemo(() => {
    const counts = new Map<string, number>();
    room.members.forEach((m) => counts.set(m.team_id, (counts.get(m.team_id) ?? 0) + 1));
    const sizes = [...counts.values()];
    return {
      noPartners: !sizes.some((n) => n >= 2),
      anySolo: sizes.some((n) => n === 1),
      family: room.teams.some((t) => t.is_family && (counts.get(t.id) ?? 0) >= 2),
    };
  }, [room.members, room.teams]);
  const individual = r?.participation_mode === 'individual';
  const majorityMode = individual || noPartners || anySolo;

  // --------------------------------------------------------------------
  // Selección y presentación de preguntas
  // --------------------------------------------------------------------
  const lastGeneration = useMemo((): Generation | undefined => {
    const last = [...inRound].reverse().find((q) => q.source_question_id);
    return last ? activeBank.find((b) => b.id === last.source_question_id)?.generation : undefined;
  }, [inRound, activeBank]);

  const presentBank = useCallback(
    async (q: BankQuestion, overrides: Record<string, unknown> = {}) => {
      if (!r) return;
      const ov = { ...overrides };
      if (q.kind === 'challenge' && !ov.performer_id) {
        // Turno rotativo entre equipos; actúa un integrante al azar.
        const teams = rankTeams(room.teams).reverse();
        const challengesSoFar = room.questions.filter((x) => x.kind === 'challenge').length;
        const team = teams[challengesSoFar % Math.max(1, teams.length)];
        if (team) {
          const mem = room.members.filter((m) => m.team_id === team.id);
          const m = mem[Math.floor(Math.random() * mem.length)];
          ov.performer_team_id = team.id;
          if (m) ov.performer_id = m.participant_id;
        }
      }
      await api.presentBank(r.id, q.id, ov);
      rememberUsed([q.id]);
      history.current.add(q.id);
    },
    [r, room.teams, room.members, room.questions],
  );

  const presentGenerated = useCallback(
    async (gen: GeneratorId, difficulty: Difficulty) => {
      if (!r) return;
      await api.presentCustom(r.id, generate(gen, Math.floor(Math.random() * 2 ** 31), difficulty));
    },
    [r],
  );

  const presentNext = useCallback(async () => {
    if (!r || !currentRound) return;
    if (!bank && !rd.onlyGenerators) throw new Error('El banco de preguntas aún no carga.');
    const forceGeneration = r.armed_events?.some((e) => e.type === 'cambio') ? oppositeGeneration(lastGeneration) : undefined;
    const pick = pickNext({
      round: rd,
      indexInRound: inRound.length,
      plannedInRound: currentRound.questions_planned,
      mix: room.settings?.difficulty_mix,
      usedIds,
      bank: activeBank,
      forceGeneration,
      lastGeneration,
      individual: majorityMode,
      family,
      hasPhones: true,
    });
    if (pick.type === 'none') {
      toasts.push('No quedan preguntas nuevas para esta ronda. Pasa a la siguiente o elige manualmente.', '#f59e0b', 6000);
      return;
    }
    if (pick.type === 'bank') await presentBank(pick.question, rd.key === 'final' ? { special: 'final' } : {});
    else await presentGenerated(pick.generator, pick.difficulty);
  }, [r, currentRound, bank, rd, inRound.length, room.settings, usedIds, activeBank, lastGeneration, majorityMode, family, presentBank, presentGenerated, toasts]);

  const tiedTop = useMemo(() => {
    const ranked = rankTeams(room.teams);
    return ranked.filter((t) => t.rank === 1);
  }, [room.teams]);

  const presentTiebreak = useCallback(async () => {
    const pool = activeBank.filter((q) => q.kind === 'number' && !usedIds.has(q.id));
    const q = pool[Math.floor(Math.random() * pool.length)];
    if (!q) throw new Error('No hay preguntas de aproximación para desempatar.');
    await presentBank(q, { special: 'tiebreak', tied_team_ids: tiedTop.map((t) => t.id) });
  }, [activeBank, usedIds, presentBank, tiedTop]);

  // --------------------------------------------------------------------
  // Acción principal según la fase
  // --------------------------------------------------------------------
  const primary = useMemo((): { label: string; act: () => Promise<unknown> } | null => {
    if (!r) return null;
    const id = r.id;
    const roundDone = currentRound ? inRound.length >= currentRound.questions_planned : true;
    const isFinalRound = rd.key === 'final';
    switch (r.phase) {
      case 'LOBBY':
        if (!individual) return { label: 'Formar equipos', act: () => api.setPhase(id, 'TEAM_SELECTION', r.version) };
        return nextRound ? { label: `Empezar: ${roundDef(nextRound.round_key).title}`, act: () => api.startRound(id, nextRound.id) } : null;
      case 'TEAM_SELECTION':
        return nextRound ? { label: `Empezar: ${roundDef(nextRound.round_key).title}`, act: () => api.startRound(id, nextRound.id) } : null;
      case 'ROUND_INTRO':
        if (isFinalRound) return { label: 'Abrir apuestas', act: () => api.setPhase(id, 'FINAL_BET', r.version) };
        return { label: 'Primera pregunta', act: presentNext };
      case 'QUESTION_PREVIEW':
        return { label: 'Abrir respuestas', act: () => api.open(id) };
      case 'QUESTION_ACTIVE':
        return { label: 'Cerrar respuestas', act: () => api.close(id) };
      case 'QUESTION_CLOSED':
        return { label: 'Revelar respuesta', act: () => api.reveal(id) };
      case 'ANSWER_REVEAL':
        if (room.question?.special === 'final') {
          if (tiedTop.length > 1) return { label: 'Desempate por aproximación', act: presentTiebreak };
          return { label: '¡Coronar campeones!', act: () => api.setPhase(id, 'GAME_OVER', r.version) };
        }
        if (room.question?.special === 'tiebreak') {
          if (tiedTop.length > 1) return { label: 'Otro desempate', act: presentTiebreak };
          return { label: '¡Coronar campeones!', act: () => api.setPhase(id, 'GAME_OVER', r.version) };
        }
        return { label: 'Ver clasificación', act: () => api.setPhase(id, 'LEADERBOARD', r.version) };
      case 'LEADERBOARD':
      case 'SPECIAL_EVENT':
        if (isFinalRound) return finalQ.length ? { label: '¡Coronar campeones!', act: () => api.setPhase(id, 'GAME_OVER', r.version) } : { label: 'Abrir apuestas', act: () => api.setPhase(id, 'FINAL_BET', r.version) };
        if (!roundDone) return { label: 'Siguiente pregunta', act: presentNext };
        return { label: 'Cerrar ronda', act: () => api.setPhase(id, 'ROUND_COMPLETE', r.version) };
      case 'ROUND_COMPLETE':
        if (nextRound) return { label: `Siguiente: ${roundDef(nextRound.round_key).title}`, act: () => api.startRound(id, nextRound.id) };
        return { label: '¡Coronar campeones!', act: () => api.setPhase(id, 'GAME_OVER', r.version) };
      case 'FINAL_BET':
        return { label: 'Pregunta final', act: presentNext };
      case 'GAME_OVER':
        return null;
    }
    return null;
  }, [r, currentRound, inRound.length, rd.key, individual, nextRound, presentNext, room.question?.special, tiedTop.length, presentTiebreak, finalQ.length]);

  // --------------------------------------------------------------------
  // Piloto automático: abre tras la vista previa y cierra al acabarse el tiempo.
  // --------------------------------------------------------------------
  const autoRef = useRef<string>('');
  useEffect(() => {
    if (!autopilot || !r || r.paused) return;
    const q = room.question;
    const id = window.setInterval(() => {
      const now = serverNow();
      if (r.phase === 'QUESTION_PREVIEW' && q && q.kind !== 'challenge') {
        const due = r.phase_deadline ? new Date(r.phase_deadline).getTime() + 400 : new Date(r.phase_started_at).getTime() + 4500;
        const key = `open:${q.id}`;
        if (now >= due && autoRef.current !== key) {
          autoRef.current = key;
          api.open(r.id).catch(() => undefined);
        }
      }
      if (r.phase === 'QUESTION_ACTIVE' && q && r.phase_deadline) {
        const key = `close:${q.id}`;
        const timeUp = now >= new Date(r.phase_deadline).getTime() + 1600 + (room.powerupUses.some((u) => u.game_question_id === q.id && u.powerup_id === 'tiempo') ? 10000 : 0);
        const everyone =
          q.kind !== 'challenge' &&
          (q.scope === 'team' ? room.teams.length > 0 && q.answered_team_ids.length >= room.teams.length : room.participants.length > 0 && q.answer_count >= room.participants.length);
        if ((timeUp || everyone) && autoRef.current !== key) {
          autoRef.current = key;
          api.close(r.id).catch(() => undefined);
        }
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [autopilot, r, room.question, room.teams.length, room.participants.length, room.powerupUses]);

  // Piloto automático, segunda parte: revela, muestra la clasificación, pasa a la siguiente
  // pregunta, cierra la ronda y arranca la siguiente sin que el presentador toque nada.
  // Se detiene en la final (apuestas), en los desempates y en los retos (que califica el presentador).
  const AUTO_STEPS: Record<string, { ok: (label: string) => boolean; ms: number }> = {
    ROUND_INTRO: { ok: (l) => l === 'Primera pregunta', ms: 6000 },
    QUESTION_CLOSED: { ok: (l) => l === 'Revelar respuesta', ms: 1500 },
    ANSWER_REVEAL: { ok: (l) => l === 'Ver clasificación', ms: 7000 },
    LEADERBOARD: { ok: (l) => l === 'Siguiente pregunta' || l === 'Cerrar ronda', ms: 6000 },
    ROUND_COMPLETE: { ok: (l) => l.startsWith('Siguiente: '), ms: 10000 },
  };
  const autoStepRef = useRef('');
  useEffect(() => {
    if (!autopilot || !r || r.paused || !primary || busy) return;
    const step = AUTO_STEPS[r.phase];
    if (!step || !step.ok(primary.label)) return;
    if (r.phase === 'QUESTION_CLOSED' && room.question?.kind === 'challenge') return;
    const key = `${r.phase}:${r.phase_started_at}`;
    if (autoStepRef.current === key) return;
    const wait = Math.max(0, new Date(r.phase_started_at).getTime() + step.ms - serverNow());
    const t = window.setTimeout(() => {
      autoStepRef.current = key;
      run(primary.label, primary.act);
    }, wait);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autopilot, r?.phase, r?.phase_started_at, r?.paused, primary, busy, room.question?.kind]);

  // Sugerencia de evento sorpresa ocasional.
  useEffect(() => {
    if (r?.phase === 'LEADERBOARD' && room.settings?.random_events && Math.random() < 0.22 && rd.key !== 'final') {
      const pool: EventType[] = ['lluvia', 'dorado', 'natilla', 'grinch', 'revancha', 'duelo', 'contra_lider', 'regalo', 'racha', 'milagro', 'cambio'];
      setSuggestion(pool[Math.floor(Math.random() * pool.length)]);
    } else if (r?.phase !== 'LEADERBOARD') setSuggestion(null);
  }, [r?.phase, room.settings?.random_events, rd.key]);

  if (!r) return <Loading text="Cargando partida…" />;
  const tvUrl = `${siteUrl()}/tv/${r.code}`;
  const joinUrl = `${siteUrl()}/play/${r.code}`;

  return (
    <div className="min-h-full bg-night text-cream">
      <Toasts items={toasts.items} />
      <header className="sticky top-0 z-30 flex flex-wrap items-center gap-2 border-b border-white/10 bg-night-2/95 px-3 py-2 backdrop-blur">
        <Link to="/host" className="btn-game btn-ghost btn-sm" aria-label="Volver">
          <ArrowLeft size={16} />
        </Link>
        <div className="font-display text-2xl tracking-widest text-gold-2">{r.code}</div>
        <div className="hidden min-w-0 flex-1 truncate text-sm text-cream/70 md:block">
          {r.title} · {MODE_BY_KEY[r.participation_mode].title} · {PRESET_BY_KEY[r.preset].title}
        </div>
        <span className="chip">{r.phase}</span>
        <ConnBadge conn={room.conn} />
        <a className="btn-game btn-blue btn-sm" href={tvUrl} target="_blank" rel="noreferrer">
          <ExternalLink size={16} /> Abrir TV
        </a>
        <button className={`btn-game btn-sm ${autopilot ? 'btn-green' : 'btn-ghost'}`} onClick={() => setAutopilot(!autopilot)} title="Abre, cierra y revela las preguntas, y pasa a la siguiente sin tocar nada (se detiene solo en la final)">
          <Bot size={16} /> Piloto {autopilot ? 'ON' : 'OFF'}
        </button>
        {r.paused ? (
          <button className="btn-game btn-sm" onClick={() => run('Reanudar', () => api.resume(r.id))}>
            <PlayIcon size={16} /> Reanudar
          </button>
        ) : (
          <button className="btn-game btn-ghost btn-sm" onClick={() => run('Pausar', () => api.pause(r.id))}>
            <Pause size={16} /> Pausa
          </button>
        )}
      </header>

      <div className="grid gap-3 p-3 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="flex flex-col gap-3">
          {/* Control del flujo */}
          <div className="panel flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="font-display text-xl" style={{ color: rd.accent }}>
                {currentRound ? `Ronda ${currentRound.position}: ${rd.title}` : 'Sala de espera'}
              </div>
              {currentRound && rd.key !== 'final' && (
                <span className="chip">
                  Pregunta {inRound.length}/{currentRound.questions_planned >= 50 ? '∞' : currentRound.questions_planned}
                </span>
              )}
              <button className="btn-game btn-ghost btn-sm ml-auto" onClick={() => room.reload()} title="Recargar estado">
                <RefreshCw size={14} />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {primary && (
                <button className="btn-game text-xl" disabled={busy} onClick={() => run(primary.label, primary.act)}>
                  {primary.label} <ChevronRight />
                </button>
              )}
              {r.phase === 'ANSWER_REVEAL' && !room.question?.special && currentRound && inRound.length < currentRound.questions_planned && (
                <button className="btn-game btn-plum" disabled={busy} onClick={() => run('Siguiente', presentNext)}>
                  Saltar clasificación: siguiente pregunta
                </button>
              )}
              {['LEADERBOARD', 'SPECIAL_EVENT', 'ROUND_INTRO'].includes(r.phase) && rd.key !== 'final' && currentRound && inRound.length >= currentRound.questions_planned && (
                <button className="btn-game btn-plum" disabled={busy} onClick={() => run('Pregunta extra', presentNext)}>
                  Pregunta extra
                </button>
              )}
              {r.phase === 'QUESTION_PREVIEW' && (
                <button className="btn-game btn-ghost" disabled={busy} onClick={() => run('Cambiar', presentNext)} title="Descarta esta pregunta y trae otra">
                  <Shuffle size={18} /> Otra pregunta
                </button>
              )}
              {r.phase === 'ANSWER_REVEAL' && (
                <button className="btn-game btn-ghost" onClick={() => run('Clasificación', () => api.setPhase(r.id, 'LEADERBOARD', r.version))}>
                  Clasificación
                </button>
              )}
              {r.phase !== 'GAME_OVER' && r.phase !== 'QUESTION_ACTIVE' && (
                <button
                  className="btn-game btn-red btn-sm ml-auto"
                  onClick={() => confirm('¿Terminar la partida ahora y mostrar el podio?') && run('Terminar', () => api.setPhase(r.id, 'GAME_OVER', r.version))}
                >
                  Terminar partida
                </button>
              )}
            </div>
            {suggestion && (
              <div className="flex items-center gap-2 rounded-xl bg-fuchsia-500/15 p-2 text-sm">
                <Sparkles size={16} /> Sugerencia: <b>{EVENTS.find((e) => e.type === suggestion)?.title}</b>
                <button className="btn-game btn-sm ml-auto" onClick={() => run('Evento', () => api.triggerEvent(r.id, suggestion)).then(() => setSuggestion(null))}>
                  Activar
                </button>
                <button className="btn-game btn-ghost btn-sm" onClick={() => setSuggestion(null)}>
                  Ignorar
                </button>
              </div>
            )}
            {bankErr && <div className="text-sm text-red-300">Banco: {bankErr}</div>}
          </div>

          {room.question && ['QUESTION_PREVIEW', 'QUESTION_ACTIVE', 'QUESTION_CLOSED', 'ANSWER_REVEAL'].includes(r.phase) && (
            <QuestionControl room={room} q={room.question} showKey={showKey} setShowKey={setShowKey} run={run} />
          )}

          {(r.phase === 'LOBBY' || r.phase === 'TEAM_SELECTION') && (
            <div className="panel flex flex-wrap items-center gap-4 p-4">
              <QR text={joinUrl} size={150} />
              <div className="flex flex-col gap-1">
                <div className="text-sm text-cream/70">Los jugadores entran en</div>
                <div className="font-display text-xl">{joinUrl}</div>
                <div className="text-sm text-cream/70">Proyecta la TV en:</div>
                <div className="font-mono text-sm">{tvUrl}</div>
                <div className="mt-1 text-sm">
                  <Users className="inline" size={14} /> {room.participants.length} jugadores · {room.teams.length} equipos
                </div>
              </div>
            </div>
          )}

          {r.phase === 'FINAL_BET' && (
            <div className="panel p-4">
              <div className="mb-2 font-display text-xl text-gold-2">Apuestas ({room.teams.filter((t) => t.bet_locked).length}/{room.teams.length})</div>
              {room.teams.map((t) => {
                const b = room.bets.find((x) => x.team_id === t.id);
                return (
                  <div key={t.id} className="flex items-center gap-2 py-1">
                    <Avatar id={t.avatar} size={30} ring={t.color} />
                    <span className="flex-1">{t.name}</span>
                    <span className="text-cream/60">{t.score.toLocaleString('es-CO')} pts</span>
                    <span className="w-24 text-right font-display text-gold-2">{b ? b.amount.toLocaleString('es-CO') : '—'}</span>
                  </div>
                );
              })}
              <p className="mt-2 text-xs text-cream/60">Solo tú ves los montos. Los equipos sin apuesta juegan con 0.</p>
            </div>
          )}

          <div className="panel p-4">
            <div className="mb-2 font-display text-xl text-gold-2">Clasificación</div>
            <Leaderboard teams={room.teams} max={20} />
          </div>
        </div>

        <aside className="flex flex-col gap-3">
          <div className="no-scrollbar flex gap-1 overflow-x-auto">
            {(
              [
                ['equipos', 'Equipos'],
                ['rondas', 'Rondas'],
                ['eventos', 'Eventos'],
                ['puntos', 'Puntos'],
                ['musica', 'Música'],
                ['banco', 'Banco'],
                ['bitacora', 'Bitácora'],
              ] as [Tab, string][]
            ).map(([k, l]) => (
              <button key={k} className={`btn-game btn-sm shrink-0 ${tab === k ? '' : 'btn-ghost'}`} onClick={() => setTab(k)}>
                {l}
              </button>
            ))}
          </div>
          <div className="panel p-3">
            {tab === 'equipos' && <TeamsTab room={room} run={run} />}
            {tab === 'rondas' && (
              <RoundsTab room={room} run={run} bank={activeBank} usedIds={usedIds} presentBank={presentBank} presentGenerated={presentGenerated} />
            )}
            {tab === 'eventos' && <EventsTab room={room} run={run} />}
            {tab === 'puntos' && <PointsTab room={room} run={run} />}
            {tab === 'musica' && <MusicTab room={room} run={run} />}
            {tab === 'banco' && <BankTab bank={bank} setBank={setBank} run={run} />}
            {tab === 'bitacora' && <LogTab room={room} />}
          </div>
        </aside>
      </div>
    </div>
  );
}

type Run = (label: string, fn: () => Promise<unknown>) => Promise<void>;

function QuestionControl({ room, q, showKey, setShowKey, run }: { room: RoomHook; q: GameQuestionRow; showKey: boolean; setShowKey: (v: boolean) => void; run: Run }) {
  const r = room.room!;
  const ms = useCountdown(r.phase_deadline, r.paused ? r.paused_remaining_ms : null);
  const key = room.key?.game_question_id === q.id ? room.key.answer : null;
  const teamsById = Object.fromEntries(room.teams.map((t) => [t.id, t]));
  const partsById = Object.fromEntries(room.participants.map((p) => [p.id, p]));
  const subs = room.submissions.filter((s) => s.game_question_id === q.id);
  const optionLabel = (id: string) => q.options.find((o) => o.id === id)?.label ?? partsById[id]?.nickname ?? id;
  const answerText = (a: any) =>
    a?.option != null ? optionLabel(a.option) : a?.text ?? (a?.value != null ? `${a.value} ${q.media?.unit ?? ''}` : a?.seq ? a.seq.join('-') : a?.ms != null ? `${a.ms} ms${a.false_start ? ' (en falso)' : ''}` : JSON.stringify(a));

  return (
    <div className="panel flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="chip">{CATEGORY_LABEL[q.category] ?? q.category}</span>
        <span className="chip" style={{ color: DIFF_COLOR[q.difficulty] }}>
          {DIFF_LABEL[q.difficulty]}
        </span>
        <span className="chip">{q.kind}</span>
        {q.source_question_id && <span className="chip font-mono">{q.source_question_id}</span>}
        {q.modifiers?.map((m) => (
          <span key={m.type} className="chip text-fuchsia-200">
            {EVENTS.find((e) => e.type === m.type)?.title}
          </span>
        ))}
        <button className="btn-game btn-ghost btn-sm ml-auto" onClick={() => setShowKey(!showKey)} title="Ocultar si alguien mira tu pantalla">
          {showKey ? <EyeOff size={14} /> : <Eye size={14} />} Respuesta
        </button>
      </div>
      <div className="flex items-start gap-3">
        <div className="flex-1">
          {q.media?.emoji && <div className="text-4xl">{String(q.media.emoji)}</div>}
          <div className="font-display text-2xl leading-snug">{q.prompt}</div>
        </div>
        {r.phase === 'QUESTION_ACTIVE' && <TimerRing ms={ms} total={q.time_limit_s} size={80} paused={r.paused} />}
      </div>
      {q.options.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {q.options.map((o, i) => {
            const ok = showKey && key?.correct?.includes(o.id);
            return (
              <div key={o.id} className={`rounded-xl border-2 px-3 py-2 ${ok ? 'border-emerald-400 bg-emerald-500/20' : 'border-white/10'} ${q.removed_options?.includes(o.id) ? 'line-through opacity-40' : ''}`}>
                <span className="mr-2 font-bold" style={{ color: OPTION_STYLE[i].color }}>
                  {OPTION_STYLE[i].name}
                </span>
                {o.label}
              </div>
            );
          })}
        </div>
      )}
      {showKey && key && (
        <div className="rounded-xl bg-emerald-500/10 p-3 text-sm">
          {key.accepted && (
            <div>
              <b>Respuestas aceptadas:</b> {key.accepted.join(' · ')}
            </div>
          )}
          {key.value != null && (
            <div>
              <b>Valor:</b> {Number(key.value).toLocaleString('es-CO')} {key.unit ?? ''}
            </div>
          )}
          {key.seq && (
            <div>
              <b>Secuencia:</b> {key.seq.join(' → ')}
            </div>
          )}
          {key.secret && (
            <div>
              <b>Palabra secreta:</b> {key.secret}
            </div>
          )}
          {key.explanation && <div className="mt-1 text-cream/80">{key.explanation}</div>}
          {key.source && <div className="mt-1 text-xs text-cream/50">Fuente: {key.source}</div>}
        </div>
      )}
      {r.phase === 'QUESTION_ACTIVE' && (
        <div className="flex flex-wrap gap-2">
          {[-5, 5, 10, 15].map((s) => (
            <button key={s} className="btn-game btn-ghost btn-sm" onClick={() => run('Tiempo', () => api.adjustTime(r.id, s))}>
              {s > 0 ? '+' : ''}
              {s} s
            </button>
          ))}
        </div>
      )}
      {(q.media?.ear || q.media?.game === 'ear') && (
        <button className="btn-game btn-plum btn-sm self-start" onClick={() => run('Audio', () => api.setMusic(r.id, { cue: { action: 'replay_ear' } }))}>
          <Music2 size={14} /> Repetir audio en la TV
        </button>
      )}
      <div>
        <div className="mb-1 text-sm font-bold text-cream/80">
          Respuestas ({subs.length}) {q.scope === 'team' ? `· ${q.answered_team_ids.length}/${room.teams.length} equipos` : ''}
        </div>
        <div className="flex max-h-64 flex-col gap-1 overflow-y-auto">
          {subs.map((s) => {
            const t = teamsById[s.team_id];
            const correctText = q.kind === 'text' && r.phase === 'ANSWER_REVEAL' && !s.is_correct;
            return (
              <div key={s.id} className="flex items-center gap-2 rounded-lg bg-black/25 px-2 py-1 text-sm">
                {t && <Avatar id={t.avatar} size={24} ring={t.color} />}
                <span className="w-28 truncate">{t?.name}</span>
                {q.scope === 'participant' && <span className="w-20 truncate text-cream/60">{partsById[s.participant_id]?.nickname}</span>}
                <span className="flex-1 truncate font-bold">{showKey || r.phase === 'ANSWER_REVEAL' ? answerText(s.answer) : '•••'}</span>
                <span className="text-xs text-cream/50">{(s.elapsed_ms / 1000).toFixed(1)} s</span>
                {s.points != null && <span className={s.points > 0 ? 'text-emerald-300' : 'text-cream/50'}>{s.points}</span>}
                {correctText && (
                  <button
                    className="btn-game btn-green btn-sm !px-2 !py-0.5 !text-xs"
                    title="La respuesta es válida aunque no coincidió exactamente"
                    onClick={() => run('Validar', () => api.award(r.id, s.team_id, 1000, 'respuesta validada', `valid:${q.id}:${s.team_id}`))}
                  >
                    Dar por buena
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {q.kind === 'challenge' && <ChallengeScoring room={room} q={q} run={run} />}
    </div>
  );
}

function ChallengeScoring({ room, q, run }: { room: RoomHook; q: GameQuestionRow; run: Run }) {
  const r = room.room!;
  return (
    <div className="rounded-xl bg-black/25 p-3">
      <div className="mb-2 font-bold">Calificar reto</div>
      {room.teams.map((t) => (
        <div key={t.id} className="flex items-center gap-2 py-1">
          <Avatar id={t.avatar} size={26} ring={t.color} />
          <span className="flex-1 truncate">{t.name}</span>
          {[300, 600, 1000].map((p) => (
            <button key={p} className="btn-game btn-green btn-sm !px-2 !py-0.5" onClick={() => run('Puntos', () => api.award(r.id, t.id, p, 'reto presencial', `challenge:${q.id}:${t.id}:${p}`))}>
              +{p}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

function TeamsTab({ room, run }: { room: RoomHook; run: Run }) {
  const r = room.room!;
  const [size, setSize] = useState(Math.min(room.settings?.team_max ?? 2, 4) || 2);
  const [newName, setNewName] = useState('');
  const unassigned = room.participants.filter((p) => !room.members.some((m) => m.participant_id === p.id));
  const now = serverNow();
  const online = (iso: string) => now - new Date(iso).getTime() < 45000;
  const canShuffle = ['LOBBY', 'TEAM_SELECTION'].includes(r.phase) && r.participation_mode !== 'individual';
  return (
    <div className="flex flex-col gap-3">
      {canShuffle && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-black/20 p-2">
          <span className="text-sm">Repartir en equipos de</span>
          <select className="rounded bg-night px-2 py-1" value={size} onChange={(e) => setSize(Number(e.target.value))}>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <button className="btn-game btn-sm" onClick={() => run('Repartir', () => api.shuffle(r.id, size, false))}>
            <Shuffle size={14} /> Al azar
          </button>
          <button className="btn-game btn-blue btn-sm" onClick={() => run('Repartir', () => api.shuffle(r.id, size, true))}>
            <Users size={14} /> Mezclar generaciones
          </button>
        </div>
      )}
      {r.participation_mode !== 'individual' && (
        <div className="flex gap-2">
          <input className="input-game !py-1 !text-base" placeholder="Nuevo equipo" value={newName} maxLength={24} onChange={(e) => setNewName(e.target.value)} />
          <button
            className="btn-game btn-sm"
            disabled={newName.trim().length < 2}
            onClick={() =>
              run('Crear equipo', async () => {
                await api.createTeam(r.id, {
                  name: newName.trim(),
                  color: TEAM_COLORS[room.teams.length % TEAM_COLORS.length],
                  avatar: AVATARS[room.teams.length % AVATARS.length].id,
                  emblem: Object.keys(EMBLEMS)[room.teams.length % 16],
                });
                setNewName('');
              })
            }
          >
            <Plus size={14} />
          </button>
        </div>
      )}
      {room.teams.map((t) => {
        const mem = room.members.filter((m) => m.team_id === t.id);
        return (
          <div key={t.id} className="rounded-xl border-2 border-white/10 bg-black/20 p-2" style={{ borderLeftColor: t.color, borderLeftWidth: 6 }}>
            <div className="flex items-center gap-2">
              <Avatar id={t.avatar} size={32} ring={t.color} />
              <Emblem id={t.emblem} color={t.color} size={20} />
              <span className="flex-1 truncate font-display">{t.name}</span>
              <span className="text-sm text-gold-2">{t.score.toLocaleString('es-CO')}</span>
              {!t.is_solo && (
                <>
                  <button
                    className="text-cream/60 hover:text-cream"
                    title="Cambiar color y avatar"
                    onClick={() =>
                      run('Editar', () =>
                        api.updateTeam(t.id, {
                          color: TEAM_COLORS[(TEAM_COLORS.indexOf(t.color) + 1) % TEAM_COLORS.length],
                          avatar: AVATARS[(AVATARS.findIndex((a) => a.id === t.avatar) + 1) % AVATARS.length].id,
                        }),
                      )
                    }
                  >
                    <RefreshCw size={14} />
                  </button>
                  <button className="text-red-300" title="Eliminar equipo" onClick={() => confirm(`¿Eliminar ${t.name}?`) && run('Eliminar', () => api.deleteTeam(t.id))}>
                    <Trash2 size={14} />
                  </button>
                </>
              )}
            </div>
            <div className="mt-1 flex flex-col gap-1">
              {mem.map((m) => {
                const p = room.participants.find((x) => x.id === m.participant_id);
                if (!p) return null;
                return (
                  <div key={p.id} className="flex items-center gap-2 text-sm">
                    <span className={`h-2 w-2 rounded-full ${online(p.last_seen_at) ? 'bg-emerald-400' : 'bg-red-400'}`} title={online(p.last_seen_at) ? 'Conectado' : 'Sin señal'} />
                    <span className="flex-1 truncate">
                      {p.nickname} {m.is_captain && <Crown size={12} className="inline text-gold-2" />}
                    </span>
                    {!m.is_captain && !t.is_solo && (
                      <button className="text-xs underline" onClick={() => run('Capitán', () => api.assign(p.id, t.id, true))}>
                        capitán
                      </button>
                    )}
                    {!t.is_solo && (
                      <button className="text-xs text-cream/60" title="Quitar del equipo" onClick={() => run('Quitar', () => api.assign(p.id, null))}>
                        <Minus size={12} />
                      </button>
                    )}
                    <button className="text-red-300" title="Expulsar" onClick={() => confirm(`¿Sacar a ${p.nickname} de la sala?`) && run('Expulsar', () => api.kick(p.id))}>
                      <UserMinus size={12} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      {unassigned.length > 0 && (
        <div className="rounded-xl bg-amber-500/10 p-2">
          <div className="mb-1 text-sm font-bold">Sin equipo</div>
          {unassigned.map((p) => (
            <div key={p.id} className="flex items-center gap-2 py-0.5 text-sm">
              <Avatar id={p.avatar} size={22} />
              <span className="flex-1">{p.nickname}</span>
              <select className="rounded bg-night px-1 py-0.5 text-xs" defaultValue="" onChange={(e) => e.target.value && run('Asignar', () => api.assign(p.id, e.target.value))}>
                <option value="">Asignar a…</option>
                {room.teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function RoundsTab({
  room,
  run,
  bank,
  usedIds,
  presentBank,
  presentGenerated,
}: {
  room: RoomHook;
  run: Run;
  bank: BankQuestion[];
  usedIds: Set<string>;
  presentBank: (q: BankQuestion, o?: Record<string, unknown>) => Promise<void>;
  presentGenerated: (g: GeneratorId, d: Difficulty) => Promise<void>;
}) {
  const r = room.room!;
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState<string>('');
  const [diff, setDiff] = useState<Difficulty>('media');
  const [addKey, setAddKey] = useState('');
  const blocked = r.phase === 'QUESTION_ACTIVE';
  const rd = roundDef(room.round?.round_key);
  const list = bank
    .filter((q) => q.pool !== 'practice' && (!cat ? rd.categories.includes(q.category) : q.category === cat) && (!search || q.prompt.toLowerCase().includes(search.toLowerCase())))
    .slice(0, 80);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        {[...room.rounds]
          .sort((a, b) => a.position - b.position)
          .map((x) => {
            const d = roundDef(x.round_key);
            const n = room.questions.filter((q) => q.round_id === x.id).length;
            return (
              <div key={x.id} className={`flex items-center gap-2 rounded-lg px-2 py-1 text-sm ${x.status === 'active' ? 'bg-gold/20' : 'bg-black/20'}`}>
                <span className="w-6 text-cream/60">{x.position}</span>
                <span className="flex-1 truncate" style={{ color: d.accent }}>
                  {d.title}
                </span>
                <span className="text-xs text-cream/60">
                  {n}/{x.questions_planned >= 50 ? '∞' : x.questions_planned}
                </span>
                <span className="text-xs">{x.status === 'done' ? '✓' : x.status === 'active' ? '●' : ''}</span>
                {x.status !== 'active' && (
                  <button className="btn-game btn-ghost btn-sm !px-2 !py-0" disabled={blocked} onClick={() => run('Ronda', () => api.startRound(r.id, x.id))}>
                    Ir
                  </button>
                )}
              </div>
            );
          })}
      </div>
      <div className="flex gap-2">
        <select className="flex-1 rounded bg-night px-2 py-1 text-sm" value={addKey} onChange={(e) => setAddKey(e.target.value)}>
          <option value="">Agregar ronda…</option>
          {ROUNDS.map((x) => (
            <option key={x.key} value={x.key}>
              {x.number}. {x.title}
            </option>
          ))}
        </select>
        <button
          className="btn-game btn-sm"
          disabled={!addKey}
          onClick={() =>
            run('Agregar ronda', async () => {
              const pending = room.rounds.filter((x) => x.status === 'pending').sort((a, b) => a.position - b.position).map((x) => x.round_key);
              const withoutFinal = pending.filter((k) => k !== 'final');
              const keepFinal = pending.includes('final');
              await api.setRounds(r.id, [...withoutFinal, addKey, ...(keepFinal && addKey !== 'final' ? ['final'] : [])]);
              setAddKey('');
            })
          }
        >
          <Plus size={14} />
        </button>
      </div>
      <div className="rounded-xl bg-black/20 p-2">
        <div className="mb-1 text-sm font-bold">Minijuegos generados</div>
        <div className="mb-2 flex gap-1">
          {(['facil', 'media', 'dificil', 'experta'] as Difficulty[]).map((d) => (
            <button key={d} className={`btn-game btn-sm !px-2 !py-0.5 !text-xs ${diff === d ? '' : 'btn-ghost'}`} onClick={() => setDiff(d)}>
              {DIFF_LABEL[d]}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-1">
          {(
            [
              ['memory', 'Memoria'],
              ['sequence', 'Secuencia'],
              ['ear', 'Oído'],
              ['rhythm', 'Ritmo'],
              ['reflex', 'Buñuelo dorado'],
              ['oddone', 'El diferente'],
            ] as [GeneratorId, string][]
          ).map(([g, l]) => (
            <button key={g} className="btn-game btn-plum btn-sm !text-xs" disabled={blocked || !room.round} onClick={() => run('Minijuego', () => presentGenerated(g, diff))}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <div className="text-sm font-bold">Elegir pregunta del banco</div>
        <div className="flex gap-1">
          <input className="input-game !py-1 !text-sm" placeholder="Buscar…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="rounded bg-night px-1 text-xs" value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">Esta ronda</option>
            {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="flex max-h-80 flex-col gap-1 overflow-y-auto">
          {list.map((q) => (
            <button
              key={q.id}
              disabled={blocked || !room.round}
              onClick={() => run('Presentar', () => presentBank(q))}
              className={`rounded-lg px-2 py-1 text-left text-xs ${usedIds.has(q.id) ? 'opacity-40' : ''} bg-black/25 hover:bg-black/40`}
            >
              <span className="mr-1 font-bold" style={{ color: DIFF_COLOR[q.difficulty] }}>
                {DIFF_LABEL[q.difficulty]}
              </span>
              {q.prompt}
            </button>
          ))}
          {!list.length && <div className="text-xs text-cream/60">Sin resultados.</div>}
        </div>
      </div>
    </div>
  );
}

function EventsTab({ room, run }: { room: RoomHook; run: Run }) {
  const r = room.room!;
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  return (
    <div className="flex flex-col gap-2">
      {r.armed_events?.length > 0 && (
        <div className="rounded-lg bg-fuchsia-500/15 p-2 text-sm">Preparados para la próxima pregunta: {r.armed_events.map((e) => EVENTS.find((x) => x.type === e.type)?.title).join(', ')}</div>
      )}
      {EVENTS.map((e) => (
        <div key={e.type} className="flex items-center gap-2 rounded-xl bg-black/20 p-2">
          <span className="h-8 w-2 rounded" style={{ background: e.color }} />
          <div className="flex-1">
            <div className="font-display">{e.title}</div>
            <div className="text-xs text-cream/70">{e.description}</div>
          </div>
          <button
            className="btn-game btn-sm"
            onClick={() => run(e.title, () => api.triggerEvent(r.id, e.type, e.type === 'duelo' && a && b && a !== b ? { a, b } : {}, true))}
          >
            Activar
          </button>
        </div>
      ))}
      <div className="flex items-center gap-1 text-xs">
        Duelo entre:
        <select className="flex-1 rounded bg-night p-1" value={a} onChange={(e) => setA(e.target.value)}>
          <option value="">(automático)</option>
          {room.teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select className="flex-1 rounded bg-night p-1" value={b} onChange={(e) => setB(e.target.value)}>
          <option value="">(automático)</option>
          {room.teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
      <p className="text-xs text-cream/60">Ningún evento elimina jugadores. Natilla, Grinch y Milagro actúan al instante si hay una pregunta abierta.</p>
    </div>
  );
}

function PointsTab({ room, run }: { room: RoomHook; run: Run }) {
  const r = room.room!;
  const [reason, setReason] = useState('Reto presencial');
  const [custom, setCustom] = useState(500);
  return (
    <div className="flex flex-col gap-2">
      <input className="input-game !py-1 !text-sm" value={reason} maxLength={80} onChange={(e) => setReason(e.target.value)} placeholder="Motivo" />
      <div className="flex items-center gap-2 text-sm">
        Personalizado:
        <input type="number" className="input-game !w-28 !py-1 !text-sm" value={custom} step={50} onChange={(e) => setCustom(Number(e.target.value))} />
      </div>
      {rankTeams(room.teams).map((t) => (
        <div key={t.id} className="flex items-center gap-1 rounded-lg bg-black/20 p-1">
          <Avatar id={t.avatar} size={26} ring={t.color} />
          <span className="flex-1 truncate text-sm">{t.name}</span>
          {[-250, 250, 500, 1000].map((p) => (
            <button
              key={p}
              className={`btn-game btn-sm !px-1.5 !py-0.5 !text-xs ${p < 0 ? 'btn-red' : 'btn-green'}`}
              onClick={() => run('Puntos', () => api.award(r.id, t.id, p, reason, `manual:${t.id}:${Date.now()}`))}
            >
              {p > 0 ? '+' : ''}
              {p}
            </button>
          ))}
          <button className="btn-game btn-sm !px-1.5 !py-0.5 !text-xs" disabled={!custom} onClick={() => run('Puntos', () => api.award(r.id, t.id, custom, reason, `manual:${t.id}:${Date.now()}`))}>
            ±
          </button>
        </div>
      ))}
      <p className="text-xs text-cream/60">Cada ajuste queda registrado en la bitácora de auditoría.</p>
    </div>
  );
}

function MusicTab({ room, run }: { room: RoomHook; run: Run }) {
  const r = room.room!;
  const m = room.music;
  const set = (patch: Record<string, unknown>) => run('Música', () => api.setMusic(r.id, patch));
  if (!m) return null;
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-xs text-cream/60">La TV reproduce la música. Aquí la controlas a distancia.</p>
      <label>
        Banda sonora
        <select className="mt-1 w-full rounded bg-night p-2" value={m.track ?? ''} onChange={(e) => set({ track: e.target.value })}>
          <option value="">Automática según la ronda</option>
          {Object.entries(TRACK_INFO).map(([k, v]) => (
            <option key={k} value={k}>
              {v.title}
            </option>
          ))}
        </select>
      </label>
      {[
        ['Intensidad', 'intensity', 0, 3, 1],
        ['Volumen general', 'master_volume', 0, 1, 0.05],
        ['Música', 'music_volume', 0, 1, 0.05],
        ['Efectos', 'sfx_volume', 0, 1, 0.05],
      ].map(([label, k, min, max, step]) => (
        <label key={k as string}>
          {label}: {String((m as any)[k as string])}
          <input
            type="range"
            min={min as number}
            max={max as number}
            step={step as number}
            defaultValue={(m as any)[k as string]}
            onMouseUp={(e) => set({ [k as string]: Number((e.target as HTMLInputElement).value) })}
            onTouchEnd={(e) => set({ [k as string]: Number((e.target as HTMLInputElement).value) })}
            onKeyUp={(e) => set({ [k as string]: Number((e.target as HTMLInputElement).value) })}
            className="w-full accent-amber-400"
          />
        </label>
      ))}
      <button className={`btn-game btn-sm ${m.muted ? 'btn-red' : 'btn-ghost'}`} onClick={() => set({ muted: !m.muted })}>
        {m.muted ? 'Activar sonido en la TV' : 'Silenciar la TV'}
      </button>
      <div className="grid grid-cols-2 gap-1">
        {[
          ['reveal', 'Redoble'],
          ['leader', 'Fanfarria'],
          ['correct', 'Acierto'],
          ['wrong', 'Fallo'],
          ['event', 'Sorpresa'],
          ['victory', 'Victoria'],
        ].map(([n, l]) => (
          <button key={n} className="btn-game btn-plum btn-sm !text-xs" onClick={() => set({ cue: { action: 'sfx', name: n } })}>
            {l}
          </button>
        ))}
      </div>
      <p className="text-xs text-cream/60">
        Para retos con música externa autorizada (Ronda 12), silencia la TV y reproduce tu música desde otro dispositivo; asigna los puntos en la pestaña Puntos.
      </p>
    </div>
  );
}

function BankTab({ bank, setBank, run }: { bank: BankQuestion[] | null; setBank: (b: BankQuestion[]) => void; run: Run }) {
  const [search, setSearch] = useState('');
  const [importText, setImportText] = useState('');
  if (!bank) return <div>Cargando banco…</div>;
  const list = bank.filter((q) => !search || q.prompt.toLowerCase().includes(search.toLowerCase()) || q.id.toLowerCase().includes(search.toLowerCase())).slice(0, 60);
  const counts = bank.reduce<Record<string, number>>((a, q) => ((a[q.category] = (a[q.category] || 0) + 1), a), {});
  const reload = async () => setBank(await loadBankFromSupabase());
  return (
    <div className="flex flex-col gap-2 text-sm">
      <div className="text-xs text-cream/70">
        {bank.length} preguntas · {Object.entries(counts).map(([k, v]) => `${CATEGORY_LABEL[k] ?? k}: ${v}`).join(' · ')}
      </div>
      <div className="flex gap-1">
        <button
          className="btn-game btn-blue btn-sm"
          onClick={() => {
            cacheBank(bank);
            alert('Banco guardado en este navegador para el modo sin internet.');
          }}
        >
          Guardar para modo sin internet
        </button>
        <button
          className="btn-game btn-ghost btn-sm"
          onClick={() => {
            const blob = new Blob([JSON.stringify(bank, null, 2)], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = 'banco-bunuelo.json';
            a.click();
          }}
        >
          <Download size={14} />
        </button>
      </div>
      <input className="input-game !py-1 !text-sm" placeholder="Buscar por texto o ID" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="flex max-h-72 flex-col gap-1 overflow-y-auto">
        {list.map((q) => {
          const active = (q as any).active !== false;
          return (
            <div key={q.id} className={`flex items-start gap-2 rounded-lg bg-black/25 p-1.5 ${active ? '' : 'opacity-50'}`}>
              <div className="flex-1">
                <div className="font-mono text-[10px] text-cream/50">
                  {q.id} · {DIFF_LABEL[q.difficulty]}
                </div>
                <div className="text-xs">{q.prompt}</div>
              </div>
              <button
                className="btn-game btn-ghost btn-sm !px-1.5 !py-0.5 !text-[10px]"
                onClick={() =>
                  run('Banco', async () => {
                    const { error } = await supabase.from('questions').update({ active: !active }).eq('id', q.id);
                    if (error) throw error;
                    await reload();
                  })
                }
              >
                {active ? 'Desactivar' : 'Activar'}
              </button>
            </div>
          );
        })}
      </div>
      <details className="rounded-lg bg-black/20 p-2">
        <summary className="cursor-pointer font-bold">
          <Upload size={14} className="inline" /> Importar o editar (JSON)
        </summary>
        <p className="my-1 text-xs text-cream/60">
          Pega un arreglo de preguntas con el formato del banco: id, category, kind, difficulty, prompt, options [label, correct], explanation, time_limit_s, generation.
          Si el id existe, se actualiza.
        </p>
        <textarea className="h-32 w-full rounded bg-night p-2 font-mono text-xs" value={importText} onChange={(e) => setImportText(e.target.value)} />
        <button
          className="btn-game btn-sm mt-1"
          onClick={() =>
            run('Importar', async () => {
              const items = JSON.parse(importText);
              const arr = Array.isArray(items) ? items : [items];
              for (const it of arr) await api.upsertQuestion(it);
              await reload();
              setImportText('');
              alert(`${arr.length} preguntas importadas.`);
            })
          }
        >
          Importar
        </button>
      </details>
    </div>
  );
}

function LogTab({ room }: { room: RoomHook }) {
  const teams = Object.fromEntries(room.teams.map((t) => [t.id, t]));
  return (
    <div className="flex max-h-[70vh] flex-col gap-1 overflow-y-auto text-xs">
      {room.scoreEvents.map((e) => (
        <div key={e.id} className="flex items-center gap-2 rounded bg-black/20 px-2 py-1">
          <span className="text-cream/50">{new Date(e.created_at).toLocaleTimeString('es-CO')}</span>
          <span className="flex-1 truncate">{teams[e.team_id]?.name ?? '—'}</span>
          <span className="text-cream/70">{e.reason}</span>
          <span className={e.delta > 0 ? 'text-emerald-300' : 'text-red-300'}>
            {e.delta > 0 ? '+' : ''}
            {e.delta}
          </span>
        </div>
      ))}
      {!room.scoreEvents.length && <div className="text-cream/60">Sin movimientos de puntos todavía.</div>}
    </div>
  );
}
