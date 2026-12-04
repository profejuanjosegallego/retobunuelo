// Modo práctica: un jugador, sin conexión, con un banco separado (nunca usado en partidas reales).
import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, RotateCcw, X } from 'lucide-react';
import { practiceBank } from '../content/bankSource';
import { bankToCustom, reflexPoints, speedBonus } from '../game/scoring';
import { generate, reflexTimeline, SEQ_COLORS } from '../game/generators';
import type { CustomQuestion } from '../game/types';
import { music } from '../audio/MusicEngine';
import { Backdrop } from '../ui/Backdrop';
import { Bunu } from '../ui/brand';
import { MuteToggle, TimerRing, fireConfetti } from '../ui/widgets';
import { MemoryBoard, OptionMarker, OPTION_STYLE, ReflexIcon, SequencePlayer, CATEGORY_LABEL } from '../views/shared';
import { shuffle } from '../lib/rng';

const TOTAL = 10;

export default function Practice() {
  const [queue, setQueue] = useState<CustomQuestion[] | null>(null);
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [started, setStarted] = useState(false);

  const build = useCallback(async () => {
    const bank = await practiceBank();
    const picks = shuffle(Math.random, bank).slice(0, 6).map((b) => bankToCustom(b));
    const seed = () => Math.floor(Math.random() * 2 ** 31);
    const games = [generate('memory', seed(), 'media'), generate('sequence', seed(), 'facil'), generate('oddone', seed(), 'media'), generate('reflex', seed(), 'media')];
    const mixed = shuffle(Math.random, [...picks, ...games]).slice(0, TOTAL);
    setQueue(mixed.map((q) => ({ ...q, media: { ...(q.media ?? {}), ...(q.tv_media ?? {}) } })));
    setI(0);
    setScore(0);
    setCorrect(0);
  }, []);
  useEffect(() => {
    build();
  }, [build]);

  const start = async () => {
    await music.unlock();
    music.play('arcade', 1);
    setStarted(true);
  };

  const done = queue && i >= queue.length;
  useEffect(() => {
    if (done) {
      music.play('victoria', 2);
      fireConfetti('gold');
    }
  }, [done]);

  return (
    <div className="relative min-h-full">
      <div className="fixed inset-0">
        <Backdrop theme={done ? 'victory' : 'gamer'} />
      </div>
      <div className="relative z-10 mx-auto flex min-h-full max-w-xl flex-col gap-4 px-4 py-4">
        <div className="flex items-center gap-2">
          <Link to="/" className="btn-game btn-ghost btn-sm">
            <ArrowLeft size={16} />
          </Link>
          <div className="title-stroke flex-1 text-2xl">Práctica</div>
          <span className="chip font-display !text-lg text-gold-2">{score.toLocaleString('es-CO')}</span>
          <MuteToggle />
        </div>
        {!started ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <Bunu size={150} mood="cool" />
            <p className="text-cream/80">Diez retos rápidos para calentar: trivia, memoria, secuencias y reflejos. Nada de esto cuenta para la partida real.</p>
            <button className="btn-game text-xl" onClick={start} disabled={!queue}>
              ¡Vamos!
            </button>
          </div>
        ) : done ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <Bunu size={150} mood="party" />
            <div className="title-stroke text-4xl">¡{score.toLocaleString('es-CO')} puntos!</div>
            <div className="text-cream/80">
              {correct} de {queue!.length} retos superados
            </div>
            <button
              className="btn-game"
              onClick={() => {
                build();
                music.play('arcade', 1);
              }}
            >
              <RotateCcw /> Otra vez
            </button>
          </div>
        ) : queue ? (
          <AnimatePresence mode="wait">
            <motion.div key={i} initial={{ x: 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -60, opacity: 0 }}>
              <PracticeQuestion
                q={queue[i]}
                n={i + 1}
                onDone={(pts) => {
                  setScore((s) => s + pts);
                  if (pts > 0) setCorrect((c) => c + 1);
                  setI((x) => x + 1);
                }}
              />
            </motion.div>
          </AnimatePresence>
        ) : null}
      </div>
    </div>
  );
}

function PracticeQuestion({ q, n, onDone }: { q: CustomQuestion; n: number; onDone: (pts: number) => void }) {
  const media = q.media ?? {};
  const memo = Number(media.memorize_s ?? 0);
  const [stage, setStage] = useState<'memo' | 'answer' | 'result'>(memo && media.game !== 'ear' ? 'memo' : 'answer');
  const [left, setLeft] = useState(memo * 1000);
  const [ms, setMs] = useState((q.time_limit_s ?? 20) * 1000);
  const [result, setResult] = useState<{ ok: boolean; pts: number; text: string } | null>(null);
  const t0 = useRef(performance.now());
  const [seq, setSeq] = useState<number[]>([]);

  useEffect(() => {
    if (stage !== 'memo') return;
    const end = performance.now() + memo * 1000;
    const id = window.setInterval(() => {
      const l = end - performance.now();
      setLeft(l);
      if (l <= 0) {
        setStage('answer');
        t0.current = performance.now();
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [stage, memo]);

  useEffect(() => {
    if (stage !== 'answer') return;
    if (media.ear) music.playEar(media.ear as any);
    t0.current = performance.now();
    const limit = (q.time_limit_s ?? 20) * 1000;
    const id = window.setInterval(() => {
      const l = limit - (performance.now() - t0.current);
      setMs(Math.max(0, l));
      if (l <= 0) finish(false, 0, '¡Se acabó el tiempo!');
    }, 100);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  const finish = (ok: boolean, pts: number, text: string) => {
    if (result) return;
    setResult({ ok, pts, text });
    setStage('result');
    music.sfx(ok ? 'correct' : 'wrong');
  };
  const answerMcq = (id: string) => {
    const ok = q.key.correct?.includes(id) ?? false;
    const pts = ok ? 1000 + speedBonus(performance.now() - t0.current, q.time_limit_s ?? 20) : 0;
    const label = q.options?.find((o) => q.key.correct?.includes(o.id))?.label;
    finish(ok, pts, ok ? '¡Correcto!' : `Era: ${label}`);
  };

  return (
    <div className="panel flex flex-col gap-3 p-4">
      <div className="flex items-center gap-2">
        <span className="chip">
          {n}/{TOTAL}
        </span>
        <span className="chip">{CATEGORY_LABEL[q.category] ?? q.category}</span>
        {stage === 'answer' && q.kind !== 'reflex' && (
          <div className="ml-auto">
            <TimerRing ms={ms} total={q.time_limit_s ?? 20} size={56} />
          </div>
        )}
      </div>
      {media.emoji && <div className="text-5xl">{String(media.emoji)}</div>}
      <div className="font-display text-xl leading-snug">{stage === 'memo' ? (media.game === 'sequence' ? 'Mira la secuencia…' : '¡Memoriza!') : q.prompt}</div>
      {stage === 'memo' && media.memory && (
        <div className="flex justify-center">
          <MemoryBoard scene={media.memory} cell={media.memory.cols >= 4 ? 56 : 72} />
        </div>
      )}
      {stage === 'memo' && media.sequence && <SequencePlayer colors={media.sequence.colors} stepMs={media.sequence.stepMs} size={90} playKey={q.prompt + n} />}
      {stage === 'memo' && <div className="text-center text-sm text-cream/70">{Math.ceil(left / 1000)} s</div>}
      {stage === 'answer' && media.memoryAfter && (
        <div className="flex justify-center">
          <MemoryBoard scene={media.memoryAfter} cell={media.memoryAfter.cols >= 4 ? 56 : 72} />
        </div>
      )}
      {stage === 'answer' && (q.kind === 'mcq' || q.kind === 'mutual') && (
        <div className="grid gap-2">
          {(q.options ?? []).map((o, i) => (
            <button
              key={o.id}
              onClick={() => answerMcq(o.id)}
              className="flex items-center gap-3 rounded-2xl border-4 border-black/40 px-3 py-2 text-left active:scale-[0.98]"
              style={{ background: `linear-gradient(180deg, ${OPTION_STYLE[i].color}, ${OPTION_STYLE[i].dark})` }}
            >
              <OptionMarker index={i} size={36} />
              <span className="font-display text-lg text-white drop-shadow">{o.label}</span>
            </button>
          ))}
        </div>
      )}
      {stage === 'answer' && q.kind === 'sequence' && (
        <div className="flex flex-col gap-2">
          <div className="flex justify-center gap-1">
            {Array.from({ length: q.key.seq?.length ?? 4 }).map((_, k) => (
              <span key={k} className="h-7 w-7 rounded border-2 border-white/30" style={{ background: seq[k] != null ? SEQ_COLORS[seq[k]].hex : 'transparent' }} />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {SEQ_COLORS.map((c, k) => (
              <button
                key={c.name}
                className="h-20 rounded-2xl border-4 border-black/40"
                style={{ background: c.hex }}
                onClick={() => {
                  music.seqTone(k);
                  const next = [...seq, k];
                  setSeq(next);
                  if (next.length === q.key.seq!.length) {
                    const ok = next.every((x, j) => x === q.key.seq![j]);
                    finish(ok, ok ? 1000 + speedBonus(performance.now() - t0.current, q.time_limit_s ?? 20) : 0, ok ? '¡Memoria de elefante!' : 'Uy, se te cruzó un color.');
                  }
                }}
              />
            ))}
          </div>
        </div>
      )}
      {stage === 'answer' && q.kind === 'reflex' && <PracticeReflex q={q} onDone={(pts, text) => finish(pts > 0, pts, text)} />}
      {stage === 'result' && result && (
        <motion.div initial={{ scale: 0.8 }} animate={{ scale: 1 }} className="flex flex-col items-center gap-2 text-center">
          {result.ok ? <Check size={48} className="text-emerald-300" /> : <X size={48} className="text-red-300" />}
          <div className="font-display text-2xl">{result.text}</div>
          {result.pts > 0 && <div className="font-display text-xl text-gold-2">+{result.pts}</div>}
          {q.key.explanation && <div className="text-sm text-cream/75">{q.key.explanation}</div>}
          <button className="btn-game mt-2" onClick={() => onDone(result.pts)}>
            Siguiente
          </button>
        </motion.div>
      )}
    </div>
  );
}

function PracticeReflex({ q, onDone }: { q: CustomQuestion; onDone: (pts: number, text: string) => void }) {
  const spec = q.media!.reflex!;
  const [state, setState] = useState<'wait' | 'distractor' | 'golden'>('wait');
  const [icon, setIcon] = useState('');
  const shown = useRef(0);
  const fin = useRef(false);
  const end = (pts: number, text: string) => {
    if (fin.current) return;
    fin.current = true;
    onDone(pts, text);
  };
  useEffect(() => {
    if (spec.variant === 'oddone') {
      shown.current = performance.now();
      return;
    }
    const timers: number[] = [];
    reflexTimeline(spec.seed, spec.distractors ?? 1).forEach((ev) =>
      timers.push(
        window.setTimeout(() => {
          setIcon(ev.icon);
          if (ev.type === 'golden') {
            shown.current = performance.now();
            setState('golden');
            music.sfx('golden');
          } else {
            setState('distractor');
            timers.push(window.setTimeout(() => setState('wait'), 700));
          }
        }, ev.at),
      ),
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [spec]);
  if (spec.variant === 'oddone' && spec.grid)
    return (
      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${spec.grid.cols}, minmax(0,1fr))` }}>
        {spec.grid.icons.map((ic, k) => (
          <button
            key={k}
            className="aspect-square rounded-lg bg-black/30 text-3xl"
            onClick={() => {
              const ms = Math.round(performance.now() - shown.current);
              const ok = k === q.key.cell;
              const pts = reflexPoints(Math.min(ms, 3000) / 3, false, ok);
              end(pts, ok ? `¡Lo encontraste en ${(ms / 1000).toFixed(2)} s!` : 'Ese no era…');
            }}
          >
            {ic}
          </button>
        ))}
      </div>
    );
  return (
    <button
      onPointerDown={() => {
        if (state === 'golden') {
          const ms = Math.round(performance.now() - shown.current);
          end(reflexPoints(ms), `${ms} ms`);
        } else end(0, '¡Salida en falso!');
      }}
      className="flex h-72 w-full items-center justify-center rounded-3xl border-4 border-black/40"
      style={{ background: state === 'golden' ? '#f5b82e' : state === 'distractor' ? '#3f1d0b' : '#1d0f33' }}
    >
      {state === 'wait' ? <span className="font-display text-xl text-cream/70">Espera el buñuelo dorado…</span> : <ReflexIcon kind={icon} size={150} />}
    </button>
  );
}
