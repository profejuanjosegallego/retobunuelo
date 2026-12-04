// Interfaz móvil de participantes: ingreso sin correo, equipos, respuestas,
// comodines, apuestas y reconexión automática. La música en el celular es opcional (botón de sonido).
import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, Crown, Lock, LogOut, Plus, Send, Shuffle, Users, Undo2, Eye, Volume2, VolumeX } from 'lucide-react';
import { music } from '../audio/MusicEngine';
import { useTvAudio } from '../views/useTvAudio';
import { ensureAnonSession, onlineConfigured, supabase } from '../lib/supabase';
import { api, friendly } from '../online/api';
import { useRoom, type RoomHook } from '../online/useRoom';
import { Avatar, AVATARS, Emblem, EMBLEMS, TEAM_COLORS } from '../ui/avatars';
import { Bunu } from '../ui/brand';
import { Backdrop } from '../ui/Backdrop';
import { ConnBadge, TimerRing, useCountdown, AnimatedNumber } from '../ui/widgets';
import { OptionMarker, OPTION_STYLE, ReflexIcon, CATEGORY_LABEL } from '../views/shared';
import { randomNickname, validateNickname } from '../lib/names';
import { roundDef, MODE_BY_KEY } from '../game/rounds';
import { POWERUPS } from '../game/events';
import { maxBet, rankTeams } from '../game/scoring';
import { reflexTimeline, SEQ_COLORS } from '../game/generators';
import type { GameQuestionRow, PowerupId } from '../game/types';
import { Loading } from '../App';

export function OfflineNotice() {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 p-8 text-center">
      <Bunu size={140} mood="sad" />
      <h1 className="title-stroke text-3xl">Modo en línea no configurado</h1>
      <p className="max-w-md text-cream/80">
        Este sitio no tiene las variables de Supabase. Puedes usar el <a className="underline" href={`${import.meta.env.BASE_URL}local`}>modo sin internet</a> o{' '}
        <a className="underline" href={`${import.meta.env.BASE_URL}practice`}>practicar</a>.
      </p>
    </div>
  );
}

const vibrate = (p: number | number[]) => {
  try {
    navigator.vibrate?.(p);
  } catch {
    /* no soportado */
  }
};

export default function Play() {
  const { roomCode } = useParams();
  const nav = useNavigate();
  const [roomId, setRoomId] = useState<string | null>(null);
  const [uid, setUid] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const code = (roomCode ?? '').toUpperCase();

  useEffect(() => {
    if (!onlineConfigured || !code) {
      setChecking(false);
      return;
    }
    (async () => {
      try {
        const session = await ensureAnonSession();
        setUid(session.user.id);
        // Reconexión: si este dispositivo ya está en la sala, entra directo.
        const { data } = await supabase
          .from('participants')
          .select('id, room_id, role, game_rooms!inner(code)')
          .eq('user_id', session.user.id)
          .eq('role', 'player')
          .eq('game_rooms.code', code);
        if (data && data.length) setRoomId(data[0].room_id);
      } catch (e) {
        setErr(friendly(e));
      } finally {
        setChecking(false);
      }
    })();
  }, [code]);

  if (!onlineConfigured) return <OfflineNotice />;
  if (!code) {
    return <CodeEntry onCode={(c) => nav(`/play/${c}`)} />;
  }
  if (checking) return <Loading text="Buscando tu sala…" />;
  if (!roomId)
    return (
      <JoinForm
        code={code}
        initialError={err}
        onJoined={(r) => {
          localStorage.setItem('bunuelo-last-room', code);
          setRoomId(r);
        }}
      />
    );
  return <PlayLive roomId={roomId} uid={uid!} code={code} />;
}

function CodeEntry({ onCode }: { onCode: (c: string) => void }) {
  const [c, setC] = useState(localStorage.getItem('bunuelo-last-room') ?? '');
  return (
    <Shell>
      <div className="flex flex-col items-center gap-5 pt-10">
        <Bunu size={130} />
        <h1 className="title-stroke text-4xl">Unirse</h1>
        <input
          className="input-game text-center font-display !text-3xl uppercase tracking-[0.3em]"
          value={c}
          maxLength={5}
          placeholder="CÓDIGO"
          onChange={(e) => setC(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())}
        />
        <button className="btn-game btn-green w-full" disabled={c.length !== 5} onClick={() => onCode(c)}>
          Entrar
        </button>
      </div>
    </Shell>
  );
}

function Shell({ children, theme = 'lobby' }: { children: React.ReactNode; theme?: any }) {
  return (
    <div className="relative min-h-full">
      <div className="fixed inset-0">
        <Backdrop theme={theme} />
      </div>
      <div className="relative z-10 mx-auto flex min-h-full max-w-md flex-col px-4 pb-8 pt-4">{children}</div>
    </div>
  );
}

function JoinForm({ code, onJoined, initialError }: { code: string; onJoined: (roomId: string) => void; initialError: string | null }) {
  const [nick, setNick] = useState('');
  const [avatar, setAvatar] = useState<string>(AVATARS[Math.floor(Math.random() * AVATARS.length)].id);
  const [gen, setGen] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(initialError);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const v = validateNickname(nick);
    if (v) return setErr(v);
    setBusy(true);
    setErr(null);
    try {
      await ensureAnonSession();
      const r = await api.join(code, nick.trim(), avatar, gen);
      vibrate(30);
      onJoined(r.room_id);
    } catch (e) {
      setErr(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h1 className="title-stroke text-3xl">¡A jugar!</h1>
          <span className="chip font-display !text-lg">Sala {code}</span>
        </div>
        <div className="panel flex flex-col gap-4 p-4">
          <label className="font-display text-lg text-gold-2" htmlFor="nick">
            Tu apodo
          </label>
          <div className="flex gap-2">
            <input
              id="nick"
              className="input-game"
              maxLength={16}
              value={nick}
              placeholder="Ej.: Natilla Ninja"
              autoComplete="off"
              onChange={(e) => setNick(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
            />
            <button className="btn-game btn-ghost btn-sm" onClick={() => setNick(randomNickname())} aria-label="Apodo al azar">
              <Shuffle size={18} />
            </button>
          </div>
          <p className="text-xs text-cream/60">Solo un apodo: no pedimos nombres, correos, fotos ni edades.</p>
          <div className="font-display text-lg text-gold-2">Tu personaje</div>
          <div className="grid grid-cols-4 gap-2">
            {AVATARS.map((a) => (
              <button
                key={a.id}
                onClick={() => setAvatar(a.id)}
                className={`flex flex-col items-center rounded-xl p-1 ${avatar === a.id ? 'bg-gold/30 ring-2 ring-gold' : 'bg-black/20'}`}
                aria-label={a.name}
              >
                <Avatar id={a.id} size={52} />
                <span className="text-[10px] text-cream/80">{a.name}</span>
              </button>
            ))}
          </div>
          <div className="font-display text-lg text-gold-2">¿En qué grupo juegas? (opcional)</div>
          <div className="grid grid-cols-3 gap-2">
            {[
              ['nino', 'Peques'],
              ['joven', 'Jóvenes'],
              ['adulto', 'Adultos'],
            ].map(([k, l]) => (
              <button key={k} className={`btn-game btn-sm ${gen === k ? '' : 'btn-ghost'}`} onClick={() => setGen(gen === k ? null : k)}>
                {l}
              </button>
            ))}
          </div>
          <p className="text-xs text-cream/60">Sirve para armar equipos que mezclen generaciones.</p>
          {err && <div className="rounded-lg bg-red-500/20 p-2 text-sm text-red-200">{err}</div>}
          <button className="btn-game btn-green w-full text-xl" onClick={submit} disabled={busy}>
            {busy ? 'Entrando…' : 'Entrar a la sala'}
          </button>
        </div>
      </div>
    </Shell>
  );
}

// ---------------------------------------------------------------------------

function PlayLive({ roomId, uid, code }: { roomId: string; uid: string; code: string }) {
  const room = useRoom(roomId, 'player');
  const me = room.participants.find((p) => p.user_id === uid) ?? null;
  const membership = me ? room.members.find((m) => m.participant_id === me.id) : undefined;
  const team = membership ? room.teams.find((t) => t.id === membership.team_id) : undefined;
  const isCaptain = !!membership?.is_captain;
  const teamMembers = team ? room.members.filter((m) => m.team_id === team.id).map((m) => room.participants.find((p) => p.id === m.participant_id)!).filter(Boolean) : [];
  useTvAudio(room, undefined, { phone: true });

  // Latido: mantiene la presencia y permite detectar desconexiones del capitán.
  useEffect(() => {
    api.heartbeat(roomId).catch(() => undefined);
    const id = window.setInterval(() => api.heartbeat(roomId).catch(() => undefined), 15000);
    return () => window.clearInterval(id);
  }, [roomId]);

  if (!room.room) return <Loading text="Conectando con la sala…" />;
  if (!me)
    return (
      <Shell>
        <div className="flex flex-col items-center gap-4 pt-16 text-center">
          <Bunu size={120} mood="shock" />
          <div className="font-display text-2xl">Ya no estás en esta sala.</div>
          <button className="btn-game" onClick={() => location.reload()}>
            Volver a entrar
          </button>
        </div>
      </Shell>
    );

  const phase = room.room.phase;
  const rd = roundDef(room.round?.round_key);
  const ctx: Ctx = { room, me, team, isCaptain, teamMembers, roomId, code };

  return (
    <Shell theme={phase === 'LOBBY' || phase === 'TEAM_SELECTION' ? 'lobby' : phase === 'GAME_OVER' ? 'victory' : rd.theme}>
      <header className="mb-3 flex items-center gap-2">
        <Avatar id={me.avatar} size={44} ring={team?.color ?? '#f5b82e'} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-lg leading-tight">{me.nickname}</div>
          <div className="flex items-center gap-1 truncate text-xs text-cream/70">
            {team ? (
              <>
                <Emblem id={team.emblem} color={team.color} size={14} /> {team.is_solo ? 'Individual' : team.name}
                {isCaptain && !team.is_solo && <Crown size={12} className="text-gold-2" />}
              </>
            ) : (
              'Sin equipo'
            )}
          </div>
        </div>
        {team && (
          <div className="text-right">
            <div className="font-display text-xl text-gold-2">
              <AnimatedNumber value={team.score} />
            </div>
            <div className="text-[10px] uppercase text-cream/60">puntos</div>
          </div>
        )}
        <SoundToggle />
        <ConnBadge conn={room.conn} />
      </header>
      <AnimatePresence mode="wait">
        <motion.div
          key={phase + (room.question?.id ?? '')}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          className="flex flex-1 flex-col"
        >
          <PhaseScreen ctx={ctx} />
        </motion.div>
      </AnimatePresence>
      {room.room.paused && (
        <div className="fixed inset-x-0 bottom-0 z-40 bg-black/80 p-3 text-center font-display text-lg text-gold-2">Juego en pausa</div>
      )}
    </Shell>
  );
}

interface Ctx {
  room: RoomHook;
  me: NonNullable<RoomHook['participants'][number]>;
  team: RoomHook['teams'][number] | undefined;
  isCaptain: boolean;
  teamMembers: RoomHook['participants'];
  roomId: string;
  code: string;
}

// Sonido opcional en el celular: el navegador exige un toque para sonar, y así cada
// jugador decide si quiere música (en la fiesta pueden ser muchos celulares a la vez).
function SoundToggle() {
  const [on, setOn] = useState(() => music.unlocked && !music.state.muted);
  useEffect(() => music.subscribe((s) => setOn(s.unlocked && !s.muted)), []);
  useEffect(() => music.preload(), []);
  const [stuck, setStuck] = useState(false);
  const toggle = async () => {
    if (on) return music.setVolumes({ muted: true });
    if (!music.unlocked) await music.unlock({ phone: true });
    music.setVolumes({ muted: false });
    music.sfx('correct'); // confirmación audible
    vibrate(15);
    window.setTimeout(() => setStuck(!music.running), 400);
  };
  return (
    <div className="relative">
      <button className={`btn-game btn-sm ${on ? 'btn-green' : 'btn-ghost'}`} onClick={toggle} aria-label={on ? 'Silenciar' : 'Activar sonido'}>
        {on ? <Volume2 size={16} /> : <VolumeX size={16} />}
      </button>
      {stuck && on && (
        <div className="absolute right-0 top-full z-40 mt-1 w-56 rounded-xl bg-night-2 p-2 text-xs text-cream shadow-lg" onClick={() => setStuck(false)}>
          ¿No suena? Sube el volumen de multimedia del celular y toca la pantalla una vez.
        </div>
      )}
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-1 flex-col items-center justify-center gap-4 py-6 text-center">{children}</div>;
}

function PhaseScreen({ ctx }: { ctx: Ctx }) {
  const { room, team } = ctx;
  const phase = room.room!.phase;
  const q = room.question;

  if (phase === 'LOBBY' || phase === 'TEAM_SELECTION') return <LobbyPlayer ctx={ctx} />;
  if (!team)
    return (
      <Center>
        <Bunu size={120} mood="shock" />
        <div className="font-display text-xl">Aún no tienes equipo.</div>
        <div className="text-cream/70">El presentador te asignará uno.</div>
      </Center>
    );
  if (phase === 'ROUND_INTRO') {
    const rd = roundDef(room.round?.round_key);
    return (
      <Center>
        <div className="font-display text-cream/70">Ronda {room.round?.position}</div>
        <div className="title-stroke text-4xl" style={{ color: rd.accent }}>
          {rd.title}
        </div>
        <div className="text-cream/80">{rd.tagline}</div>
        <div className="mt-4 text-sm text-cream/60">Mira la pantalla grande</div>
      </Center>
    );
  }
  if (phase === 'QUESTION_PREVIEW' && q) {
    const watch = q.media?.game === 'memory' || q.media?.game === 'sequence' || q.media?.game === 'ear';
    return (
      <Center>
        <div className="chip">{CATEGORY_LABEL[q.category] ?? q.category}</div>
        {watch ? (
          <>
            <Eye size={64} className="text-gold-2" />
            <div className="title-stroke text-3xl">{q.media?.game === 'ear' ? '¡Escuchen con atención!' : '¡Miren la pantalla!'}</div>
            <div className="text-cream/70">En un momento podrán responder.</div>
          </>
        ) : (
          <>
            <div className="font-display text-2xl leading-snug">{q.prompt}</div>
            <div className="text-cream/60">Prepárate…</div>
          </>
        )}
      </Center>
    );
  }
  if ((phase === 'QUESTION_ACTIVE' || phase === 'QUESTION_CLOSED') && q) return <AnswerScreen ctx={ctx} q={q} />;
  if (phase === 'ANSWER_REVEAL' && q) return <RevealPlayer ctx={ctx} q={q} />;
  if (phase === 'LEADERBOARD' || phase === 'ROUND_COMPLETE') return <StandingPlayer ctx={ctx} />;
  if (phase === 'SPECIAL_EVENT')
    return (
      <Center>
        <Bunu size={120} mood="party" />
        <div className="title-stroke text-3xl">¡Evento sorpresa!</div>
        <div className="text-cream/80">Mira la pantalla grande.</div>
      </Center>
    );
  if (phase === 'FINAL_BET') return <BetScreen ctx={ctx} />;
  if (phase === 'GAME_OVER') return <GameOverPlayer ctx={ctx} />;
  return (
    <Center>
      <Bunu size={100} />
    </Center>
  );
}

// ---------------------------------------------------------------------------
// Sala de espera y equipos
// ---------------------------------------------------------------------------
function LobbyPlayer({ ctx }: { ctx: Ctx }) {
  const { room, team, isCaptain, me } = ctx;
  const mode = MODE_BY_KEY[room.room!.participation_mode];
  const canCreate = mode.playersCreateTeams && room.settings?.players_create_teams !== false;
  const [creating, setCreating] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const max = room.settings?.team_max ?? mode.teamMax;

  if (room.room!.participation_mode === 'individual')
    return (
      <Center>
        <motion.div animate={{ y: [0, -10, 0] }} transition={{ repeat: Infinity, duration: 2.4 }}>
          <Avatar id={me.avatar} size={150} ring={team?.color ?? '#f5b82e'} />
        </motion.div>
        <div className="title-stroke text-3xl">¡Estás dentro!</div>
        <div className="text-cream/80">Juegas por tu cuenta. Espera a que el presentador empiece.</div>
        <div className="chip">
          <Users size={14} /> {room.participants.length} en la sala
        </div>
      </Center>
    );

  if (creating) return <CreateTeam ctx={ctx} onDone={() => setCreating(false)} />;

  return (
    <div className="flex flex-col gap-3">
      <div className="panel p-3 text-sm text-cream/80">
        <b className="text-gold-2">{mode.title}.</b> Equipos de hasta {max}. {isCaptain && team && !team.is_solo ? 'Eres capitán: tú confirmas las respuestas.' : 'El capitán de cada equipo confirma las respuestas; los demás pueden sugerir.'}
      </div>
      {team && (
        <div className="panel flex items-center gap-3 p-3" style={{ borderColor: team.color }}>
          <Avatar id={team.avatar} size={56} ring={team.color} />
          <div className="min-w-0 flex-1">
            <div className="font-display text-xl">{team.name}</div>
            <div className="truncate text-xs text-cream/70">{ctx.teamMembers.map((p) => p.nickname).join(' · ')}</div>
            {team.is_family && <div className="text-xs font-bold text-pink-200">Mamá e hija</div>}
          </div>
          {canCreate && (
            <button
              className="btn-game btn-ghost btn-sm"
              onClick={async () => {
                try {
                  await api.leaveTeam(ctx.roomId);
                } catch (e) {
                  setErr(friendly(e));
                }
              }}
            >
              <LogOut size={16} />
            </button>
          )}
        </div>
      )}
      {team && isCaptain && !team.is_solo && (
        <FamilyCheck
          checked={!!team.is_family}
          onChange={async (v) => {
            setErr(null);
            try {
              await api.setTeamFamily(team.id, v);
              vibrate(15);
            } catch (e) {
              setErr(friendly(e));
            }
          }}
        />
      )}
      {!canCreate && !team && (
        <Center>
          <Bunu size={110} mood="wink" />
          <div className="font-display text-xl">El presentador armará los equipos.</div>
        </Center>
      )}
      {canCreate && (
        <>
          <div className="font-display text-lg text-gold-2">Equipos</div>
          {room.teams.length === 0 && <div className="text-sm text-cream/60">Todavía no hay equipos. ¡Crea el primero!</div>}
          {room.teams.map((t) => {
            const count = room.members.filter((m) => m.team_id === t.id).length;
            const mine = team?.id === t.id;
            return (
              <button
                key={t.id}
                disabled={mine || count >= max}
                onClick={async () => {
                  setErr(null);
                  try {
                    await api.joinTeam(t.id);
                    vibrate(20);
                  } catch (e) {
                    setErr(friendly(e));
                  }
                }}
                className={`flex items-center gap-3 rounded-2xl border-2 p-2 text-left ${mine ? 'border-gold bg-gold/15' : 'border-white/15 bg-black/30'} disabled:opacity-60`}
              >
                <Avatar id={t.avatar} size={44} ring={t.color} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-display">{t.name}</div>
                  <div className="text-xs text-cream/60">
                    {count}/{max} integrantes{t.is_family ? ' · mamá e hija' : ''}
                  </div>
                </div>
                {mine ? <Check className="text-gold-2" /> : count >= max ? <Lock size={18} /> : <Plus />}
              </button>
            );
          })}
          <button className="btn-game btn-green mt-2" onClick={() => setCreating(true)}>
            <Plus /> Crear equipo
          </button>
        </>
      )}
      {err && <div className="rounded-lg bg-red-500/20 p-2 text-sm text-red-200">{err}</div>}
    </div>
  );
}

function FamilyCheck({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={`flex items-center gap-3 rounded-2xl border-2 p-3 ${checked ? 'border-pink-300 bg-pink-500/20' : 'border-white/15 bg-black/30'}`}>
      <input type="checkbox" className="h-6 w-6 accent-pink-400" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <b>Somos mamá e hija</b>
        <span className="block text-xs text-cream/70">Les saldrán preguntas de "¿qué tanto se conocen?".</span>
      </span>
    </label>
  );
}

function CreateTeam({ ctx, onDone }: { ctx: Ctx; onDone: () => void }) {
  const [name, setName] = useState('');
  const [color, setColor] = useState(TEAM_COLORS[Math.floor(Math.random() * TEAM_COLORS.length)]);
  const [avatar, setAvatar] = useState<string>(ctx.me.avatar);
  const [emblem, setEmblem] = useState('star');
  const [family, setFamily] = useState(ctx.room.room!.participation_mode === 'madres_hijas');
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    const v = validateNickname(name.slice(0, 16));
    if (name.trim().length < 2) return setErr('El nombre necesita al menos 2 letras.');
    if (v && v.includes('permitido')) return setErr(v);
    try {
      const id = await api.playerCreateTeam(ctx.roomId, { name: name.trim(), color, avatar, emblem });
      if (family) await api.setTeamFamily(id, true);
      vibrate(30);
      onDone();
    } catch (e) {
      setErr(friendly(e));
    }
  };
  return (
    <div className="panel flex flex-col gap-3 p-4">
      <div className="title-plain text-2xl text-gold-2">Nuevo equipo</div>
      <input className="input-game" maxLength={24} value={name} placeholder="Nombre del equipo" onChange={(e) => setName(e.target.value)} />
      <div className="text-sm font-bold">Color</div>
      <div className="flex flex-wrap gap-2">
        {TEAM_COLORS.map((c) => (
          <button key={c} onClick={() => setColor(c)} className={`h-9 w-9 rounded-full border-4 ${color === c ? 'border-white' : 'border-black/30'}`} style={{ background: c }} aria-label={c} />
        ))}
      </div>
      <div className="text-sm font-bold">Emblema</div>
      <div className="flex flex-wrap gap-2">
        {Object.keys(EMBLEMS).map((e) => (
          <button key={e} onClick={() => setEmblem(e)} className={`rounded-lg p-1 ${emblem === e ? 'bg-white/25' : ''}`}>
            <Emblem id={e} color={color} size={34} />
          </button>
        ))}
      </div>
      <div className="text-sm font-bold">Avatar</div>
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {AVATARS.map((a) => (
          <button key={a.id} onClick={() => setAvatar(a.id)} className={`rounded-full ${avatar === a.id ? 'ring-4 ring-white' : ''}`}>
            <Avatar id={a.id} size={48} ring={color} />
          </button>
        ))}
      </div>
      <FamilyCheck checked={family} onChange={setFamily} />
      {err && <div className="rounded-lg bg-red-500/20 p-2 text-sm text-red-200">{err}</div>}
      <div className="flex gap-2">
        <button className="btn-game btn-ghost flex-1" onClick={onDone}>
          Cancelar
        </button>
        <button className="btn-game btn-green flex-1" onClick={save}>
          Crear
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Responder
// ---------------------------------------------------------------------------
function AnswerScreen({ ctx, q }: { ctx: Ctx; q: GameQuestionRow }) {
  const { room, team, isCaptain, me } = ctx;
  const closed = room.room!.phase === 'QUESTION_CLOSED';
  const teamScope = q.scope === 'team';
  const myTeamSub = room.submissions.find((s) => s.game_question_id === q.id && s.team_id === team?.id && s.team_scope);
  const mySub = room.submissions.find((s) => s.game_question_id === q.id && s.participant_id === me.id);
  const submitted = teamScope ? myTeamSub : mySub;
  const myUses = room.powerupUses.filter((u) => u.team_id === team?.id && u.game_question_id === q.id);
  const extra = myUses.some((u) => u.powerup_id === 'tiempo') ? 10000 : 0;
  const deadline = room.room!.phase_deadline ? new Date(new Date(room.room!.phase_deadline).getTime() + extra).toISOString() : null;
  const ms = useCountdown(closed ? null : deadline, room.room!.paused ? room.room!.paused_remaining_ms : null);
  const [err, setErr] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [suggestions, setSuggestions] = useState<Record<string, string[]>>({});
  const canAnswer = !closed && (teamScope ? isCaptain : true);
  const milagro = q.modifiers?.some((m) => m.type === 'milagro');
  const removed = new Set([...(q.removed_options ?? []), ...myUses.flatMap((u) => (u.meta?.removed as string[]) ?? [])]);

  useEffect(
    () =>
      room.onBroadcast((ev) => {
        if (ev.event !== 'suggest' || ev.payload.team_id !== team?.id || ev.payload.gq !== q.id) return;
        setSuggestions((s) => {
          const next = { ...s };
          Object.keys(next).forEach((k) => (next[k] = next[k].filter((n) => n !== ev.payload.nickname)));
          next[ev.payload.option] = [...(next[ev.payload.option] ?? []), ev.payload.nickname];
          return next;
        });
      }),
    [room, team?.id, q.id],
  );

  const send = useCallback(
    async (answer: Record<string, unknown>) => {
      if (!canAnswer) return;
      setSending(true);
      setErr(null);
      try {
        await api.submit(q.id, answer);
        vibrate(40);
        room.reload(['submissions']);
      } catch (e) {
        setErr(friendly(e));
      } finally {
        setSending(false);
      }
    },
    [canAnswer, q.id, room],
  );

  const suggest = (option: string) => {
    room.broadcast('suggest', { team_id: team?.id, gq: q.id, option, nickname: me.nickname });
    setSuggestions((s) => ({ ...s, [option]: [...new Set([...(s[option] ?? []), 'Tú'])] }));
    vibrate(15);
  };

  const locked = !!submitted && !(milagro && submitted.revision === 0);

  let pad: React.ReactNode = null;
  if (q.kind === 'mcq' || q.kind === 'majority' || (q.kind === 'mutual' && q.media?.subtype !== 'who')) {
    pad = (
      <div className="grid grid-cols-1 gap-3">
        {q.options.map((o, i) => {
          const chosen = submitted?.answer?.option === o.id;
          const isRemoved = removed.has(o.id);
          return (
            <button
              key={o.id}
              disabled={isRemoved || sending || closed || (locked && !chosen)}
              onClick={() => (canAnswer ? (!locked ? send({ option: o.id }) : undefined) : suggest(o.id))}
              className={`relative flex min-h-[64px] items-center gap-3 rounded-2xl border-4 px-3 py-2 text-left transition active:scale-[0.98] disabled:opacity-35 ${
                chosen ? 'border-white' : 'border-black/40'
              }`}
              style={{ background: `linear-gradient(180deg, ${OPTION_STYLE[i].color}, ${OPTION_STYLE[i].dark})` }}
            >
              <OptionMarker index={i} size={42} />
              <span className={`flex-1 font-display text-lg leading-tight text-white drop-shadow ${isRemoved ? 'line-through' : ''}`}>{o.label}</span>
              {chosen && <Check className="text-white" size={30} strokeWidth={4} />}
              {suggestions[o.id]?.length ? (
                <span className="absolute -top-2 right-2 rounded-full bg-night px-2 text-xs font-bold text-gold-2">{suggestions[o.id].join(', ')}</span>
              ) : null}
            </button>
          );
        })}
      </div>
    );
  } else if (q.kind === 'mutual') {
    pad = (
      <div className="grid grid-cols-2 gap-3">
        {ctx.teamMembers.map((p) => {
          const chosen = submitted?.answer?.option === p.id;
          return (
            <button
              key={p.id}
              disabled={sending || closed || (locked && !chosen)}
              onClick={() => !locked && send({ option: p.id })}
              className={`flex flex-col items-center gap-2 rounded-2xl border-4 p-3 ${chosen ? 'border-white bg-pink-500/40' : 'border-black/30 bg-black/30'} disabled:opacity-40`}
            >
              <Avatar id={p.avatar} size={70} />
              <span className="font-display text-lg">{p.id === me.id ? 'Yo' : p.nickname}</span>
            </button>
          );
        })}
      </div>
    );
  } else if (q.kind === 'text') {
    pad = <TextPad disabled={!canAnswer || locked || sending} onSend={(t) => send({ text: t })} placeholder="Escribe tu respuesta" sent={submitted?.answer?.text} />;
  } else if (q.kind === 'number') {
    pad = <NumberPad disabled={!canAnswer || locked || sending} unit={String(q.media?.unit ?? '')} onSend={(v) => send({ value: v })} sent={submitted?.answer?.value} />;
  } else if (q.kind === 'sequence') {
    pad = <SequencePad length={Number(q.media?.seqLength ?? 4)} disabled={!canAnswer || locked || sending} onSend={(seq) => send({ seq })} />;
  } else if (q.kind === 'reflex') {
    pad = <ReflexGame q={q} disabled={!!mySub || closed} onDone={(a) => send(a)} />;
  } else if (q.kind === 'challenge') {
    pad = <ChallengePlayer ctx={ctx} q={q} />;
  }

  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex items-start gap-3">
        <div className="flex-1">
          <div className="mb-1 flex flex-wrap gap-1">
            <span className="chip">{CATEGORY_LABEL[q.category] ?? q.category}</span>
            {q.special === 'final' && <span className="chip !text-gold-2">GRAN FINAL</span>}
            {milagro && <span className="chip !text-indigo-200">Milagro: puedes corregir una vez</span>}
          </div>
          {q.media?.emoji && <div className="text-5xl leading-tight">{String(q.media.emoji)}</div>}
          <div className={`font-display leading-snug ${q.prompt.length > 90 ? 'text-lg' : 'text-xl'}`}>{q.prompt}</div>
        </div>
        {q.kind !== 'challenge' && <TimerRing ms={closed ? 0 : ms} total={q.time_limit_s} size={64} paused={room.room!.paused} />}
      </div>
      {teamScope && !isCaptain && q.kind !== 'challenge' && q.kind !== 'reflex' && (
        <div className="rounded-xl bg-black/30 p-2 text-center text-sm text-cream/80">Toca para sugerir. Tu capitán confirma la respuesta.</div>
      )}
      {pad}
      {isCaptain && teamScope && !submitted && !closed && ['mcq', 'text', 'number', 'sequence'].includes(q.kind) && !q.special && <PowerupBar ctx={ctx} q={q} />}
      {submitted && q.kind !== 'reflex' && (
        <motion.div initial={{ scale: 0.8 }} animate={{ scale: 1 }} className="rounded-2xl bg-emerald-500/20 p-3 text-center font-display text-lg text-emerald-200">
          <Check className="mr-1 inline" /> {teamScope && !isCaptain ? 'Tu capitán ya respondió' : '¡Respuesta enviada!'}
          {milagro && submitted.revision === 0 && <div className="text-sm text-indigo-200">Puedes cambiarla una vez antes del cierre.</div>}
        </motion.div>
      )}
      {closed && !submitted && q.kind !== 'challenge' && <div className="rounded-2xl bg-red-500/20 p-3 text-center font-display text-lg">Se acabó el tiempo</div>}
      {err && <div className="rounded-lg bg-red-500/20 p-2 text-sm text-red-200">{err}</div>}
    </div>
  );
}

function TextPad({ disabled, onSend, placeholder, sent }: { disabled: boolean; onSend: (t: string) => void; placeholder: string; sent?: string }) {
  const [t, setT] = useState('');
  if (sent) return <div className="panel-cream p-4 text-center font-display text-2xl">{sent}</div>;
  return (
    <div className="flex flex-col gap-2">
      <input className="input-game !text-xl" value={t} maxLength={80} placeholder={placeholder} disabled={disabled} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && t.trim() && onSend(t.trim())} autoComplete="off" />
      <button className="btn-game btn-green" disabled={disabled || !t.trim()} onClick={() => onSend(t.trim())}>
        <Send /> Enviar
      </button>
    </div>
  );
}

function NumberPad({ disabled, onSend, unit, sent }: { disabled: boolean; onSend: (v: number) => void; unit: string; sent?: number }) {
  const [v, setV] = useState('');
  if (sent != null)
    return (
      <div className="panel-cream p-4 text-center font-display text-3xl">
        {Number(sent).toLocaleString('es-CO')} {unit}
      </div>
    );
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '⌫'];
  const parsed = Number(v.replace(/\./g, '').replace(',', '.'));
  return (
    <div className="flex flex-col gap-2">
      <div className="panel-cream flex items-baseline justify-center gap-2 p-3 font-display text-4xl">
        <span>{v ? Number.isFinite(parsed) ? parsed.toLocaleString('es-CO', { maximumFractionDigits: 3 }) : v : '0'}</span>
        <span className="text-lg">{unit}</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {keys.map((k) => (
          <button
            key={k}
            disabled={disabled}
            className="btn-game btn-ghost !py-3 !text-2xl"
            onClick={() => setV((x) => (k === '⌫' ? x.slice(0, -1) : k === ',' ? (x.includes(',') ? x : x + ',') : (x + k).slice(0, 14)))}
          >
            {k}
          </button>
        ))}
      </div>
      <button className="btn-game btn-green" disabled={disabled || !v || !Number.isFinite(parsed)} onClick={() => onSend(parsed)}>
        <Send /> Enviar estimación
      </button>
    </div>
  );
}

function SequencePad({ length, disabled, onSend }: { length: number; disabled: boolean; onSend: (s: number[]) => void }) {
  const [seq, setSeq] = useState<number[]>([]);
  const add = (c: number) => {
    if (disabled || seq.length >= length) return;
    vibrate(12);
    const next = [...seq, c];
    setSeq(next);
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-h-10 flex-wrap justify-center gap-1">
        {Array.from({ length }).map((_, i) => (
          <span key={i} className="h-8 w-8 rounded-lg border-2 border-white/30" style={{ background: seq[i] != null ? SEQ_COLORS[seq[i]].hex : 'transparent' }} />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {SEQ_COLORS.map((c, i) => (
          <button key={c.name} disabled={disabled} onClick={() => add(i)} className="h-24 rounded-3xl border-4 border-black/40 active:scale-95 disabled:opacity-40" style={{ background: c.hex }} aria-label={c.name} />
        ))}
      </div>
      <div className="flex gap-2">
        <button className="btn-game btn-ghost flex-1" disabled={disabled || !seq.length} onClick={() => setSeq((s) => s.slice(0, -1))}>
          <Undo2 /> Borrar
        </button>
        <button className="btn-game btn-green flex-1" disabled={disabled || seq.length !== length} onClick={() => onSend(seq)}>
          <Send /> Enviar
        </button>
      </div>
    </div>
  );
}

/** Minijuego de reflejos. El tiempo se mide localmente (sin latencia de red). */
function ReflexGame({ q, disabled, onDone }: { q: GameQuestionRow; disabled: boolean; onDone: (a: Record<string, unknown>) => void }) {
  const spec = q.media?.reflex;
  const [state, setState] = useState<'wait' | 'distractor' | 'golden' | 'done'>('wait');
  const [icon, setIcon] = useState<string>('');
  const [result, setResult] = useState<string | null>(null);
  const shownAt = useRef<number>(0);
  const doneRef = useRef(false);
  const timers = useRef<number[]>([]);

  const finish = useCallback(
    (a: Record<string, unknown>, label: string) => {
      if (doneRef.current) return;
      doneRef.current = true;
      timers.current.forEach((t) => window.clearTimeout(t));
      setState('done');
      setResult(label);
      vibrate(a.false_start ? [60, 40, 60] : 40);
      onDone(a);
    },
    [onDone],
  );

  useEffect(() => {
    if (!spec || disabled) return;
    if (spec.variant === 'oddone') {
      shownAt.current = performance.now();
      return;
    }
    const tl = reflexTimeline(spec.seed, spec.distractors ?? 1);
    tl.forEach((ev) => {
      timers.current.push(
        window.setTimeout(() => {
          if (doneRef.current) return;
          setIcon(ev.icon);
          if (ev.type === 'golden') {
            requestAnimationFrame(() => (shownAt.current = performance.now()));
            setState('golden');
          } else {
            setState('distractor');
            timers.current.push(window.setTimeout(() => !doneRef.current && setState('wait'), 700));
          }
        }, ev.at),
      );
    });
    return () => timers.current.forEach((t) => window.clearTimeout(t));
  }, [spec, disabled]);

  if (!spec) return null;
  if (disabled && !result) return <div className="panel p-6 text-center font-display text-xl">¡Listo! Tu reacción quedó registrada.</div>;

  if (spec.variant === 'oddone' && spec.grid) {
    return (
      <div className="flex flex-col items-center gap-3">
        {result ? (
          <div className="panel p-5 text-center font-display text-2xl">{result}</div>
        ) : (
          <div className="grid w-full gap-1" style={{ gridTemplateColumns: `repeat(${spec.grid.cols}, minmax(0,1fr))` }}>
            {spec.grid.icons.map((ic, i) => (
              <button
                key={i}
                className="aspect-square rounded-lg bg-black/30 text-3xl active:scale-90"
                onClick={() => {
                  const ms = Math.round(performance.now() - shownAt.current);
                  finish({ cell: i, ms }, `Tocaste en ${(ms / 1000).toFixed(2)} s`);
                }}
              >
                {ic}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  const tap = () => {
    if (state === 'done') return;
    if (state === 'golden') {
      const ms = Math.round(performance.now() - shownAt.current);
      finish({ ms, false_start: false }, `¡${ms} ms!`);
    } else {
      finish({ ms: 0, false_start: true }, '¡Muy pronto! Salida en falso.');
    }
  };
  return (
    <button
      onPointerDown={tap}
      className="flex h-[52vh] w-full select-none flex-col items-center justify-center gap-4 rounded-3xl border-4 border-black/40"
      style={{ background: state === 'golden' ? '#f5b82e' : state === 'distractor' ? '#3f1d0b' : '#1d0f33', touchAction: 'manipulation' }}
    >
      {state === 'wait' && <div className="font-display text-2xl text-cream/70">Espera el buñuelo dorado…</div>}
      {(state === 'distractor' || state === 'golden') && <ReflexIcon kind={icon} size={190} />}
      {state === 'done' && <div className="font-display text-3xl">{result}</div>}
    </button>
  );
}

function ChallengePlayer({ ctx, q }: { ctx: Ctx; q: GameQuestionRow }) {
  const [secret, setSecret] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const isPerformer = q.media?.performer_id === ctx.me.id;
  useEffect(() => {
    if (isPerformer && q.media?.has_secret) api.challengeSecret(q.id).then(setSecret).catch(() => undefined);
  }, [isPerformer, q.id, q.media?.has_secret]);
  if (isPerformer && secret)
    return (
      <div className="flex flex-col items-center gap-3">
        <div className="font-display text-xl text-gold-2">¡Te toca! No dejes que nadie vea tu pantalla.</div>
        <button className="panel-cream w-full p-6 font-display text-3xl" onPointerDown={() => setShow(true)} onPointerUp={() => setShow(false)} onPointerLeave={() => setShow(false)}>
          {show ? secret : 'Mantén presionado para ver'}
        </button>
      </div>
    );
  return (
    <Center>
      <Bunu size={110} mood="party" />
      <div className="font-display text-xl">¡Reto presencial! Guarda el celular y mira al frente.</div>
      <div className="text-sm text-cream/70">El presentador asignará los puntos.</div>
    </Center>
  );
}

function PowerupBar({ ctx, q }: { ctx: Ctx; q: GameQuestionRow }) {
  const { room, team } = ctx;
  const [err, setErr] = useState<string | null>(null);
  const uses = room.powerupUses.filter((u) => u.team_id === team?.id && u.game_question_id === q.id).map((u) => u.powerup_id);
  const left = (id: string) => room.powerups.find((p) => p.team_id === team?.id && p.powerup_id === id)?.uses_left ?? 0;
  const usable = (id: PowerupId) => !(id === 'mitad' && (q.kind !== 'mcq' || q.options.length < 3));
  return (
    <div className="flex flex-col gap-1">
      <div className="grid grid-cols-3 gap-2">
        {POWERUPS.filter((p) => usable(p.id)).map((p) => {
          const active = uses.includes(p.id);
          return (
            <button
              key={p.id}
              disabled={active || left(p.id) <= 0}
              onClick={async () => {
                setErr(null);
                try {
                  await api.usePowerup(q.id, p.id);
                  vibrate([20, 30, 20]);
                  room.reload(['powerupUses', 'powerups']);
                } catch (e) {
                  setErr(friendly(e));
                }
              }}
              className={`rounded-xl border-2 p-2 text-center text-xs font-bold ${active ? 'border-gold bg-gold/30' : 'border-white/20 bg-black/30'} disabled:opacity-50`}
              title={p.description}
            >
              <div className="font-display text-sm">{p.title}</div>
              <div className="text-cream/60">{active ? 'Activo' : `×${left(p.id)}`}</div>
            </button>
          );
        })}
      </div>
      {err && <div className="text-xs text-red-200">{err}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Resultados, apuestas y final
// ---------------------------------------------------------------------------
function RevealPlayer({ ctx, q }: { ctx: Ctx; q: GameQuestionRow }) {
  const res = q.reveal?.results?.find((r) => r.team_id === ctx.team?.id);
  useEffect(() => {
    if (res?.correct) vibrate([30, 40, 80]);
  }, [res?.correct]);
  // Si los resultados tardan (evento perdido), se piden de nuevo.
  const reload = ctx.room.reload;
  useEffect(() => {
    if (q.reveal || q.kind === 'challenge') return;
    const t = window.setTimeout(() => reload(['questions', 'teams']), 1500);
    return () => window.clearTimeout(t);
  }, [q.reveal, q.kind, reload]);
  const correctLabels =
    q.kind === 'mcq' ? q.options.filter((o) => q.reveal?.correct?.includes(o.id)).map((o) => o.label) : q.kind === 'majority' ? q.options.filter((o) => q.reveal?.majority?.includes(o.id)).map((o) => o.label) : q.kind === 'text' ? [(q.reveal?.accepted ?? [])[0]] : q.kind === 'number' ? [`${Number(q.reveal?.value).toLocaleString('es-CO')} ${q.reveal?.unit ?? ''}`] : [];
  // La fase de revelar puede llegar un instante antes que los resultados: no decir "Sin respuesta" antes de tiempo.
  if (q.kind !== 'challenge' && !q.reveal)
    return (
      <Center>
        <motion.div animate={{ rotate: [0, -8, 8, 0] }} transition={{ repeat: Infinity, duration: 0.9 }}>
          <Bunu size={110} />
        </motion.div>
        <div className="font-display text-2xl">Revisando…</div>
      </Center>
    );
  return (
    <Center>
      {q.kind === 'challenge' ? (
        <>
          <Bunu size={110} mood="party" />
          <div className="font-display text-2xl">¡Bien jugado!</div>
        </>
      ) : res?.correct ? (
        <>
          <motion.div initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}>
            <Bunu size={130} mood="party" />
          </motion.div>
          <div className="title-stroke text-4xl text-emerald-300">¡Correcto!</div>
        </>
      ) : res?.answered ? (
        <>
          <Bunu size={120} mood="sad" />
          <div className="title-stroke text-4xl">{q.kind === 'number' ? 'No fue el más cercano' : 'Casi…'}</div>
        </>
      ) : (
        <>
          <Bunu size={110} mood="shock" />
          <div className="title-stroke text-3xl">Sin respuesta</div>
        </>
      )}
      {res && res.points !== 0 && (
        <div className={`font-display text-4xl ${res.points > 0 ? 'text-gold-2' : 'text-red-300'}`}>
          {res.points > 0 ? '+' : ''}
          {res.points.toLocaleString('es-CO')}
        </div>
      )}
      {correctLabels.length > 0 && correctLabels[0] && (
        <div className="rounded-xl bg-black/30 px-4 py-2">
          Respuesta: <b className="text-gold-2">{correctLabels.join(' / ')}</b>
        </div>
      )}
      {q.reveal?.explanation && <div className="max-w-sm text-sm text-cream/75">{q.reveal.explanation}</div>}
    </Center>
  );
}

function StandingPlayer({ ctx }: { ctx: Ctx }) {
  const ranked = useMemo(() => rankTeams(ctx.room.teams), [ctx.room.teams]);
  const mine = ranked.find((t) => t.id === ctx.team?.id);
  const ahead = mine && mine.rank > 1 ? ranked.find((t) => t.rank === mine.rank - 1) : null;
  return (
    <Center>
      <div className="font-display text-cream/70">Tu posición</div>
      <div className="title-stroke text-8xl">{mine?.rank ?? '–'}°</div>
      <div className="text-cream/80">de {ranked.length}</div>
      {ahead && mine && (
        <div className="rounded-xl bg-black/30 px-4 py-2 text-sm">
          A <b className="text-gold-2">{(ahead.score - mine.score).toLocaleString('es-CO')}</b> puntos de {ahead.name}
        </div>
      )}
      {mine?.rank === 1 && <div className="text-gold-2">¡Van de primeros! Que no se les queme el buñuelo.</div>}
    </Center>
  );
}

function BetScreen({ ctx }: { ctx: Ctx }) {
  const { team, isCaptain, room } = ctx;
  const max = maxBet(team?.score ?? 0);
  const myBet = room.bets.find((b) => b.team_id === team?.id);
  const [amount, setAmount] = useState(Math.round(max / 2 / 50) * 50);
  const [err, setErr] = useState<string | null>(null);
  if (!team) return null;
  if (!isCaptain)
    return (
      <Center>
        <Lock size={60} className="text-gold-2" />
        <div className="font-display text-xl">{team.bet_locked ? 'Tu capitán ya apostó.' : 'Tu capitán está decidiendo la apuesta.'}</div>
        {myBet && <div className="text-cream/80">Apuesta: {myBet.amount.toLocaleString('es-CO')}</div>}
      </Center>
    );
  return (
    <div className="flex flex-1 flex-col justify-center gap-4">
      <div className="title-stroke text-center text-3xl">Apuesta final</div>
      <div className="text-center text-sm text-cream/80">Hasta la mitad de tus puntos ({max.toLocaleString('es-CO')}). Nadie más la verá hasta el final.</div>
      <div className="panel-cream p-4 text-center font-display text-5xl">{amount.toLocaleString('es-CO')}</div>
      <input type="range" min={0} max={max} step={Math.max(1, Math.round(max / 40))} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="w-full accent-amber-400" />
      <div className="grid grid-cols-4 gap-2">
        {[0, 0.25, 0.5, 1].map((f) => (
          <button key={f} className="btn-game btn-ghost btn-sm" onClick={() => setAmount(Math.floor(max * f))}>
            {f === 0 ? 'Nada' : f === 1 ? 'Todo' : `${f * 100}%`}
          </button>
        ))}
      </div>
      <button
        className="btn-game btn-green text-xl"
        onClick={async () => {
          setErr(null);
          try {
            await api.bet(ctx.roomId, amount);
            vibrate(50);
            room.reload(['bets']);
          } catch (e) {
            setErr(friendly(e));
          }
        }}
      >
        <Lock /> {myBet ? 'Cambiar apuesta' : 'Confirmar apuesta'}
      </button>
      {myBet && <div className="text-center text-emerald-200">Apuesta confirmada: {myBet.amount.toLocaleString('es-CO')}</div>}
      {err && <div className="rounded-lg bg-red-500/20 p-2 text-sm text-red-200">{err}</div>}
    </div>
  );
}

function GameOverPlayer({ ctx }: { ctx: Ctx }) {
  const ranked = rankTeams(ctx.room.teams);
  const mine = ranked.find((t) => t.id === ctx.team?.id);
  const awards = ctx.room.achievements.filter((a) => a.team_id === ctx.team?.id);
  return (
    <Center>
      <Bunu size={130} mood={mine?.rank === 1 ? 'party' : 'happy'} />
      <div className="title-stroke text-4xl">{mine?.rank === 1 ? '¡Ganaron el Buñuelo Dorado!' : `Quedaron de ${mine?.rank ?? '–'}°`}</div>
      <div className="font-display text-3xl text-gold-2">{mine?.score.toLocaleString('es-CO')} puntos</div>
      {awards.map((a) => (
        <div key={a.id} className="panel w-full p-3">
          <div className="font-display text-xl text-gold-2">{a.title}</div>
          <div className="text-sm text-cream/80">{a.description}</div>
        </div>
      ))}
      <div className="text-sm text-cream/60">¿Revancha? Pídele al presentador otra partida.</div>
    </Center>
  );
}
