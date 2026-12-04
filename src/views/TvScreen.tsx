// Pantalla del televisor (16:9). La usan el modo en línea y el modo local.
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, Lock, Pause, Users, X } from 'lucide-react';
import type {
  AchievementRow,
  GameQuestionRow,
  MemberRow,
  ParticipantRow,
  RoomRow,
  RoundRow,
  TeamRow,
} from '../game/types';
import { roundDef, MODE_BY_KEY } from '../game/rounds';
import { EVENT_BY_TYPE, GIFT_LABEL } from '../game/events';
import { Backdrop } from '../ui/Backdrop';
import { Bunu, Logo, Trophy } from '../ui/brand';
import { Avatar, Emblem } from '../ui/avatars';
import { DIFF_COLOR, DIFF_LABEL, Leaderboard, QR, TimerRing, useCountdown, fireConfetti, AnimatedNumber } from '../ui/widgets';
import { CATEGORY_LABEL, CategoryBadge, MemoryBoard, OptionMarker, OPTION_STYLE, ReflexIcon, SequencePlayer } from './shared';
import { SEQ_COLORS } from '../game/generators';
import { rankTeams } from '../game/scoring';
import { serverNow } from '../lib/clock';

export interface TvData {
  room: RoomRow | null;
  rounds: RoundRow[];
  teams: TeamRow[];
  participants: ParticipantRow[];
  members: MemberRow[];
  question: GameQuestionRow | null;
  round: RoundRow | null;
  achievements: AchievementRow[];
  questions: GameQuestionRow[];
}

export function useStageScale() {
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  return scale;
}

export function TvScreen({ data, joinUrl, now = serverNow, earLabel }: { data: TvData; joinUrl?: string; now?: () => number; earLabel?: string | null }) {
  const scale = useStageScale();
  const { room, question } = data;
  const rd = roundDef(data.round?.round_key);
  const phase = room?.phase ?? 'LOBBY';
  const theme =
    phase === 'LOBBY' || phase === 'TEAM_SELECTION'
      ? 'lobby'
      : phase === 'GAME_OVER'
        ? 'victory'
        : phase === 'FINAL_BET'
          ? 'final'
          : rd.theme;
  const ms = useCountdown(room?.phase_deadline, room?.paused ? room?.paused_remaining_ms : null, now);

  return (
    <div className="tv-root">
      <div className="tv-stage" style={{ transform: `scale(${scale})` }}>
        <Backdrop theme={theme as any} intense={phase === 'GAME_OVER'} />
        <div className="relative z-10 h-full w-full">
          <AnimatePresence mode="wait">
            <motion.div
              key={phase + (question?.id ?? '') + (phase === 'ROUND_INTRO' ? data.round?.id : '')}
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.02 }}
              transition={{ duration: 0.35 }}
              className="absolute inset-0"
            >
              {(phase === 'LOBBY' || phase === 'TEAM_SELECTION') && <Lobby data={data} joinUrl={joinUrl} />}
              {phase === 'ROUND_INTRO' && <RoundIntro data={data} />}
              {(phase === 'QUESTION_PREVIEW' || phase === 'QUESTION_ACTIVE' || phase === 'QUESTION_CLOSED') && question && (
                <QuestionView data={data} ms={ms} earLabel={earLabel} />
              )}
              {phase === 'ANSWER_REVEAL' && question && <RevealView data={data} />}
              {phase === 'LEADERBOARD' && <LeaderboardView data={data} />}
              {phase === 'SPECIAL_EVENT' && <EventView data={data} />}
              {phase === 'ROUND_COMPLETE' && <RoundComplete data={data} />}
              {phase === 'FINAL_BET' && <FinalBet data={data} />}
              {phase === 'GAME_OVER' && <GameOver data={data} />}
            </motion.div>
          </AnimatePresence>
          {room?.paused && (
            <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-6 bg-black/70 backdrop-blur-sm">
              <Pause size={140} className="text-gold-2" />
              <div className="title-stroke text-8xl">PAUSA</div>
              <div className="text-3xl text-cream/80">Un momentico… ya volvemos.</div>
            </div>
          )}
          {room && phase !== 'LOBBY' && phase !== 'TEAM_SELECTION' && phase !== 'GAME_OVER' && (
            <div className="absolute bottom-5 right-8 z-30 flex items-center gap-3 rounded-full bg-black/40 px-5 py-2 font-display text-2xl text-cream/80">
              <span className="text-gold-2">{room.code}</span>
              {joinUrl && <span className="text-lg text-cream/50">{joinUrl.replace(/^https?:\/\//, '')}</span>}
            </div>
          )}
          {room?.armed_events?.length && phase !== 'SPECIAL_EVENT' ? (
            <div className="absolute left-8 top-6 z-30 flex gap-2">
              {room.armed_events.map((e) => (
                <span key={e.type} className="chip !text-lg" style={{ background: EVENT_BY_TYPE[e.type]?.color + '33', borderColor: EVENT_BY_TYPE[e.type]?.color }}>
                  {EVENT_BY_TYPE[e.type]?.title}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function teamMembers(data: TvData, teamId: string) {
  const ids = data.members.filter((m) => m.team_id === teamId).map((m) => m.participant_id);
  return data.participants.filter((p) => ids.includes(p.id));
}

function Lobby({ data, joinUrl }: { data: TvData; joinUrl?: string }) {
  const { room } = data;
  const mode = room ? MODE_BY_KEY[room.participation_mode] : null;
  const showTeams = room && room.participation_mode !== 'individual' && data.teams.length > 0;
  const unassigned = data.participants.filter((p) => !data.members.some((m) => m.participant_id === p.id));
  return (
    <div className="flex h-full items-center gap-16 px-24 pt-10">
      <div className="flex w-[640px] shrink-0 flex-col items-center gap-8">
        <Logo scale={1.6} />
        {room && joinUrl ? (
          <div className="panel flex items-center gap-8 p-6">
            <QR text={joinUrl} size={230} />
            <div className="flex flex-col gap-2">
              <div className="text-2xl text-cream/70">Entra desde tu celular</div>
              <div className="font-display text-3xl text-cream">{joinUrl.replace(/^https?:\/\//, '').replace(/\/play\/.*/, '')}</div>
              <div className="text-2xl text-cream/70">con el código</div>
              <div className="title-stroke text-8xl tracking-[0.15em]">{room.code}</div>
            </div>
          </div>
        ) : (
          <div className="panel p-6 text-3xl">Modo local: equipos registrados por el presentador</div>
        )}
        {mode && <div className="chip !px-5 !py-2 !text-2xl">{mode.title}</div>}
      </div>
      <div className="flex h-[820px] flex-1 flex-col">
        <div className="mb-5 flex items-center justify-between">
          <div className="title-plain text-5xl text-cream">{showTeams ? 'Equipos' : 'En la sala'}</div>
          <div className="chip !text-2xl">
            <Users size={24} /> {data.participants.length || data.teams.length}
          </div>
        </div>
        {data.participants.length === 0 && data.teams.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-6 text-4xl text-cream/70">
            <Bunu size={220} mood="wink" />
            Esperando a los primeros valientes…
          </div>
        ) : showTeams || !data.participants.length ? (
          <div className="grid grid-cols-2 content-start gap-4 overflow-hidden">
            {data.teams.map((t) => (
              <motion.div layout key={t.id} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="panel flex items-center gap-4 p-4" style={{ borderColor: t.color }}>
                <Avatar id={t.avatar} size={84} ring={t.color} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-display text-3xl">
                    <Emblem id={t.emblem} color={t.color} size={30} /> <span className="truncate">{t.name}</span>
                  </div>
                  <div className="truncate text-xl text-cream/70">{teamMembers(data, t.id).map((p) => p.nickname).join(' · ') || 'Sin integrantes aún'}</div>
                </div>
              </motion.div>
            ))}
            {unassigned.length > 0 && (
              <div className="col-span-2 mt-2 text-2xl text-cream/60">Sin equipo: {unassigned.map((p) => p.nickname).join(', ')}</div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-4 content-start gap-4">
            <AnimatePresence>
              {data.participants.map((p) => (
                <motion.div
                  key={p.id}
                  initial={{ scale: 0, rotate: -12 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 14 }}
                  className="flex flex-col items-center gap-2 rounded-2xl bg-black/30 p-3"
                >
                  <Avatar id={p.avatar} size={96} ring="#f5b82e" />
                  <div className="w-full truncate text-center font-display text-2xl">{p.nickname}</div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}

function RoundIntro({ data }: { data: TvData }) {
  const rd = roundDef(data.round?.round_key);
  const total = data.rounds.length;
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 text-center">
      <motion.div initial={{ y: -80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.1 }} className="font-display text-5xl text-cream/80">
        RONDA {data.round?.position ?? rd.number}
        {total ? ` DE ${total}` : ''}
      </motion.div>
      <motion.div
        initial={{ scale: 3, opacity: 0, rotate: -8 }}
        animate={{ scale: 1, opacity: 1, rotate: -2 }}
        transition={{ type: 'spring', stiffness: 140, damping: 11, delay: 0.25 }}
        className={`title-stroke ${rd.theme === 'kpop' ? 'font-neon' : ''} ${rd.theme === 'gamer' ? '!font-pixel !text-7xl' : 'text-[150px]'} leading-none`}
        style={{ color: rd.accent }}
      >
        {rd.title}
      </motion.div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }} className="max-w-[1300px] text-4xl text-cream">
        {rd.tagline}
      </motion.div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.3 }} className="max-w-[1200px] text-2xl text-cream/70">
        {rd.description}
      </motion.div>
    </div>
  );
}

function QuestionHeader({ q, data }: { q: GameQuestionRow; data: TvData }) {
  const rd = roundDef(data.round?.round_key);
  const idx = data.questions.filter((x) => x.round_id === q.round_id && x.position <= q.position).length;
  return (
    <div className="flex items-center gap-4">
      <CategoryBadge label={CATEGORY_LABEL[q.category] ?? q.category} color={rd.accent} />
      <span className="chip !px-4 !py-1 !text-xl" style={{ borderColor: DIFF_COLOR[q.difficulty], color: DIFF_COLOR[q.difficulty] }}>
        {DIFF_LABEL[q.difficulty]}
      </span>
      {q.special === 'final' && <span className="chip !text-xl !text-gold-2">GRAN FINAL</span>}
      {q.special === 'tiebreak' && <span className="chip !text-xl !text-gold-2">DESEMPATE</span>}
      {q.modifiers?.map((m) => (
        <span key={m.type} className="chip !text-xl" style={{ borderColor: EVENT_BY_TYPE[m.type]?.color, color: EVENT_BY_TYPE[m.type]?.color }}>
          {EVENT_BY_TYPE[m.type]?.title}
        </span>
      ))}
      <span className="ml-auto font-display text-2xl text-cream/60">
        {rd.title} · {idx}
      </span>
    </div>
  );
}

function QuestionView({ data, ms, earLabel }: { data: TvData; ms: number | null; earLabel?: string | null }) {
  const q = data.question!;
  const phase = data.room!.phase;
  const preview = phase === 'QUESTION_PREVIEW';
  const closed = phase === 'QUESTION_CLOSED';
  const media = q.media ?? {};
  const answeredTeams = data.teams.filter((t) => q.answered_team_ids?.includes(t.id));
  const individualScope = q.scope === 'participant';
  const performer = media.performer_id ? data.participants.find((p) => p.id === media.performer_id) : null;
  const performerTeam = media.performer_team_id ? data.teams.find((t) => t.id === media.performer_team_id) : null;

  let body: React.ReactNode = null;
  if (media.game === 'memory' && media.memory) {
    body = (
      <div className="flex flex-1 items-center justify-center">
        <MemoryBoard scene={preview ? media.memory : (media.memoryAfter ?? media.memory)} cell={preview ? (media.memory.cols >= 4 ? 120 : 150) : media.memory.cols >= 4 ? 80 : 96} />
      </div>
    );
  } else if (media.game === 'sequence' && media.sequence) {
    body = (
      <div className="flex flex-1 items-center justify-center">
        {preview ? (
          <SequencePlayer colors={media.sequence.colors} stepMs={media.sequence.stepMs} playKey={q.id} />
        ) : (
          <div className="text-center">
            <div className="grid grid-cols-4 gap-4">
              {SEQ_COLORS.map((c) => (
                <div key={c.name} className="h-32 w-32 rounded-3xl border-4 border-black/40 opacity-60" style={{ background: c.hex }} />
              ))}
            </div>
            <div className="mt-8 font-display text-5xl">¡Repitan la secuencia en el celular!</div>
          </div>
        )}
      </div>
    );
  } else if (media.game === 'reflex') {
    body = (
      <div className="flex flex-1 flex-col items-center justify-center gap-6">
        <motion.div animate={{ rotate: [0, -8, 8, 0], scale: [1, 1.1, 1] }} transition={{ repeat: Infinity, duration: 1.6 }}>
          <ReflexIcon kind="golden" size={260} />
        </motion.div>
        <div className="title-stroke text-7xl">{preview ? 'Prepárense…' : '¡MIREN SU CELULAR!'}</div>
        <div className="text-3xl text-cream/80">Puntos por niveles: unos milisegundos de diferencia no cambian el premio.</div>
      </div>
    );
  }

  const showOptions = (q.kind === 'mcq' || q.kind === 'majority' || (q.kind === 'mutual' && q.options.length > 0)) && !(media.game === 'memory' && preview);
  // En memoria la pregunta se oculta mientras memorizan: así nadie sabe qué detalle mirar.
  const shownPrompt = media.game === 'memory' && preview ? '¡Memoricen todo lo que vean!' : q.prompt;
  const prompt = (
    <div className={`title-plain leading-tight text-cream ${shownPrompt.length > 110 ? 'text-5xl' : shownPrompt.length > 60 ? 'text-6xl' : 'text-7xl'}`}>{shownPrompt}</div>
  );

  return (
    <div className="flex h-full flex-col gap-6 px-20 pb-24 pt-14">
      <QuestionHeader q={q} data={data} />
      <div className="flex items-start gap-10">
        <div className="flex-1">
          {media.emoji && <div className="mb-4 text-[140px] leading-none tracking-widest">{String(media.emoji)}</div>}
          {prompt}
          {q.kind === 'number' && media.unit && <div className="mt-3 text-4xl text-cream/70">Respuesta en {String(media.unit)}</div>}
          {q.kind === 'text' && !preview && <div className="mt-3 text-4xl text-cream/70">Escriban la respuesta en el celular</div>}
          {q.kind === 'mutual' && (
            <div className="mt-3 text-4xl text-pink-200">Cada integrante responde por separado. ¡Ganan si coinciden!</div>
          )}
          {q.kind === 'majority' && <div className="mt-3 text-4xl text-pink-200">Gana quien adivine lo que respondió la mayoría.</div>}
          {q.kind === 'challenge' && (
            <div className="mt-6 flex items-center gap-6 text-4xl text-cream/90">
              {performer && (
                <>
                  <Avatar id={performer.avatar} size={90} ring="#f5b82e" /> Actúa: <b className="text-gold-2">{performer.nickname}</b>
                </>
              )}
              {performerTeam && !performer && (
                <>
                  Turno de <b style={{ color: performerTeam.color }}>{performerTeam.name}</b>
                </>
              )}
              {media.has_secret ? <span className="text-cream/60">(la palabra secreta está en su celular)</span> : null}
            </div>
          )}
        </div>
        {!preview && ms != null && <TimerRing ms={ms} total={q.time_limit_s} size={190} paused={data.room?.paused} />}
        {preview && media.memorize_s && ms != null && (
          <div className="flex flex-col items-center">
            <TimerRing ms={ms} total={Number(media.memorize_s)} size={170} />
            <div className="mt-2 font-display text-2xl text-cream/80">{media.game === 'ear' ? 'Escuchen' : 'Memoricen'}</div>
          </div>
        )}
      </div>
      {media.game === 'ear' && (
        <div className="flex items-center gap-6 text-4xl text-fuchsia-200">
          <div className="flex h-16 items-end gap-2">
            {Array.from({ length: 10 }).map((_, i) => (
              <motion.span
                key={i}
                className="block w-3 rounded bg-fuchsia-300"
                animate={earLabel ? { height: [10, 60, 18, 48, 10] } : { height: 10 }}
                transition={{ repeat: Infinity, duration: 0.9, delay: i * 0.07 }}
              />
            ))}
          </div>
          {earLabel ?? (preview ? 'Preparando el audio…' : 'El presentador puede repetir el audio')}
        </div>
      )}
      {body}
      {showOptions && (
        <div className={`mt-auto grid gap-5 ${q.options.length > 4 ? 'grid-cols-3' : 'grid-cols-2'}`}>
          {q.options.map((o, i) => {
            const removed = q.removed_options?.includes(o.id);
            return (
              <motion.div
                key={o.id}
                initial={{ y: 40, opacity: 0 }}
                animate={{ y: 0, opacity: removed ? 0.18 : closed ? 0.75 : 1 }}
                transition={{ delay: 0.15 + i * 0.08 }}
                className="flex items-center gap-5 rounded-3xl border-4 border-black/40 px-6 py-5"
                style={{ background: `linear-gradient(180deg, ${OPTION_STYLE[i].dark}, #12081f)`, boxShadow: `inset 0 0 0 3px ${OPTION_STYLE[i].color}55` }}
              >
                <OptionMarker index={i} size={64} />
                <span className={`font-display ${o.label.length > 40 ? 'text-3xl' : 'text-4xl'} ${removed ? 'line-through' : ''}`}>{o.label}</span>
              </motion.div>
            );
          })}
        </div>
      )}
      {!preview && (
        <div className="flex items-center gap-4">
          <div className="font-display text-3xl text-cream/80">
            {individualScope ? `${q.answer_count} respuestas` : `${answeredTeams.length}/${data.teams.length} respondieron`}
          </div>
          <div className="flex flex-wrap gap-2">
            {(individualScope ? [] : data.teams).map((t) => (
              <motion.div key={t.id} animate={{ opacity: q.answered_team_ids?.includes(t.id) ? 1 : 0.25, scale: q.answered_team_ids?.includes(t.id) ? 1 : 0.85 }}>
                <Avatar id={t.avatar} size={56} ring={t.color} />
              </motion.div>
            ))}
          </div>
          {closed && <div className="ml-auto title-stroke text-6xl">¡TIEMPO!</div>}
        </div>
      )}
    </div>
  );
}

function RevealView({ data }: { data: TvData }) {
  const q = data.question!;
  const rv = q.reveal;
  const teamsById = Object.fromEntries(data.teams.map((t) => [t.id, t]));
  const correctIds = rv?.correct ?? [];
  const totalVotes = Object.values(rv?.counts ?? {}).reduce((a, b) => a + b, 0) || 1;
  const results = (rv?.results ?? []).filter((r) => r.answered || r.points !== 0);
  useEffect(() => {
    if ((rv?.results ?? []).some((r) => r.correct)) fireConfetti('burst');
  }, [rv]);

  return (
    <div className="flex h-full gap-10 px-20 pb-24 pt-14">
      <div className="flex flex-1 flex-col gap-6">
        <QuestionHeader q={q} data={data} />
        {q.media?.emoji && <div className="text-[100px] leading-none">{String(q.media.emoji)}</div>}
        <div className={`title-plain leading-tight ${q.prompt.length > 90 ? 'text-4xl' : 'text-5xl'}`}>{q.prompt}</div>
        {(q.kind === 'mcq' || q.kind === 'majority' || (q.kind === 'mutual' && q.options.length > 0)) && (
          <div className="flex flex-col gap-3">
            {q.options.map((o, i) => {
              const ok = q.kind === 'majority' ? rv?.majority?.includes(o.id) : correctIds.includes(o.id);
              const votes = rv?.counts?.[o.id] ?? 0;
              return (
                <motion.div
                  key={o.id}
                  initial={{ x: -30, opacity: 0 }}
                  animate={{ x: 0, opacity: q.kind === 'mutual' ? 1 : ok ? 1 : 0.4, scale: ok ? 1.02 : 1 }}
                  transition={{ delay: 0.2 + i * 0.1 }}
                  className={`relative flex items-center gap-4 overflow-hidden rounded-2xl border-4 px-5 py-3 ${ok ? 'border-emerald-400' : 'border-black/40'}`}
                  style={{ background: OPTION_STYLE[i].dark }}
                >
                  <motion.div
                    className="absolute inset-y-0 left-0 opacity-30"
                    style={{ background: OPTION_STYLE[i].color }}
                    initial={{ width: 0 }}
                    animate={{ width: `${(votes / totalVotes) * 100}%` }}
                    transition={{ delay: 0.6, duration: 0.8 }}
                  />
                  <OptionMarker index={i} size={48} />
                  <span className="relative flex-1 font-display text-3xl">{o.label}</span>
                  {votes > 0 && <span className="relative font-display text-3xl text-cream/80">{votes}</span>}
                  {ok && <Check className="relative text-emerald-300" size={44} strokeWidth={4} />}
                </motion.div>
              );
            })}
          </div>
        )}
        {q.kind === 'text' && (
          <div className="panel-cream px-8 py-6 font-display text-6xl">{(rv?.accepted ?? [])[0] ?? '—'}</div>
        )}
        {q.kind === 'number' && (
          <div className="panel-cream px-8 py-6 font-display text-7xl">
            {Number(rv?.value).toLocaleString('es-CO')} <span className="text-4xl">{String(rv?.unit ?? q.media?.unit ?? '')}</span>
          </div>
        )}
        {q.kind === 'sequence' && rv?.seq && (
          <div className="flex gap-3">
            {(rv.seq as number[]).map((c, i) => (
              <div key={i} className="h-24 w-24 rounded-2xl border-4 border-black/40" style={{ background: SEQ_COLORS[c].hex }} />
            ))}
          </div>
        )}
        {q.kind === 'reflex' && <div className="text-4xl text-cream/80">¡Así reaccionaron!</div>}
        {q.kind === 'challenge' && <div className="text-4xl text-cream/80">El presentador asigna los puntos de este reto.</div>}
        {rv?.explanation && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1 }} className="rounded-2xl bg-black/35 px-6 py-4 text-3xl leading-snug text-cream/90">
            {rv.explanation}
          </motion.div>
        )}
      </div>
      <div className="flex w-[640px] shrink-0 flex-col gap-3 pt-4">
        <div className="title-plain mb-2 text-4xl text-gold-2">Resultados</div>
        {results.length === 0 && <div className="text-3xl text-cream/60">Nadie sumó en esta.</div>}
        {results.slice(0, 9).map((r, i) => {
          const t = teamsById[r.team_id];
          if (!t) return null;
          return (
            <motion.div
              key={r.team_id}
              initial={{ x: 60, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.5 + i * 0.08 }}
              className="flex items-center gap-3 rounded-2xl bg-black/35 px-4 py-2"
            >
              <Avatar id={t.avatar} size={52} ring={t.color} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-display text-2xl">{t.name}</div>
                {r.label && <div className="truncate text-lg text-cream/60">{r.label}</div>}
              </div>
              {r.correct ? <Check className="text-emerald-300" size={34} /> : r.answered ? <X className="text-red-300" size={34} /> : null}
              <div className={`w-28 text-right font-display text-3xl ${r.points > 0 ? 'text-emerald-300' : r.points < 0 ? 'text-red-300' : 'text-cream/50'}`}>
                {r.points > 0 ? '+' : ''}
                {r.points.toLocaleString('es-CO')}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

function lastDeltas(data: TvData) {
  const last = [...data.questions].reverse().find((q) => q.reveal);
  const map: Record<string, number> = {};
  last?.reveal?.results?.forEach((r) => (map[r.team_id] = r.points));
  return map;
}

function LeaderboardView({ data }: { data: TvData }) {
  const deltas = lastDeltas(data);
  const teams = data.teams.map((t) => ({ ...t, delta: deltas[t.id], sub: teamMembers(data, t.id).map((p) => p.nickname).join(' · ') }));
  return (
    <div className="flex h-full flex-col px-40 pb-20 pt-14">
      <div className="mb-8 flex items-center gap-6">
        <Bunu size={120} mood="cool" hat={false} />
        <div className="title-stroke text-8xl">Clasificación</div>
      </div>
      <Leaderboard teams={teams} max={8} big />
    </div>
  );
}

function EventView({ data }: { data: TvData }) {
  const ev = data.room?.active_event;
  const def = ev ? EVENT_BY_TYPE[ev.type] : null;
  if (!ev || !def) return null;
  const team = ev.payload?.team_id ? data.teams.find((t) => t.id === ev.payload.team_id) : null;
  const a = ev.payload?.a ? data.teams.find((t) => t.id === ev.payload.a) : null;
  const b = ev.payload?.b ? data.teams.find((t) => t.id === ev.payload.b) : null;
  const leader = ev.payload?.leader ? data.teams.find((t) => t.id === ev.payload.leader) : null;
  const revanchaTeams = (ev.payload?.teams ?? []).map((id: string) => data.teams.find((t) => t.id === id)).filter(Boolean);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-8 text-center">
      <motion.div initial={{ rotate: -180, scale: 0 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 120, damping: 10 }}>
        <div className="flex h-56 w-56 items-center justify-center rounded-full border-8 border-black/40" style={{ background: def.color, boxShadow: `0 0 120px ${def.color}` }}>
          <Bunu size={170} mood={ev.type === 'grinch' ? 'shock' : ev.type === 'natilla' ? 'cool' : 'party'} hat={false} />
        </div>
      </motion.div>
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 }} className="title-stroke text-[130px] leading-none" style={{ color: def.color }}>
        {def.title}
      </motion.div>
      <div className="max-w-[1300px] text-5xl text-cream">{def.description}</div>
      {team && (
        <div className="flex items-center gap-4 text-5xl">
          <Avatar id={team.avatar} size={100} ring={team.color} /> {team.name} recibe <b className="text-gold-2">{GIFT_LABEL[ev.payload.gift] ?? 'un regalo'}</b>
        </div>
      )}
      {a && b && (
        <div className="flex items-center gap-10 text-5xl">
          <span className="flex items-center gap-3">
            <Avatar id={a.avatar} size={100} ring={a.color} />
            {a.name}
          </span>
          <span className="title-stroke text-7xl">VS</span>
          <span className="flex items-center gap-3">
            <Avatar id={b.avatar} size={100} ring={b.color} />
            {b.name}
          </span>
        </div>
      )}
      {leader && (
        <div className="flex items-center gap-4 text-5xl">
          Líder: <Avatar id={leader.avatar} size={100} ring={leader.color} /> {leader.name}
        </div>
      )}
      {revanchaTeams.length > 0 && <div className="text-4xl text-cream/80">Juegan con doble: {revanchaTeams.map((t: any) => t.name).join(', ')}</div>}
    </div>
  );
}

function RoundComplete({ data }: { data: TvData }) {
  const rd = roundDef(data.round?.round_key);
  const top = rankTeams(data.teams).slice(0, 3);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-10">
      <div className="font-display text-5xl text-cream/80">Terminó la ronda</div>
      <div className="title-stroke text-9xl" style={{ color: rd.accent }}>
        {rd.title}
      </div>
      <div className="flex items-end gap-10">
        {top.map((t, i) => (
          <motion.div key={t.id} initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 + i * 0.2 }} className="flex flex-col items-center gap-3">
            <Avatar id={t.avatar} size={i === 0 ? 150 : 110} ring={t.color} />
            <div className="font-display text-4xl">{t.name}</div>
            <div className="font-display text-4xl text-gold-2">
              <AnimatedNumber value={t.score} />
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function FinalBet({ data }: { data: TvData }) {
  const locked = data.teams.filter((t) => t.bet_locked).length;
  return (
    <div className="flex h-full flex-col items-center justify-center gap-10 px-24 text-center">
      <Trophy size={260} />
      <div className="title-stroke text-[120px] leading-none">El buñuelo definitivo</div>
      <div className="max-w-[1400px] text-5xl text-cream">
        Cada equipo apuesta en secreto hasta la <b className="text-gold-2">mitad de sus puntos</b>. Si acierta la pregunta experta, los gana. Si falla, los pierde.
      </div>
      <div className="flex flex-wrap justify-center gap-5">
        {data.teams.map((t) => (
          <motion.div key={t.id} animate={{ scale: t.bet_locked ? 1 : 0.9, opacity: t.bet_locked ? 1 : 0.5 }} className="flex items-center gap-3 rounded-2xl bg-black/40 px-5 py-3">
            <Avatar id={t.avatar} size={64} ring={t.color} />
            <span className="font-display text-3xl">{t.name}</span>
            {t.bet_locked ? <Lock className="text-gold-2" size={32} /> : <span className="text-2xl text-cream/60">pensando…</span>}
          </motion.div>
        ))}
      </div>
      <div className="font-display text-4xl text-cream/80">
        {locked}/{data.teams.length} apuestas confirmadas
      </div>
    </div>
  );
}

function GameOver({ data }: { data: TvData }) {
  const ranked = useMemo(() => rankTeams(data.teams), [data.teams]);
  const [step, setStep] = useState(0);
  const timers = useRef<number[]>([]);
  useEffect(() => {
    // Revelación dramática: tercero, segundo, primero y luego reconocimientos.
    const seq = [1200, 2400, 3800, 6500];
    timers.current = seq.map((t, i) => window.setTimeout(() => setStep(i + 1), t));
    timers.current.push(window.setTimeout(() => fireConfetti('big'), 3900));
    return () => timers.current.forEach((id) => window.clearTimeout(id));
  }, []);
  const podium = [ranked[1], ranked[0], ranked[2]];
  const heights = [300, 400, 220];
  const show = [step >= 2, step >= 3, step >= 1];
  const teamsById = Object.fromEntries(data.teams.map((t) => [t.id, t]));
  return (
    <div className="flex h-full flex-col items-center px-20 pt-10">
      <div className="title-stroke text-8xl">¡Tenemos campeones!</div>
      <div className="mt-4 flex flex-1 items-end gap-8">
        {podium.map((t, i) =>
          t ? (
            <div key={t.id} className="flex w-[380px] flex-col items-center">
              <AnimatePresence>
                {show[i] && (
                  <motion.div initial={{ y: -200, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 120, damping: 12 }} className="mb-4 flex flex-col items-center gap-2">
                    {i === 1 && <Trophy size={190} />}
                    <Avatar id={t.avatar} size={i === 1 ? 140 : 110} ring={t.color} />
                    <div className="text-center font-display text-4xl">{t.name}</div>
                    <div className="font-display text-4xl text-gold-2">{t.score.toLocaleString('es-CO')}</div>
                  </motion.div>
                )}
              </AnimatePresence>
              <div
                className="flex w-full items-start justify-center rounded-t-3xl border-4 border-b-0 border-black/40 pt-4 font-display text-8xl text-night"
                style={{ height: heights[i], background: i === 1 ? 'linear-gradient(#ffe28a,#f5b82e)' : i === 0 ? 'linear-gradient(#e5e7eb,#9ca3af)' : 'linear-gradient(#f0b27a,#b45309)' }}
              >
                {i === 1 ? 1 : i === 0 ? 2 : 3}
              </div>
            </div>
          ) : (
            <div key={i} className="w-[380px]" />
          ),
        )}
      </div>
      {step >= 4 && data.achievements.length > 0 && (
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap justify-center gap-3 bg-black/60 px-10 py-5">
          {data.achievements
            .filter((a) => a.award_key !== 'bunuelo_legendario')
            .map((a, i) => {
              const t = teamsById[a.team_id];
              return (
                <motion.div key={a.id} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.25 }} className="flex items-center gap-3 rounded-2xl border-2 border-gold/50 bg-plum/80 px-4 py-2">
                  {t && <Avatar id={t.avatar} size={48} ring={t.color} />}
                  <div>
                    <div className="font-display text-2xl text-gold-2">{a.title}</div>
                    <div className="text-lg">{t?.name}</div>
                  </div>
                </motion.div>
              );
            })}
        </div>
      )}
    </div>
  );
}
