// Acceso del presentador: inicio de sesión, partidas recientes (recuperación) y asistente de nueva partida.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, LogOut, PlayCircle, Plus, RotateCcw } from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { onlineConfigured, supabase } from '../lib/supabase';
import { api, friendly } from '../online/api';
import { Bunu } from '../ui/brand';
import { Backdrop } from '../ui/Backdrop';
import { MODES, PRESETS, PRESET_BY_KEY, ROUNDS, MODE_BY_KEY } from '../game/rounds';
import type { Difficulty, ParticipationMode, PresetKey, RoomRow } from '../game/types';
import { DEFAULT_MIX, DIFFS } from '../game/selector';
import { DIFF_LABEL } from '../ui/widgets';
import { OfflineNotice } from './Play';
import { Loading } from '../App';

export default function Host() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    if (!onlineConfigured) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  if (!onlineConfigured) return <OfflineNotice />;
  if (session === undefined) return <Loading />;
  const isAnon = !session || (session.user as any).is_anonymous;
  return (
    <div className="relative min-h-full">
      <div className="fixed inset-0">
        <Backdrop theme="lobby" />
      </div>
      <div className="relative z-10 mx-auto max-w-5xl px-4 py-6">{isAnon ? <Login /> : <Dashboard session={session!} />}</div>
    </div>
  );
}

function Login() {
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    setMsg(null);
    try {
      // Si había una sesión anónima de jugador en este navegador, se cierra primero.
      await supabase.auth.signOut();
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email, password: pass });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password: pass, options: { emailRedirectTo: `${location.origin}${import.meta.env.BASE_URL}host` } });
        if (error) throw error;
        if (!data.session) setMsg('Te enviamos un correo para confirmar la cuenta. Luego inicia sesión.');
      }
    } catch (e: any) {
      setMsg(/Invalid login/i.test(e?.message) ? 'Correo o contraseña incorrectos.' : friendly(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-5 pt-8">
      <Link to="/" className="self-start text-sm text-cream/70">
        <ArrowLeft className="inline" size={16} /> Inicio
      </Link>
      <Bunu size={130} mood="cool" />
      <h1 className="title-stroke text-4xl">Presentador</h1>
      <div className="panel flex w-full flex-col gap-3 p-5">
        <input className="input-game" type="email" placeholder="correo@ejemplo.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        <input
          className="input-game"
          type="password"
          placeholder="Contraseña (mín. 6)"
          value={pass}
          onChange={(e) => setPass(e.target.value)}
          autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
          onKeyDown={(e) => e.key === 'Enter' && go()}
        />
        {msg && <div className="rounded-lg bg-black/30 p-2 text-sm">{msg}</div>}
        <button className="btn-game" onClick={go} disabled={busy || !email || pass.length < 6}>
          {mode === 'in' ? 'Entrar' : 'Crear cuenta de presentador'}
        </button>
        <button className="text-sm text-cream/70 underline" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
          {mode === 'in' ? '¿Primera vez? Crear cuenta' : 'Ya tengo cuenta'}
        </button>
      </div>
      <p className="text-center text-xs text-cream/50">Solo el presentador usa correo. Los jugadores entran con un apodo.</p>
    </div>
  );
}

function Dashboard({ session }: { session: Session }) {
  const [params] = useSearchParams();
  const [rooms, setRooms] = useState<RoomRow[] | null>(null);
  const [creating, setCreating] = useState(params.get('new') === '1');
  const nav = useNavigate();
  useEffect(() => {
    supabase
      .from('game_rooms')
      .select('*')
      .eq('host_id', session.user.id)
      .order('created_at', { ascending: false })
      .limit(20)
      .then(({ data }) => setRooms((data as RoomRow[]) ?? []));
  }, [session.user.id]);

  if (creating) return <Wizard onCancel={() => setCreating(false)} onCreated={(id) => nav(`/host/${id}`)} />;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <Link to="/" className="btn-game btn-ghost btn-sm">
          <ArrowLeft size={16} />
        </Link>
        <h1 className="title-stroke flex-1 text-3xl">Panel del presentador</h1>
        <span className="hidden text-sm text-cream/60 sm:block">{session.user.email}</span>
        <button className="btn-game btn-ghost btn-sm" onClick={() => supabase.auth.signOut()} aria-label="Cerrar sesión">
          <LogOut size={16} />
        </button>
      </div>
      <button className="btn-game self-start text-xl" onClick={() => setCreating(true)}>
        <Plus /> Nueva partida
      </button>
      <div className="panel p-4">
        <div className="mb-3 font-display text-xl text-gold-2">Partidas recientes</div>
        {!rooms ? (
          <div>Cargando…</div>
        ) : rooms.length === 0 ? (
          <div className="text-cream/70">Aún no has creado partidas.</div>
        ) : (
          <div className="flex flex-col gap-2">
            {rooms.map((r) => (
              <button key={r.id} onClick={() => nav(`/host/${r.id}`)} className="flex items-center gap-3 rounded-xl bg-black/30 p-3 text-left hover:bg-black/40">
                <span className="font-display text-2xl tracking-widest text-gold-2">{r.code}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">{r.title}</div>
                  <div className="text-xs text-cream/60">
                    {MODE_BY_KEY[r.participation_mode]?.title} · {PRESET_BY_KEY[r.preset]?.title} · {new Date(r.created_at).toLocaleString('es-CO')}
                  </div>
                </div>
                <span className={`chip ${r.status === 'finished' ? '' : 'text-emerald-300'}`}>{r.status === 'finished' ? 'Terminada' : r.phase}</span>
                {r.status === 'finished' ? <RotateCcw size={18} /> : <PlayCircle size={18} />}
              </button>
            ))}
          </div>
        )}
        <p className="mt-3 text-xs text-cream/50">Si se cayó el internet o se cerró el navegador, entra a la partida y todo sigue donde quedó.</p>
      </div>
    </div>
  );
}

function Wizard({ onCancel, onCreated }: { onCancel: () => void; onCreated: (id: string) => void }) {
  const [title, setTitle] = useState('La Batalla del Buñuelo 2026');
  const [mode, setMode] = useState<ParticipationMode>('amigos');
  const [preset, setPreset] = useState<PresetKey>('parranda');
  const [rounds, setRounds] = useState<string[]>(PRESET_BY_KEY.parranda.rounds);
  const [qpr, setQpr] = useState(PRESET_BY_KEY.parranda.questionsPerRound);
  const [speed, setSpeed] = useState(true);
  const [time, setTime] = useState(25);
  const [events, setEvents] = useState(true);
  const [teamMax, setTeamMax] = useState(4);
  const [mix, setMix] = useState<Record<Difficulty, number>>(DEFAULT_MIX);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const choosePreset = (p: PresetKey) => {
    setPreset(p);
    setRounds(PRESET_BY_KEY[p].rounds);
    setQpr(PRESET_BY_KEY[p].questionsPerRound);
  };
  const toggleRound = (k: string) => {
    setPreset('personalizado');
    setRounds((r) => (r.includes(k) ? r.filter((x) => x !== k) : ROUNDS.map((x) => x.key).filter((x) => r.includes(x) || x === k)));
  };
  const create = async () => {
    setBusy(true);
    setErr(null);
    try {
      const counts = { ...(PRESET_BY_KEY[preset].roundCounts ?? { final: 1 }) };
      // En "Madres e hijas" siempre se juega "¿Qué tanto nos conocemos?" (antes de la final).
      let finalRounds = rounds;
      if (mode === 'madres_hijas' && !rounds.includes('conocemos')) {
        const i = rounds.indexOf('final');
        finalRounds = i >= 0 ? [...rounds.slice(0, i), 'conocemos', ...rounds.slice(i)] : [...rounds, 'conocemos'];
      }
      const res = await api.createRoom({
        title,
        mode,
        preset,
        rounds: finalRounds,
        settings: {
          speed_bonus: speed,
          default_time_s: time,
          random_events: events,
          team_max: MODE_BY_KEY[mode].teamMax === 2 ? 2 : teamMax,
          players_create_teams: MODE_BY_KEY[mode].playersCreateTeams,
          questions_per_round: qpr,
          difficulty_mix: mix,
          round_counts: counts,
        },
      });
      onCreated(res.room_id);
    } catch (e) {
      setErr(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  const minutes = PRESET_BY_KEY[preset].minutes;

  return (
    <div className="flex flex-col gap-4 pb-10">
      <div className="flex items-center gap-3">
        <button className="btn-game btn-ghost btn-sm" onClick={onCancel}>
          <ArrowLeft size={16} />
        </button>
        <h1 className="title-stroke text-3xl">Nueva partida</h1>
      </div>
      <div className="panel flex flex-col gap-3 p-4">
        <label className="font-display text-gold-2">Nombre de la partida</label>
        <input className="input-game" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="panel p-4">
        <div className="mb-2 font-display text-gold-2">¿Cómo se juega?</div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {MODES.map((m) => (
            <button key={m.key} onClick={() => setMode(m.key)} className={`rounded-xl border-2 p-3 text-left ${mode === m.key ? 'border-gold bg-gold/20' : 'border-white/10 bg-black/25'}`}>
              <div className="font-display text-lg">{m.title}</div>
              <div className="text-xs text-cream/70">{m.description}</div>
            </button>
          ))}
        </div>
        {['amigos', 'aleatorio', 'multigeneracional', 'personalizado'].includes(mode) && (
          <div className="mt-3 flex items-center gap-3">
            <span className="text-sm">Integrantes máximos por equipo:</span>
            {[1, 2, 3, 4].map((n) => (
              <button key={n} className={`btn-game btn-sm ${teamMax === n ? '' : 'btn-ghost'}`} onClick={() => setTeamMax(n)}>
                {n}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="panel p-4">
        <div className="mb-2 font-display text-gold-2">Duración</div>
        <div className="grid gap-2 sm:grid-cols-3">
          {PRESETS.map((p) => (
            <button key={p.key} onClick={() => choosePreset(p.key)} className={`rounded-xl border-2 p-3 text-left ${preset === p.key ? 'border-gold bg-gold/20' : 'border-white/10 bg-black/25'}`}>
              <div className="font-display text-lg">
                {p.title} {p.minutes ? <span className="text-sm text-cream/60">· {p.minutes} min</span> : null}
              </div>
              <div className="text-xs text-cream/70">{p.description}</div>
            </button>
          ))}
        </div>
      </div>
      <div className="panel p-4">
        <div className="mb-2 flex items-center justify-between">
          <div className="font-display text-gold-2">Rondas ({rounds.length})</div>
          <div className="text-xs text-cream/60">{minutes ? `≈ ${minutes} minutos` : 'Tú decides cuándo termina'}</div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {ROUNDS.map((r) => (
            <label key={r.key} className={`flex cursor-pointer items-start gap-2 rounded-xl border-2 p-2 ${rounds.includes(r.key) ? 'border-white/40 bg-white/10' : 'border-white/5 bg-black/20 opacity-70'}`}>
              <input type="checkbox" checked={rounds.includes(r.key)} onChange={() => toggleRound(r.key)} className="mt-1 accent-amber-400" />
              <div>
                <div className="font-display" style={{ color: r.accent }}>
                  {r.number}. {r.title}
                </div>
                <div className="text-xs text-cream/70">{r.tagline}</div>
                {r.needsPhones && <div className="text-[10px] text-cream/50">Requiere celulares</div>}
              </div>
            </label>
          ))}
        </div>
      </div>
      <div className="panel grid gap-4 p-4 sm:grid-cols-2">
        <div>
          <div className="mb-1 font-display text-gold-2">Preguntas por ronda</div>
          <input type="range" min={1} max={12} value={Math.min(qpr, 12)} onChange={(e) => setQpr(Number(e.target.value))} className="w-full accent-amber-400" />
          <div className="text-sm">{qpr >= 50 ? 'Sin límite' : qpr}</div>
        </div>
        <div>
          <div className="mb-1 font-display text-gold-2">Tiempo por defecto</div>
          <input type="range" min={10} max={60} step={5} value={time} onChange={(e) => setTime(Number(e.target.value))} className="w-full accent-amber-400" />
          <div className="text-sm">{time} s</div>
        </div>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={speed} onChange={(e) => setSpeed(e.target.checked)} className="accent-amber-400" />
          <span>
            Bonificación por velocidad (hasta +500). <span className="text-cream/60">Apágala para premiar el razonamiento.</span>
          </span>
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={events} onChange={(e) => setEvents(e.target.checked)} className="accent-amber-400" />
          <span>Sugerir eventos sorpresa al azar</span>
        </label>
        <div className="sm:col-span-2">
          <div className="mb-1 font-display text-gold-2">Mezcla de dificultad (%)</div>
          <div className="grid grid-cols-4 gap-2">
            {DIFFS.map((d) => (
              <label key={d} className="text-sm">
                {DIFF_LABEL[d]}
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={mix[d]}
                  onChange={(e) => setMix({ ...mix, [d]: Math.max(0, Math.min(100, Number(e.target.value))) })}
                  className="input-game !py-1 !text-base"
                />
              </label>
            ))}
          </div>
        </div>
      </div>
      {err && <div className="rounded-lg bg-red-500/20 p-3 text-red-200">{err}</div>}
      <button className="btn-game self-end text-xl" onClick={create} disabled={busy || rounds.length === 0}>
        {busy ? 'Creando…' : 'Crear sala'}
      </button>
    </div>
  );
}
