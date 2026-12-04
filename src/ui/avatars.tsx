// Avatares originales prediseñados (sin fotos ni datos personales) y emblemas de equipo.
import {
  Bird,
  Crown,
  Flame,
  Gamepad2,
  Ghost,
  Gift,
  Heart,
  Moon,
  Music,
  Rocket,
  Snowflake,
  Sparkles,
  Star,
  Sun,
  Trophy,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';

export const AVATARS = [
  { id: 'bunuelo', name: 'Buñuelo' },
  { id: 'natilla', name: 'Natilla' },
  { id: 'velita', name: 'Velita' },
  { id: 'pandebono', name: 'Pandebono' },
  { id: 'tamal', name: 'Tamal' },
  { id: 'arepa', name: 'Arepa' },
  { id: 'estrella', name: 'Estrella' },
  { id: 'farol', name: 'Farolito' },
  { id: 'empanada', name: 'Empanada' },
  { id: 'tiple', name: 'Tiple' },
  { id: 'colibri', name: 'Colibrí' },
  { id: 'frailejon', name: 'Frailejón' },
  { id: 'chiva', name: 'Chiva' },
  { id: 'sombrero', name: 'Sombrero' },
  { id: 'mariposa', name: 'Mariposa' },
  { id: 'cafe', name: 'Tinto' },
] as const;

export const TEAM_COLORS = ['#f5b82e', '#e2363f', '#1f9d6b', '#3b82f6', '#a855f7', '#f97316', '#14b8a6', '#ec4899', '#84cc16', '#06b6d4', '#eab308', '#8b5cf6'];

export const EMBLEMS: Record<string, LucideIcon> = {
  star: Star,
  flame: Flame,
  zap: Zap,
  crown: Crown,
  rocket: Rocket,
  music: Music,
  gamepad: Gamepad2,
  snowflake: Snowflake,
  gift: Gift,
  heart: Heart,
  sparkles: Sparkles,
  trophy: Trophy,
  ghost: Ghost,
  bird: Bird,
  sun: Sun,
  moon: Moon,
};

const OUT = '#2a1204';

function Face({ y = 0, x = 0, s = 1 }: { y?: number; x?: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="40" cy="54" rx="4.2" ry="5" fill={OUT} />
      <ellipse cx="60" cy="54" rx="4.2" ry="5" fill={OUT} />
      <circle cx="41.4" cy="52" r="1.5" fill="#fff" />
      <circle cx="61.4" cy="52" r="1.5" fill="#fff" />
      <path d="M42 64q8 8 16 0" stroke={OUT} strokeWidth="3.2" fill="none" strokeLinecap="round" />
      <ellipse cx="33" cy="62" rx="4" ry="2.6" fill="#ff7a59" opacity="0.45" />
      <ellipse cx="67" cy="62" rx="4" ry="2.6" fill="#ff7a59" opacity="0.45" />
    </g>
  );
}

const SHAPES: Record<string, ReactNode> = {
  bunuelo: (
    <>
      <circle cx="50" cy="56" r="36" fill="#f0a531" stroke={OUT} strokeWidth="3.5" />
      <ellipse cx="38" cy="36" rx="10" ry="5" fill="#fff3c4" opacity="0.7" transform="rotate(-25 38 36)" />
      <circle cx="26" cy="70" r="2" fill="#a3561a" />
      <circle cx="74" cy="44" r="2" fill="#a3561a" />
      <Face />
    </>
  ),
  natilla: (
    <>
      <rect x="16" y="26" width="68" height="60" rx="12" fill="#8b4a1c" stroke={OUT} strokeWidth="3.5" />
      <rect x="16" y="26" width="68" height="14" rx="7" fill="#a85f27" />
      {[24, 36, 50, 62, 74].map((x, i) => (
        <circle key={i} cx={x} cy={33 + (i % 2) * 3} r="1.6" fill="#f6d39a" />
      ))}
      <Face y={4} />
    </>
  ),
  velita: (
    <>
      <path d="M50 8q12 14 0 26q-12 -12 0 -26z" fill="#fbbf24" stroke={OUT} strokeWidth="3" />
      <path d="M50 16q5 8 0 14q-5 -6 0 -14z" fill="#fff7d6" />
      <rect x="30" y="34" width="40" height="58" rx="8" fill="#fef2f2" stroke={OUT} strokeWidth="3.5" />
      <path d="M30 46h40M30 58h40" stroke="#ef4444" strokeWidth="4" />
      <Face y={14} x={10} s={0.8} />
    </>
  ),
  pandebono: (
    <>
      <circle cx="50" cy="56" r="36" fill="#f6d28b" stroke={OUT} strokeWidth="3.5" />
      <circle cx="50" cy="56" r="28" fill="#f9dfa6" />
      <ellipse cx="36" cy="34" rx="9" ry="4" fill="#fff" opacity="0.6" transform="rotate(-20 36 34)" />
      <Face />
    </>
  ),
  tamal: (
    <>
      <path d="M14 40q36 -22 72 0v40q-36 18 -72 0z" fill="#3f8f3a" stroke={OUT} strokeWidth="3.5" />
      <path d="M22 42q28 -14 56 0v34q-28 12 -56 0z" fill="#e8b04a" />
      <path d="M48 24v66M52 24v66" stroke="#c7a26a" strokeWidth="3" />
      <Face y={2} />
    </>
  ),
  arepa: (
    <>
      <ellipse cx="50" cy="58" rx="40" ry="30" fill="#f3d9a4" stroke={OUT} strokeWidth="3.5" />
      <path d="M26 42l14 30M44 36l14 32M62 38l12 26" stroke="#b9853f" strokeWidth="3" opacity="0.5" />
      <Face y={0} />
    </>
  ),
  estrella: (
    <>
      <path d="M50 8l12 26l28 3l-21 19l6 28l-25 -14l-25 14l6 -28l-21 -19l28 -3z" fill="#facc15" stroke={OUT} strokeWidth="3.5" strokeLinejoin="round" />
      <Face y={-2} s={0.9} x={5} />
    </>
  ),
  farol: (
    <>
      <path d="M40 12h20v8h-20z" fill="#7c2d12" stroke={OUT} strokeWidth="3" />
      <path d="M28 22h44q12 34 0 68h-44q-12 -34 0 -68z" fill="#ef4444" stroke={OUT} strokeWidth="3.5" />
      <path d="M36 22q-6 34 0 68M64 22q6 34 0 68M50 22v68" stroke="#991b1b" strokeWidth="2.5" fill="none" />
      <Face y={2} />
    </>
  ),
  empanada: (
    <>
      <path d="M10 70q40 -70 80 0z" fill="#e3a83f" stroke={OUT} strokeWidth="3.5" strokeLinejoin="round" />
      {[18, 28, 38, 48, 58, 68, 78].map((x, i) => (
        <path key={i} d={`M${x} 70l4 6l4 -6`} stroke={OUT} strokeWidth="2.5" fill="#c98a2b" />
      ))}
      <Face y={-4} />
    </>
  ),
  tiple: (
    <>
      <rect x="45" y="4" width="10" height="40" fill="#7c4a1e" stroke={OUT} strokeWidth="3" />
      <path d="M50 40q-34 0 -30 26q-6 26 30 28q36 -2 30 -28q4 -26 -30 -26z" fill="#d97706" stroke={OUT} strokeWidth="3.5" />
      <circle cx="50" cy="74" r="7" fill={OUT} />
      <Face y={-4} x={10} s={0.8} />
    </>
  ),
  colibri: (
    <>
      <path d="M16 52q20 -30 44 -18l30 -8l-24 18q2 30 -26 30q-22 0 -24 -22z" fill="#10b981" stroke={OUT} strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M40 40q-26 -28 -30 -6q14 4 30 6z" fill="#34d399" stroke={OUT} strokeWidth="3" />
      <path d="M30 70q20 10 30 -8" fill="#ec4899" opacity="0.7" />
      <Face y={-6} x={-4} s={0.9} />
    </>
  ),
  frailejon: (
    <>
      {[0, 40, 80, 120, 160, 200, 240, 280, 320].map((a) => (
        <ellipse key={a} cx="50" cy="30" rx="8" ry="24" fill="#9ca3af" stroke={OUT} strokeWidth="2" transform={`rotate(${a} 50 54)`} />
      ))}
      <circle cx="50" cy="56" r="22" fill="#d1d5db" stroke={OUT} strokeWidth="3" />
      <Face y={2} x={10} s={0.8} />
    </>
  ),
  chiva: (
    <>
      <rect x="10" y="26" width="80" height="54" rx="10" fill="#facc15" stroke={OUT} strokeWidth="3.5" />
      <rect x="10" y="26" width="80" height="12" rx="6" fill="#ef4444" />
      <rect x="10" y="66" width="80" height="6" fill="#2563eb" />
      <circle cx="28" cy="84" r="8" fill={OUT} />
      <circle cx="72" cy="84" r="8" fill={OUT} />
      <Face y={-4} />
    </>
  ),
  sombrero: (
    <>
      <ellipse cx="50" cy="70" rx="44" ry="14" fill="#fef3c7" stroke={OUT} strokeWidth="3.5" />
      <path d="M28 70q0 -50 22 -50q22 0 22 50z" fill="#fef3c7" stroke={OUT} strokeWidth="3.5" />
      <path d="M30 56h40M29 46h42M33 36h34" stroke={OUT} strokeWidth="3" />
      <ellipse cx="50" cy="70" rx="34" ry="8" fill="none" stroke={OUT} strokeWidth="2.5" />
      <g transform="translate(0 18)">
        <ellipse cx="42" cy="54" rx="3" ry="3.6" fill={OUT} />
        <ellipse cx="58" cy="54" rx="3" ry="3.6" fill={OUT} />
      </g>
    </>
  ),
  mariposa: (
    <>
      <path d="M50 50q-30 -40 -40 -10q-4 20 40 16z" fill="#facc15" stroke={OUT} strokeWidth="3" />
      <path d="M50 50q30 -40 40 -10q4 20 -40 16z" fill="#facc15" stroke={OUT} strokeWidth="3" />
      <path d="M50 56q-26 30 -32 10q0 -10 32 -10z" fill="#fde047" stroke={OUT} strokeWidth="3" />
      <path d="M50 56q26 30 32 10q0 -10 -32 -10z" fill="#fde047" stroke={OUT} strokeWidth="3" />
      <ellipse cx="50" cy="56" rx="7" ry="22" fill="#78350f" stroke={OUT} strokeWidth="3" />
      <circle cx="47" cy="46" r="1.8" fill="#fff" />
      <circle cx="53" cy="46" r="1.8" fill="#fff" />
    </>
  ),
  cafe: (
    <>
      <path d="M38 10q-6 8 0 14M50 8q-6 8 0 14M62 10q-6 8 0 14" stroke="#e5e7eb" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M18 30h60v38q0 22 -30 22q-30 0 -30 -22z" fill="#f8fafc" stroke={OUT} strokeWidth="3.5" />
      <path d="M78 40q16 0 14 14q-2 12 -16 10" stroke={OUT} strokeWidth="3.5" fill="none" />
      <ellipse cx="48" cy="32" rx="28" ry="5" fill="#5b2c0e" />
      <Face y={4} x={-2} />
    </>
  ),
};

export function Avatar({ id, size = 56, ring, className = '' }: { id: string; size?: number; ring?: string; className?: string }) {
  const shape = SHAPES[id] ?? SHAPES.bunuelo;
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full ${className}`}
      style={{
        width: size,
        height: size,
        background: ring ? `radial-gradient(circle at 50% 40%, ${ring}55, ${ring}22 70%)` : 'rgba(255,255,255,0.06)',
        boxShadow: ring ? `inset 0 0 0 ${Math.max(2, size / 22)}px ${ring}` : undefined,
      }}
    >
      <svg viewBox="0 0 100 100" width={size * 0.86} height={size * 0.86} aria-hidden>
        {shape}
      </svg>
    </span>
  );
}

export function Emblem({ id, color, size = 28 }: { id: string; color: string; size?: number }) {
  const Icon = EMBLEMS[id] ?? Star;
  return (
    <span
      className="inline-flex items-center justify-center"
      style={{
        width: size,
        height: size,
        background: color,
        clipPath: 'polygon(50% 0, 100% 22%, 100% 70%, 50% 100%, 0 70%, 0 22%)',
      }}
    >
      <Icon size={size * 0.55} color="#1b0d2e" strokeWidth={2.6} />
    </span>
  );
}
