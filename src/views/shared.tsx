// Piezas visuales compartidas por TV, celulares y modo local.
import { Bell, Gift, Star, TreePine, type LucideIcon } from 'lucide-react';
import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import type { MemoryScene } from '../game/types';
import { SEQ_COLORS } from '../game/generators';
import { music } from '../audio/MusicEngine';

export const OPTION_STYLE: { icon: LucideIcon; color: string; dark: string; name: string }[] = [
  { icon: Star, color: '#f5b82e', dark: '#8a5a06', name: 'Estrella' },
  { icon: Bell, color: '#e2363f', dark: '#7f1d1d', name: 'Campana' },
  { icon: TreePine, color: '#1f9d6b', dark: '#064e3b', name: 'Pino' },
  { icon: Gift, color: '#3b82f6', dark: '#1e3a8a', name: 'Regalo' },
  { icon: Star, color: '#a855f7', dark: '#4c1d95', name: 'Lucero' },
  { icon: Bell, color: '#f97316', dark: '#7c2d12', name: 'Cascabel' },
];

export function OptionMarker({ index, size = 40 }: { index: number; size?: number }) {
  const s = OPTION_STYLE[index % OPTION_STYLE.length];
  const Icon = s.icon;
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-xl border-[3px] border-black/30"
      style={{ width: size, height: size, background: s.dark }}
    >
      <Icon size={size * 0.6} color={s.color} fill={s.color} strokeWidth={1.5} />
    </span>
  );
}

export function MemoryBoard({ scene, cell = 140, target }: { scene: MemoryScene; cell?: number; target?: string }) {
  return (
    <div className="inline-grid gap-3 rounded-3xl border-4 border-white/15 bg-black/30 p-4" style={{ gridTemplateColumns: `repeat(${scene.cols}, ${cell}px)` }}>
      {scene.cells.map((c, i) => (
        <motion.div
          key={i}
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: i * 0.03 }}
          className="relative flex items-center justify-center rounded-2xl border-[3px] border-white/10"
          style={{ height: cell, background: c?.color ? c.color : 'rgba(255,255,255,0.06)' }}
        >
          {scene.numbered && <span className="absolute left-2 top-1 font-display text-cream/60" style={{ fontSize: cell * 0.18 }}>{i + 1}</span>}
          {c && <span style={{ fontSize: cell * 0.55, filter: 'drop-shadow(0 4px 4px rgba(0,0,0,.4))' }}>{c.icon}</span>}
        </motion.div>
      ))}
      {target && <div className="col-span-full text-center text-3xl">Busca: {target}</div>}
    </div>
  );
}

/** Muestra (y hace sonar) la secuencia de colores en la TV. */
export function SequencePlayer({ colors, stepMs, size = 180, playKey, sound = true }: { colors: number[]; stepMs: number; size?: number; playKey: string; sound?: boolean }) {
  const [active, setActive] = useState<number | null>(null);
  const [step, setStep] = useState(-1);
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      await new Promise((r) => setTimeout(r, 1200));
      for (let i = 0; i < colors.length && !cancelled; i++) {
        setStep(i);
        setActive(colors[i]);
        if (sound) music.seqTone(colors[i], (stepMs * 0.7) / 1000);
        await new Promise((r) => setTimeout(r, stepMs * 0.7));
        setActive(null);
        await new Promise((r) => setTimeout(r, stepMs * 0.3));
      }
      if (!cancelled) setStep(colors.length);
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [playKey, colors, stepMs, sound]);
  return (
    <div className="flex flex-col items-center gap-6">
      <div className="grid grid-cols-2 gap-5">
        {SEQ_COLORS.map((c, i) => (
          <div
            key={i}
            className="rounded-[2rem] border-[6px] border-black/40 transition-all duration-100"
            style={{
              width: size,
              height: size,
              background: c.hex,
              opacity: active === i ? 1 : 0.28,
              transform: active === i ? 'scale(1.08)' : 'scale(1)',
              boxShadow: active === i ? `0 0 60px 10px ${c.hex}` : 'none',
            }}
          />
        ))}
      </div>
      <div className="font-display text-3xl text-cream/80">
        {step < 0 ? '¡Atentos!' : step >= colors.length ? '¡Ahora repítanla en el celular!' : `${step + 1} / ${colors.length}`}
      </div>
    </div>
  );
}

export function CategoryBadge({ label, color }: { label: string; color: string }) {
  return (
    <span className="inline-flex items-center rounded-full border-[3px] border-black/30 px-5 py-1 font-display text-2xl text-night" style={{ background: color }}>
      {label}
    </span>
  );
}

export const CATEGORY_LABEL: Record<string, string> = {
  general: 'Cultura general',
  ciencia: 'Ciencia',
  colombia: 'Colombia',
  navidad: 'Navidad',
  nostalgia: 'Nostalgia',
  juvenil: 'Cultura juvenil',
  kpop: 'K-pop',
  videojuegos: 'Videojuegos',
  logica: 'Lógica',
  peliculas: 'Cine y series',
  emoji: 'Emoji enigma',
  aproximacion: 'Aproximación',
  mutuo: 'Conocimiento mutuo',
  retos: 'Reto presencial',
  memoria: 'Memoria',
  musica: 'Oído musical',
  reflejos: 'Reflejos',
  farandula: 'Novelas y farándula',
  infantil: 'Pantalla de niñas',
};

/** Distractores y buñuelo dorado del minijuego de reflejos. */
export function ReflexIcon({ kind, size = 160 }: { kind: string; size?: number }) {
  if (kind === 'golden')
    return (
      <svg viewBox="0 0 100 100" width={size} height={size}>
        <defs>
          <radialGradient id="rg" cx="40%" cy="35%" r="70%">
            <stop offset="0" stopColor="#fff6cf" />
            <stop offset="0.5" stopColor="#f8c446" />
            <stop offset="1" stopColor="#b26a14" />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="40" fill="url(#rg)" stroke="#5a2a08" strokeWidth="4" />
        <path d="M30 20l4 -8M70 20l-4 -8M50 6v-6" stroke="#ffd86b" strokeWidth="4" strokeLinecap="round" />
      </svg>
    );
  if (kind === 'coal')
    return (
      <svg viewBox="0 0 100 100" width={size} height={size}>
        <path d="M20 60l12 -30l30 -8l22 22l-6 30l-34 10z" fill="#1f2937" stroke="#000" strokeWidth="4" />
      </svg>
    );
  if (kind === 'grinch')
    return (
      <svg viewBox="0 0 100 100" width={size} height={size}>
        <path d="M30 90q-10 -40 10 -60q10 -12 20 0q20 20 10 60z" fill="#22c55e" stroke="#14532d" strokeWidth="4" />
        <path d="M40 30q-14 -16 -2 -24M60 30q14 -16 2 -24" stroke="#14532d" strokeWidth="4" fill="none" />
      </svg>
    );
  // burnt
  return (
    <svg viewBox="0 0 100 100" width={size} height={size}>
      <circle cx="50" cy="50" r="40" fill="#3f1d0b" stroke="#000" strokeWidth="4" />
      <path d="M38 30q4 -10 0 -18M58 28q4 -10 0 -18" stroke="#6b7280" strokeWidth="4" fill="none" strokeLinecap="round" />
    </svg>
  );
}
