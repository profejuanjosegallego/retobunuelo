// Panel del modo de contingencia: todo en un computador, sin Supabase ni internet.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, ChevronRight, ExternalLink, Pause, Play as PlayIcon, Plus, Shuffle, Trash2, X } from 'lucide-react';
import { useLocalGame } from '../local/localGame';
import { offlineBank } from '../content/bankSource';
import { PRESETS, PRESET_BY_KEY, ROUNDS, roundDef } from '../game/rounds';
import { EVENTS } from '../game/events';
import { pickNext, oppositeGeneration } from '../game/selector';
import { generate } from '../game/generators';
import { bankToCustom, maxBet, rankTeams } from '../game/scoring';
import type { BankQuestion, Difficulty, PresetKey } from '../game/types';
import type { GeneratorId } from '../game/rounds';
import { Avatar, AVATARS, Emblem, EMBLEMS, TEAM_COLORS } from '../ui/avatars';
import { DIFF_COLOR, DIFF_LABEL, Leaderboard, TimerRing, useCountdown } from '../ui/widgets';
import { CATEGORY_LABEL, OPTION_STYLE } from '../views/shared';
import { TRACK_INFO } from '../audio/tracks';
import { nameAllowed } from '../lib/names';
import { Bunu } from '../ui/brand';

const localNow = () => Date.now();

export default function LocalHost() {
  const g = useLocalGame();
  const [bank, setBank] = useState<BankQuestion[]>([]);
  const [source, setSource] = useState<string>('');
  useEffect(() => {
    offlineBank().then(({ bank, source }) => {
      setBank(bank);
      setSource(source);
    });
  }, []);
  return (
    <div className="min-h-full bg-night p-3 text-cream">
      <div className="mx-auto max-w-6xl">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Link to="/" className="btn-game btn-ghost btn-sm">
            <ArrowLeft size={16} />
          </Link>
          <h1 className="title-stroke flex-1 text-2xl">Modo sin internet</h1>
          <span className="chip">
            Banco: {bank.length} preguntas ({source === 'embedded' ? 'incluido en esta instalación' : source === 'cache' ? 'copia guardada en este navegador' : 'solo práctica'})
          </span>
          <button className="btn-game btn-blue btn-sm" onClick={() => window.open(`${import.meta.env.BASE_URL}local/tv`, 'bunuelo-tv', 'popup,width=1280,height=720')}>
            <ExternalLink size={16} /> Abrir pantalla TV
          </button>
          {g.room && (
            <button className="btn-game btn-red btn-sm" onClick={() => confirm('¿Borrar la partida local y empezar de cero?') && g.reset()}>
              Nueva partida
            </button>
          )}
        </div>
        {source === 'practice' && (
          <div className="mb-3 rounded-xl bg-amber-500/15 p-3 text-sm">
            Este navegador no tiene el banco completo. Antes del evento, entra una vez como presentador en línea (se guarda automáticamente) o usa la instalación local con
            el banco incluido (ver guía de contingencia).
          </div>
        )}
        {!g.room ? <Setup /> : <Control bank={bank} />}
      </div>
    </div>
  );
}

function Setup() {
  const g = useLocalGame();
  const [title, setTitle] = useState('La Batalla del Buñuelo');
  const [preset, setPreset] = useState<PresetKey>('familiar');
  const [rounds, setRounds] = useState<string[]>(PRESET_BY_KEY.familiar.rounds.filter((k) => !roundDef(k).needsPhones));
  const [qpr, setQpr] = useState(4);
  return (
    <div className="panel flex flex-col gap-4 p-4">
      <div className="flex items-center gap-3">
        <Bunu size={80} mood="cool" />
        <p className="text-sm text-cream/80">
          Para jugar sin internet desde un solo computador: registra equipos, el presentador lee y marca los aciertos, y la TV (segunda ventana) muestra todo con música.
          Las rondas que necesitan celulares se omiten.
        </p>
      </div>
      <input className="input-game" value={title} onChange={(e) => setTitle(e.target.value)} />
      <div className="grid gap-2 sm:grid-cols-3">
        {PRESETS.map((p) => (
          <button
            key={p.key}
            className={`rounded-xl border-2 p-2 text-left ${preset === p.key ? 'border-gold bg-gold/20' : 'border-white/10 bg-black/20'}`}
            onClick={() => {
              setPreset(p.key);
              setRounds(p.rounds.filter((k) => !roundDef(k).needsPhones));
              setQpr(Math.min(8, p.questionsPerRound));
            }}
          >
            <div className="font-display">{p.title}</div>
            <div className="text-xs text-cream/70">{p.description}</div>
          </button>
        ))}
      </div>
      <div className="grid gap-1 sm:grid-cols-3">
        {ROUNDS.filter((r) => !r.needsPhones).map((r) => (
          <label key={r.key} className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="accent-amber-400" checked={rounds.includes(r.key)} onChange={() => setRounds((x) => (x.includes(r.key) ? x.filter((k) => k !== r.key) : ROUNDS.map((y) => y.key).filter((k) => x.includes(k) || k === r.key)))} />
            {r.number}. {r.title}
          </label>
        ))}
      </div>
      <label className="text-sm">
        Preguntas por ronda: {qpr}
        <input type="range" min={1} max={10} value={qpr} onChange={(e) => setQpr(Number(e.target.value))} className="w-full accent-amber-400" />
      </label>
      <button className="btn-game self-end" disabled={!rounds.length} onClick={() => g.newGame({ title, preset, rounds, qpr })}>
        Crear partida local
      </button>
    </div>
  );
}

function TeamEditor() {
  const g = useLocalGame();
  const [name, setName] = useState('');
  const add = () => {
    if (name.trim().length < 2 || !nameAllowed(name)) return;
    const i = g.teams.length;
    g.addTeam({ name: name.trim(), color: TEAM_COLORS[i % TEAM_COLORS.length], avatar: AVATARS[i % AVATARS.length].id, emblem: Object.keys(EMBLEMS)[i % 16] });
    setName('');
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <input className="input-game !py-1" placeholder="Nombre del equipo" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="btn-game btn-sm" onClick={add}>
          <Plus size={16} />
        </button>
      </div>
      {g.teams.map((t) => (
        <div key={t.id} className="flex items-center gap-2 rounded-lg bg-black/25 p-1.5">
          <button title="Cambiar avatar" onClick={() => g.updateTeam(t.id, { avatar: AVATARS[(AVATARS.findIndex((a) => a.id === t.avatar) + 1) % AVATARS.length].id })}>
            <Avatar id={t.avatar} size={34} ring={t.color} />
          </button>
          <button title="Cambiar color" onClick={() => g.updateTeam(t.id, { color: TEAM_COLORS[(TEAM_COLORS.indexOf(t.color) + 1) % TEAM_COLORS.length] })}>
            <Emblem id={t.emblem} color={t.color} size={24} />
          </button>
          <span className="flex-1 truncate">{t.name}</span>
          <span className="text-gold-2">{t.score}</span>
          <button className="text-red-300" onClick={() => confirm(`¿Eliminar ${t.name}?`) && g.removeTeam(t.id)}>
            <Trash2 size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

function Control({ bank }: { bank: BankQuestion[] }) {
  const g = useLocalGame();
  const r = g.room!;
  const rounds = [...g.rounds].sort((a, b) => a.position - b.position);
  const current = g.rounds.find((x) => x.id === r.current_round_id) ?? null;
  const rd = roundDef(current?.round_key);
  const q = g.questions.find((x) => x.id === r.current_game_question_id) ?? null;
  const inRound = g.questions.filter((x) => x.round_id === current?.id && !x.special && (x.status !== 'preview' || x.id === q?.id));
  const nextRound = rounds.find((x) => x.status === 'pending');
  const used = useMemo(() => new Set(g.usedIds), [g.usedIds]);
  const [diff, setDiff] = useState<Difficulty>('media');
  const [msg, setMsg] = useState<string | null>(null);
  const ms = useCountdown(r.phase_deadline, r.paused ? r.paused_remaining_ms : null, localNow);
  const tied = rankTeams(g.teams).filter((t) => t.rank === 1);

  const presentNext = () => {
    if (!current) return;
    const lastSrc = [...inRound].reverse().find((x) => x.source_question_id)?.source_question_id;
    const lastGen = bank.find((b) => b.id === lastSrc)?.generation;
    const pick = pickNext({
      round: rd,
      indexInRound: inRound.length,
      plannedInRound: current.questions_planned,
      usedIds: used,
      bank,
      hasPhones: false,
      individual: false,
      lastGeneration: lastGen,
      forceGeneration: r.armed_events.some((e) => e.type === 'cambio') ? oppositeGeneration(lastGen) : undefined,
    });
    if (pick.type === 'none') return setMsg('No quedan preguntas para esta ronda en el banco disponible.');
    setMsg(null);
    if (pick.type === 'bank') g.present(bankToCustom(pick.question), pick.question.id, rd.key === 'final' ? 'final' : null);
    else g.present(generate(pick.generator, Math.floor(Math.random() * 2 ** 31), pick.difficulty));
  };
  const tiebreak = () => {
    const pool = bank.filter((b) => b.kind === 'number' && !used.has(b.id));
    const b = pool[Math.floor(Math.random() * pool.length)];
    if (!b) return setMsg('No hay preguntas de aproximación disponibles.');
    const cq = bankToCustom(b);
    cq.key = { ...cq.key, teams: tied.map((t) => t.id) };
    g.present(cq, b.id, 'tiebreak');
  };

  const roundDone = current ? inRound.length >= current.questions_planned : true;
  let primary: { label: string; act: () => void } | null = null;
  switch (r.phase) {
    case 'LOBBY':
    case 'TEAM_SELECTION':
      if (nextRound && g.teams.length) primary = { label: `Empezar: ${roundDef(nextRound.round_key).title}`, act: () => g.startRound(nextRound.id) };
      break;
    case 'ROUND_INTRO':
      primary = rd.key === 'final' ? { label: 'Abrir apuestas', act: () => g.setPhase('FINAL_BET') } : { label: 'Primera pregunta', act: presentNext };
      break;
    case 'QUESTION_PREVIEW':
      primary = { label: 'Abrir tiempo', act: g.open };
      break;
    case 'QUESTION_ACTIVE':
      primary = { label: 'Cerrar tiempo', act: g.close };
      break;
    case 'QUESTION_CLOSED':
      primary = { label: 'Revelar', act: g.reveal };
      break;
    case 'ANSWER_REVEAL':
      if (q?.special) primary = tied.length > 1 ? { label: 'Desempate', act: tiebreak } : { label: '¡Coronar campeones!', act: () => g.setPhase('GAME_OVER') };
      else primary = { label: 'Clasificación', act: () => g.setPhase('LEADERBOARD') };
      break;
    case 'LEADERBOARD':
    case 'SPECIAL_EVENT':
      if (rd.key === 'final') primary = { label: 'Abrir apuestas', act: () => g.setPhase('FINAL_BET') };
      else primary = roundDone ? { label: 'Cerrar ronda', act: () => g.setPhase('ROUND_COMPLETE') } : { label: 'Siguiente pregunta', act: presentNext };
      break;
    case 'ROUND_COMPLETE':
      primary = nextRound ? { label: `Siguiente: ${roundDef(nextRound.round_key).title}`, act: () => g.startRound(nextRound.id) } : { label: '¡Coronar campeones!', act: () => g.setPhase('GAME_OVER') };
      break;
    case 'FINAL_BET':
      primary = { label: 'Pregunta final', act: presentNext };
      break;
  }

  // Cierre automático al acabarse el tiempo y apertura tras memorizar.
  useEffect(() => {
    const id = window.setInterval(() => {
      const s = useLocalGame.getState();
      const room = s.room;
      if (!room || room.paused) return;
      if (room.phase === 'QUESTION_ACTIVE' && room.phase_deadline && Date.now() > new Date(room.phase_deadline).getTime() + 300) s.close();
      if (room.phase === 'QUESTION_PREVIEW' && room.phase_deadline && Date.now() > new Date(room.phase_deadline).getTime() + 300) s.open();
    }, 250);
    return () => window.clearInterval(id);
  }, []);

  const key = q ? g.keys[q.id] : null;

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex flex-col gap-3">
        <div className="panel flex flex-wrap items-center gap-2 p-3">
          <div className="font-display text-xl" style={{ color: rd.accent }}>
            {current ? `Ronda ${current.position}: ${rd.title}` : 'Registro de equipos'}
          </div>
          {current && rd.key !== 'final' && <span className="chip">{inRound.length}/{current.questions_planned}</span>}
          <span className="chip">{r.phase}</span>
          <div className="ml-auto flex gap-2">
            {r.paused ? (
              <button className="btn-game btn-sm" onClick={g.resume}>
                <PlayIcon size={14} /> Reanudar
              </button>
            ) : (
              <button className="btn-game btn-ghost btn-sm" onClick={g.pause}>
                <Pause size={14} /> Pausa
              </button>
            )}
            {r.phase !== 'GAME_OVER' && (
              <button className="btn-game btn-red btn-sm" onClick={() => confirm('¿Terminar la partida?') && g.setPhase('GAME_OVER')}>
                Terminar
              </button>
            )}
          </div>
          <div className="flex w-full flex-wrap gap-2">
            {primary && (
              <button className="btn-game text-lg" onClick={primary.act}>
                {primary.label} <ChevronRight />
              </button>
            )}
            {r.phase === 'QUESTION_PREVIEW' && (
              <button className="btn-game btn-ghost" onClick={presentNext}>
                <Shuffle size={16} /> Otra pregunta
              </button>
            )}
            {r.phase === 'ANSWER_REVEAL' && !q?.special && !roundDone && (
              <button className="btn-game btn-plum" onClick={presentNext}>
                Siguiente pregunta
              </button>
            )}
          </div>
          {msg && <div className="w-full text-sm text-amber-300">{msg}</div>}
          {(r.phase === 'LOBBY' || r.phase === 'TEAM_SELECTION') && !g.teams.length && <div className="w-full text-sm text-cream/70">Registra al menos un equipo para empezar.</div>}
        </div>

        {(r.phase === 'LOBBY' || r.phase === 'TEAM_SELECTION') && (
          <div className="panel p-3">
            <div className="mb-2 font-display text-lg text-gold-2">Equipos</div>
            <TeamEditor />
          </div>
        )}

        {q && ['QUESTION_PREVIEW', 'QUESTION_ACTIVE', 'QUESTION_CLOSED', 'ANSWER_REVEAL'].includes(r.phase) && (
          <div className="panel flex flex-col gap-3 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="chip">{CATEGORY_LABEL[q.category] ?? q.category}</span>
              <span className="chip" style={{ color: DIFF_COLOR[q.difficulty] }}>
                {DIFF_LABEL[q.difficulty]}
              </span>
              {q.special && <span className="chip text-gold-2">{q.special === 'final' ? 'FINAL' : 'DESEMPATE'}</span>}
              {r.phase === 'QUESTION_ACTIVE' && (
                <div className="ml-auto flex items-center gap-2">
                  {[-5, 10].map((s) => (
                    <button key={s} className="btn-game btn-ghost btn-sm" onClick={() => g.adjustTime(s)}>
                      {s > 0 ? '+' : ''}
                      {s}s
                    </button>
                  ))}
                  <TimerRing ms={ms} total={q.time_limit_s} size={60} paused={r.paused} />
                </div>
              )}
            </div>
            {q.media?.emoji && <div className="text-4xl">{String(q.media.emoji)}</div>}
            <div className="font-display text-2xl">{q.prompt}</div>
            {q.options.map((o, i) => (
              <div key={o.id} className={`rounded-lg border-2 px-3 py-1 ${key?.correct?.includes(o.id) ? 'border-emerald-400 bg-emerald-500/15' : 'border-white/10'} ${q.removed_options.includes(o.id) ? 'opacity-40 line-through' : ''}`}>
                <b style={{ color: OPTION_STYLE[i].color }}>{OPTION_STYLE[i].name}:</b> {o.label}
              </div>
            ))}
            {key && (
              <div className="rounded-lg bg-emerald-500/10 p-2 text-sm">
                {key.accepted && <div>Aceptadas: {key.accepted.join(' · ')}</div>}
                {key.value != null && (
                  <div>
                    Valor: {Number(key.value).toLocaleString('es-CO')} {key.unit ?? ''}
                  </div>
                )}
                {key.seq && <div>Secuencia: {key.seq.join(' → ')}</div>}
                {key.secret && <div>Palabra secreta: {key.secret}</div>}
                {key.explanation && <div className="text-cream/80">{key.explanation}</div>}
              </div>
            )}
            {q.media?.game === 'ear' && (
              <button className="btn-game btn-plum btn-sm self-start" onClick={() => g.setMusic({ cue: { id: '', action: 'replay_ear' } })}>
                Repetir audio en la TV
              </button>
            )}
            {r.phase !== 'ANSWER_REVEAL' && <Marks />}
            {q.kind === 'challenge' && (
              <div className="flex flex-col gap-1">
                {g.teams.map((t) => (
                  <div key={t.id} className="flex items-center gap-2">
                    <span className="flex-1">{t.name}</span>
                    {[300, 600, 1000].map((p) => (
                      <button key={p} className="btn-game btn-green btn-sm !py-0.5" onClick={() => g.award(t.id, p, 'reto presencial')}>
                        +{p}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {r.phase === 'FINAL_BET' && (
          <div className="panel p-3">
            <div className="mb-2 font-display text-lg text-gold-2">Apuestas (las dicen en secreto al presentador)</div>
            {g.teams.map((t) => (
              <div key={t.id} className="flex items-center gap-2 py-1">
                <span className="flex-1">
                  {t.name} <span className="text-xs text-cream/60">(máx. {maxBet(t.score)})</span>
                </span>
                <input
                  type="number"
                  min={0}
                  max={maxBet(t.score)}
                  className="input-game !w-32 !py-1"
                  value={g.bets[t.id] ?? ''}
                  onChange={(e) => g.setBet(t.id, Math.max(0, Math.min(maxBet(t.score), Number(e.target.value))))}
                />
              </div>
            ))}
          </div>
        )}

        <div className="panel p-3">
          <Leaderboard teams={g.teams} max={20} />
        </div>
      </div>

      <aside className="flex flex-col gap-3">
        <div className="panel p-3">
          <div className="mb-2 font-display text-gold-2">Minijuegos</div>
          <div className="mb-2 flex gap-1">
            {(['facil', 'media', 'dificil', 'experta'] as Difficulty[]).map((d) => (
              <button key={d} className={`btn-game btn-sm !px-2 !py-0.5 !text-xs ${diff === d ? '' : 'btn-ghost'}`} onClick={() => setDiff(d)}>
                {DIFF_LABEL[d]}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1">
            {(
              [
                ['memory', 'Memoria'],
                ['sequence', 'Secuencia'],
                ['ear', 'Oído musical'],
                ['rhythm', 'Ritmo'],
              ] as [GeneratorId, string][]
            ).map(([k, l]) => (
              <button key={k} className="btn-game btn-plum btn-sm" disabled={!current || r.phase === 'QUESTION_ACTIVE'} onClick={() => g.present(generate(k, Math.floor(Math.random() * 2 ** 31), diff))}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="panel p-3">
          <div className="mb-2 font-display text-gold-2">Equipos y puntos</div>
          {g.teams.map((t) => (
            <div key={t.id} className="flex items-center gap-1 py-0.5 text-sm">
              <span className="flex-1 truncate">{t.name}</span>
              {[-250, 250, 500, 1000].map((p) => (
                <button key={p} className={`btn-game btn-sm !px-1.5 !py-0 !text-xs ${p < 0 ? 'btn-red' : 'btn-green'}`} onClick={() => g.award(t.id, p, 'manual')}>
                  {p > 0 ? '+' : ''}
                  {p}
                </button>
              ))}
            </div>
          ))}
          {r.phase !== 'LOBBY' && (
            <details className="mt-2">
              <summary className="cursor-pointer text-sm">Editar equipos</summary>
              <TeamEditor />
            </details>
          )}
        </div>
        <div className="panel p-3">
          <div className="mb-2 font-display text-gold-2">Eventos sorpresa</div>
          <div className="grid grid-cols-2 gap-1">
            {EVENTS.map((e) => (
              <button key={e.type} className="btn-game btn-ghost btn-sm !text-xs" title={e.description} onClick={() => g.triggerEvent(e.type)}>
                {e.title}
              </button>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-cream/60">Duelo y Todos contra el líder se anuncian en pantalla; asigna sus bonos con los botones de puntos.</p>
        </div>
        <div className="panel flex flex-col gap-2 p-3 text-sm">
          <div className="font-display text-gold-2">Música (suena en la ventana TV)</div>
          <select className="rounded bg-night p-1" value={g.music.track ?? ''} onChange={(e) => g.setMusic({ track: (e.target.value || null) as any })}>
            <option value="">Automática</option>
            {Object.entries(TRACK_INFO).map(([k, v]) => (
              <option key={k} value={k}>
                {v.title}
              </option>
            ))}
          </select>
          <label>
            Volumen
            <input type="range" min={0} max={1} step={0.05} value={g.music.master_volume} onChange={(e) => g.setMusic({ master_volume: Number(e.target.value) })} className="w-full accent-amber-400" />
          </label>
          <label>
            Intensidad
            <input type="range" min={0} max={3} step={1} value={g.music.intensity} onChange={(e) => g.setMusic({ intensity: Number(e.target.value) })} className="w-full accent-amber-400" />
          </label>
          <button className={`btn-game btn-sm ${g.music.muted ? 'btn-red' : 'btn-ghost'}`} onClick={() => g.setMusic({ muted: !g.music.muted })}>
            {g.music.muted ? 'Activar sonido' : 'Silenciar'}
          </button>
        </div>
      </aside>
    </div>
  );
}

function Marks() {
  const g = useLocalGame();
  const q = g.questions.find((x) => x.id === g.room?.current_game_question_id)!;
  if (q.kind === 'challenge') return null;
  return (
    <div className="rounded-xl bg-black/25 p-2">
      <div className="mb-1 text-sm font-bold">{q.kind === 'number' ? 'Estimación de cada equipo' : '¿Quién acertó?'}</div>
      {g.teams.map((t) => {
        const m = g.marks[t.id] ?? {};
        return (
          <div key={t.id} className="flex items-center gap-2 py-1">
            <Avatar id={t.avatar} size={26} ring={t.color} />
            <span className="flex-1 truncate">{t.name}</span>
            {q.kind === 'number' ? (
              <input type="number" className="input-game !w-36 !py-1" value={m.value ?? ''} onChange={(e) => g.mark(t.id, { value: e.target.value === '' ? undefined : Number(e.target.value) })} />
            ) : (
              <>
                <button className={`btn-game btn-sm !px-2 !py-0.5 ${m.correct === true ? 'btn-green' : 'btn-ghost'}`} onClick={() => g.mark(t.id, { correct: true })}>
                  <Check size={16} />
                </button>
                <button className={`btn-game btn-sm !px-2 !py-0.5 ${m.correct === false ? 'btn-red' : 'btn-ghost'}`} onClick={() => g.mark(t.id, { correct: false })}>
                  <X size={16} />
                </button>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
