import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import QRCode from 'qrcode';
import confetti from 'canvas-confetti';
import { Volume2, VolumeX, Wifi, WifiOff, Loader2, Crown, Flame } from 'lucide-react';
import { serverNow } from '../lib/clock';
import { music } from '../audio/MusicEngine';
import { Avatar, Emblem } from './avatars';
import { rankTeams } from '../game/scoring';

/** Cuenta regresiva basada en reloj del servidor. */
export function useCountdown(deadlineIso: string | null | undefined, pausedMs?: number | null, now: () => number = serverNow) {
  const [ms, setMs] = useState<number | null>(null);
  useEffect(() => {
    if (pausedMs != null) {
      setMs(pausedMs);
      return;
    }
    if (!deadlineIso) {
      setMs(null);
      return;
    }
    const end = new Date(deadlineIso).getTime();
    let raf = 0;
    const tick = () => {
      setMs(Math.max(0, end - now()));
      raf = window.setTimeout(tick, 100) as unknown as number;
    };
    tick();
    return () => window.clearTimeout(raf);
  }, [deadlineIso, pausedMs, now]);
  return ms;
}

export function TimerRing({ ms, total, size = 140, paused = false }: { ms: number | null; total: number; size?: number; paused?: boolean }) {
  const secs = ms == null ? total : Math.ceil(ms / 1000);
  const frac = ms == null ? 1 : Math.max(0, Math.min(1, ms / (total * 1000)));
  const r = 44;
  const c = 2 * Math.PI * r;
  const urgent = ms != null && ms <= 5000;
  const color = urgent ? '#ef4444' : frac < 0.5 ? '#f5b82e' : '#22c55e';
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} className="-rotate-90">
        <circle cx="50" cy="50" r={r} fill="#1b0d2e" stroke="rgba(255,255,255,.12)" strokeWidth="10" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          style={{ transition: 'stroke-dashoffset 0.12s linear, stroke 0.3s' }}
        />
      </svg>
      <motion.div
        key={urgent ? secs : 'n'}
        initial={urgent ? { scale: 1.5 } : false}
        animate={{ scale: 1 }}
        className="absolute inset-0 flex items-center justify-center font-display"
        style={{ fontSize: size * 0.36, color: urgent ? '#fecaca' : '#fff4dc' }}
      >
        {paused ? 'II' : secs}
      </motion.div>
    </div>
  );
}

export function QR({ text, size = 220 }: { text: string; size?: number }) {
  const [src, setSrc] = useState<string>('');
  useEffect(() => {
    QRCode.toDataURL(text, { margin: 1, width: size * 2, color: { dark: '#2a1204', light: '#fff4dc' } }).then(setSrc);
  }, [text, size]);
  return src ? (
    <img src={src} width={size} height={size} alt={`Código QR para entrar: ${text}`} className="rounded-2xl border-4 border-cocoa" />
  ) : (
    <div style={{ width: size, height: size }} className="rounded-2xl bg-cream/20" />
  );
}

/** Botón obligatorio para habilitar audio (políticas de autoplay). */
export function AudioGate({ children, label = 'Activar música y sonido' }: { children?: ReactNode; label?: string }) {
  const [unlocked, setUnlocked] = useState(music.unlocked);
  useEffect(() => music.subscribe((s) => setUnlocked(s.unlocked)), []);
  if (unlocked) return <>{children}</>;
  return (
    <button className="btn-game" onClick={() => music.unlock()}>
      <Volume2 size={22} /> {label}
    </button>
  );
}

export function MuteToggle() {
  const [s, setS] = useState(music.state);
  useEffect(() => music.subscribe(setS), []);
  if (!s.unlocked)
    return (
      <button className="btn-game btn-ghost btn-sm" onClick={() => music.unlock()}>
        <Volume2 size={16} /> Audio
      </button>
    );
  return (
    <button className="btn-game btn-ghost btn-sm" onClick={() => music.setVolumes({ muted: !s.muted })} aria-label="Silenciar">
      {s.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
    </button>
  );
}

export function ConnBadge({ conn }: { conn: string }) {
  if (conn === 'live')
    return (
      <span className="chip text-emerald-300">
        <Wifi size={14} /> En vivo
      </span>
    );
  if (conn === 'connecting' || conn === 'reconnecting')
    return (
      <span className="chip text-amber-300">
        <Loader2 size={14} className="animate-spin" /> {conn === 'connecting' ? 'Conectando' : 'Reconectando'}
      </span>
    );
  return (
    <span className="chip text-red-300">
      <WifiOff size={14} /> Sin conexión
    </span>
  );
}

export function fireConfetti(kind: 'burst' | 'big' | 'gold' = 'burst') {
  const colors = ['#f5b82e', '#ffd86b', '#ef4444', '#22c55e', '#38bdf8', '#f472b6'];
  if (kind === 'big') {
    const end = Date.now() + 2600;
    const frame = () => {
      confetti({ particleCount: 7, angle: 60, spread: 70, origin: { x: 0 }, colors });
      confetti({ particleCount: 7, angle: 120, spread: 70, origin: { x: 1 }, colors });
      if (Date.now() < end) requestAnimationFrame(frame);
    };
    frame();
    return;
  }
  if (kind === 'gold') {
    confetti({ particleCount: 160, spread: 110, startVelocity: 45, origin: { y: 0.4 }, colors: ['#f5b82e', '#ffd86b', '#fff4dc', '#c97a2b'], scalar: 1.2 });
    return;
  }
  confetti({ particleCount: 90, spread: 80, origin: { y: 0.6 }, colors });
}

export interface LbTeam {
  id: string;
  name: string;
  color: string;
  avatar: string;
  emblem: string;
  score: number;
  streak: number;
  delta?: number;
  sub?: string;
}

/** Clasificación animada (las filas se reordenan con animación de layout). */
export function Leaderboard({ teams, max = 10, big = false, highlight }: { teams: LbTeam[]; max?: number; big?: boolean; highlight?: string }) {
  const ranked = useMemo(() => rankTeams(teams).slice(0, max), [teams, max]);
  return (
    <div className="flex w-full flex-col gap-3">
      <AnimatePresence initial={false}>
        {ranked.map((t) => (
          <motion.div
            layout
            key={t.id}
            initial={{ opacity: 0, x: -40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 220, damping: 26 }}
            className={`flex items-center gap-4 rounded-2xl border-[3px] px-4 ${big ? 'py-3' : 'py-2'} ${
              highlight === t.id ? 'border-gold bg-gold/20' : 'border-white/10 bg-black/30'
            }`}
            style={{ boxShadow: t.rank === 1 ? `0 0 26px ${t.color}66` : undefined }}
          >
            <div className={`w-10 text-center font-display ${big ? 'text-4xl' : 'text-2xl'} ${t.rank === 1 ? 'text-gold-2' : 'text-cream/70'}`}>
              {t.rank === 1 ? <Crown className="mx-auto text-gold-2" size={big ? 38 : 26} /> : t.rank}
            </div>
            <Avatar id={t.avatar} size={big ? 64 : 44} ring={t.color} />
            <div className="min-w-0 flex-1">
              <div className={`flex items-center gap-2 truncate font-display ${big ? 'text-3xl' : 'text-xl'}`}>
                <Emblem id={t.emblem} color={t.color} size={big ? 30 : 22} />
                <span className="truncate">{t.name}</span>
                {t.streak >= 3 && (
                  <span className="chip text-orange-300">
                    <Flame size={14} /> {t.streak}
                  </span>
                )}
              </div>
              {t.sub && <div className="truncate text-sm text-cream/60">{t.sub}</div>}
            </div>
            {t.delta ? (
              <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className={`font-display ${big ? 'text-2xl' : 'text-lg'} ${t.delta > 0 ? 'text-emerald-300' : 'text-red-300'}`}>
                {t.delta > 0 ? '+' : ''}
                {t.delta.toLocaleString('es-CO')}
              </motion.div>
            ) : null}
            <div className={`min-w-[5ch] text-right font-display tabular-nums ${big ? 'text-4xl' : 'text-2xl'} text-gold-2`}>
              <AnimatedNumber value={t.score} />
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function AnimatedNumber({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const from = shown;
    const start = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / 900);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(from + (value - from) * eased));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return <>{shown.toLocaleString('es-CO')}</>;
}

export function Toasts({ items }: { items: { id: string; text: ReactNode; color?: string }[] }) {
  return (
    <div className="pointer-events-none fixed right-6 top-6 z-50 flex flex-col items-end gap-2">
      <AnimatePresence>
        {items.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, x: 60 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 60 }}
            className="rounded-xl border-2 border-white/20 bg-night-2/95 px-4 py-2 font-bold shadow-xl"
            style={{ borderColor: t.color }}
          >
            {t.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function useToasts() {
  const [items, setItems] = useState<{ id: string; text: ReactNode; color?: string }[]>([]);
  const push = (text: ReactNode, color?: string, ms = 3500) => {
    const id = Math.random().toString(36).slice(2);
    setItems((x) => [...x.slice(-4), { id, text, color }]);
    window.setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), ms);
  };
  return { items, push };
}

export const DIFF_LABEL: Record<string, string> = { facil: 'Fácil', media: 'Media', dificil: 'Difícil', experta: 'Experta' };
export const DIFF_COLOR: Record<string, string> = { facil: '#22c55e', media: '#38bdf8', dificil: '#f97316', experta: '#ef4444' };
