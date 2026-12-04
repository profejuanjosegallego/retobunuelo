// Identidad original: Buñu (mascota), logotipo, trofeo del buñuelo dorado y bombillos.
import { motion } from 'framer-motion';
import { useId } from 'react';

export type BunuMood = 'happy' | 'wink' | 'shock' | 'cool' | 'sad' | 'party';

/** Buñu: un buñuelo dorado con gorro navideño y bufanda tejida. */
export function Bunu({ size = 160, mood = 'happy', hat = true, className = '' }: { size?: number; mood?: BunuMood; hat?: boolean; className?: string }) {
  const id = useId().replace(/:/g, '');
  const eyes = (() => {
    switch (mood) {
      case 'wink':
        return (
          <>
            <ellipse cx="78" cy="102" rx="9" ry="11" fill="#2a1204" />
            <circle cx="81" cy="98" r="3.2" fill="#fff" />
            <path d="M112 103q10 -9 20 0" stroke="#2a1204" strokeWidth="6" fill="none" strokeLinecap="round" />
          </>
        );
      case 'shock':
        return (
          <>
            <circle cx="78" cy="100" r="12" fill="#fff" stroke="#2a1204" strokeWidth="4" />
            <circle cx="122" cy="100" r="12" fill="#fff" stroke="#2a1204" strokeWidth="4" />
            <circle cx="78" cy="101" r="5" fill="#2a1204" />
            <circle cx="122" cy="101" r="5" fill="#2a1204" />
          </>
        );
      case 'cool':
        return (
          <>
            <path d="M58 92h84l-6 18q-14 6 -28 0l-3 -8h-10l-3 8q-14 6 -28 0z" fill="#1b0d2e" stroke="#2a1204" strokeWidth="3" />
            <path d="M70 96l10 0" stroke="#f472b6" strokeWidth="3" strokeLinecap="round" />
            <path d="M114 96l10 0" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" />
          </>
        );
      case 'sad':
        return (
          <>
            <ellipse cx="78" cy="104" rx="8" ry="10" fill="#2a1204" />
            <ellipse cx="122" cy="104" rx="8" ry="10" fill="#2a1204" />
            <path d="M66 88l18 6M134 88l-18 6" stroke="#2a1204" strokeWidth="5" strokeLinecap="round" />
          </>
        );
      default:
        return (
          <>
            <ellipse cx="78" cy="102" rx="9" ry="11" fill="#2a1204" />
            <ellipse cx="122" cy="102" rx="9" ry="11" fill="#2a1204" />
            <circle cx="81" cy="98" r="3.2" fill="#fff" />
            <circle cx="125" cy="98" r="3.2" fill="#fff" />
          </>
        );
    }
  })();
  const mouth =
    mood === 'shock' ? (
      <ellipse cx="100" cy="134" rx="10" ry="13" fill="#5b1020" stroke="#2a1204" strokeWidth="4" />
    ) : mood === 'sad' ? (
      <path d="M84 140q16 -12 32 0" stroke="#2a1204" strokeWidth="6" fill="none" strokeLinecap="round" />
    ) : (
      <path d="M80 126q20 22 40 0z" fill="#5b1020" stroke="#2a1204" strokeWidth="5" strokeLinejoin="round" />
    );
  return (
    <svg viewBox="0 0 200 210" width={size} height={size * 1.05} className={className} aria-label="Buñu, el buñuelo dorado">
      <defs>
        <radialGradient id={`${id}b`} cx="38%" cy="32%" r="70%">
          <stop offset="0" stopColor="#ffe9a8" />
          <stop offset="0.45" stopColor="#f4b240" />
          <stop offset="0.85" stopColor="#c47320" />
          <stop offset="1" stopColor="#8e4a12" />
        </radialGradient>
        <radialGradient id={`${id}h`} cx="50%" cy="30%" r="60%">
          <stop offset="0" stopColor="#ff6b6b" />
          <stop offset="1" stopColor="#b91c1c" />
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="198" rx="58" ry="9" fill="rgba(0,0,0,.3)" />
      <circle cx="100" cy="112" r="78" fill={`url(#${id}b)`} stroke="#5a2a08" strokeWidth="6" />
      {/* textura crocante */}
      {[
        [52, 80, 4],
        [140, 70, 3],
        [150, 128, 4],
        [60, 150, 3.5],
        [118, 168, 3],
        [84, 172, 2.5],
        [160, 100, 2.5],
        [44, 118, 2.5],
        [128, 52, 2],
      ].map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill="#a3561a" opacity="0.55" />
      ))}
      <ellipse cx="72" cy="66" rx="22" ry="12" fill="#fff6d6" opacity="0.55" transform="rotate(-25 72 66)" />
      {/* mejillas */}
      <ellipse cx="62" cy="124" rx="11" ry="7" fill="#ff7a59" opacity="0.45" />
      <ellipse cx="138" cy="124" rx="11" ry="7" fill="#ff7a59" opacity="0.45" />
      {eyes}
      {mouth}
      {/* bufanda tejida */}
      <path d="M44 160q56 30 112 0l4 14q-60 32 -120 0z" fill="#facc15" stroke="#5a2a08" strokeWidth="4" strokeLinejoin="round" />
      <path d="M48 168q52 26 104 0" stroke="#1e40af" strokeWidth="5" fill="none" />
      <path d="M52 175q48 22 96 0" stroke="#dc2626" strokeWidth="4" fill="none" />
      <path d="M140 172l12 30l-14 2l-8 -26z" fill="#facc15" stroke="#5a2a08" strokeWidth="4" strokeLinejoin="round" />
      {hat && (
        <g>
          <path d="M44 56q40 -60 104 -26q14 10 18 34q-60 -22 -122 -8z" fill={`url(#${id}h)`} stroke="#5a2a08" strokeWidth="5" strokeLinejoin="round" />
          <path d="M150 34q22 4 26 30" stroke="#5a2a08" strokeWidth="5" fill="none" />
          <circle cx="176" cy="66" r="13" fill="#fff" stroke="#5a2a08" strokeWidth="4" />
          <rect x="34" y="50" width="136" height="22" rx="11" fill="#fff" stroke="#5a2a08" strokeWidth="5" transform="rotate(-6 100 60)" />
        </g>
      )}
      {mood === 'party' && (
        <g>
          <circle cx="24" cy="40" r="5" fill="#38bdf8" />
          <rect x="176" y="120" width="10" height="10" fill="#f472b6" transform="rotate(30 181 125)" />
          <circle cx="20" cy="150" r="4" fill="#22c55e" />
        </g>
      )}
    </svg>
  );
}

/** Trofeo del Buñuelo Dorado. */
export function Trophy({ size = 220, glow = true }: { size?: number; glow?: boolean }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 240 300" width={size} height={size * 1.25} aria-label="Trofeo del Buñuelo Dorado">
      <defs>
        <linearGradient id={`${id}g`} x1="0" x2="1">
          <stop offset="0" stopColor="#a86512" />
          <stop offset="0.35" stopColor="#ffe28a" />
          <stop offset="0.6" stopColor="#f5b82e" />
          <stop offset="1" stopColor="#8a4d0c" />
        </linearGradient>
        <radialGradient id={`${id}r`} cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="#fff6cf" />
          <stop offset="0.5" stopColor="#f8c446" />
          <stop offset="1" stopColor="#b26a14" />
        </radialGradient>
        <radialGradient id={`${id}glow`}>
          <stop offset="0" stopColor="#ffd86b" stopOpacity="0.7" />
          <stop offset="1" stopColor="#ffd86b" stopOpacity="0" />
        </radialGradient>
      </defs>
      {glow && <circle cx="120" cy="80" r="110" fill={`url(#${id}glow)`} />}
      {/* asas */}
      <path d="M58 120q-46 -8 -36 -46q10 -22 40 -8" fill="none" stroke={`url(#${id}g)`} strokeWidth="14" strokeLinecap="round" />
      <path d="M182 120q46 -8 36 -46q-10 -22 -40 -8" fill="none" stroke={`url(#${id}g)`} strokeWidth="14" strokeLinecap="round" />
      {/* copa */}
      <path d="M50 64h140q0 92 -70 104q-70 -12 -70 -104z" fill={`url(#${id}g)`} stroke="#5a2a08" strokeWidth="5" strokeLinejoin="round" />
      <path d="M104 166h32l6 42h-44z" fill={`url(#${id}g)`} stroke="#5a2a08" strokeWidth="5" />
      <rect x="66" y="206" width="108" height="26" rx="6" fill={`url(#${id}g)`} stroke="#5a2a08" strokeWidth="5" />
      <rect x="52" y="230" width="136" height="44" rx="8" fill="#3d1d6b" stroke="#5a2a08" strokeWidth="5" />
      <text x="120" y="259" textAnchor="middle" fontFamily="Lilita One, sans-serif" fontSize="17" fill="#ffd86b">
        BUÑUELO DORADO
      </text>
      {/* buñuelo coronando la copa */}
      <circle cx="120" cy="52" r="38" fill={`url(#${id}r)`} stroke="#5a2a08" strokeWidth="5" />
      <ellipse cx="106" cy="36" rx="12" ry="6" fill="#fff" opacity="0.6" transform="rotate(-25 106 36)" />
      {[
        [96, 62],
        [140, 44],
        [132, 72],
        [110, 76],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2.6" fill="#a3561a" opacity="0.6" />
      ))}
      <path d="M120 10l4 -8l4 8" stroke="#fff" strokeWidth="3" fill="none" opacity="0.8" />
    </svg>
  );
}

/** Logotipo: el título dentro de un cartel con bombillos. */
export function Logo({ scale = 1, animated = true }: { scale?: number; animated?: boolean }) {
  return (
    <motion.div
      initial={animated ? { scale: 0.6, rotate: -6, opacity: 0 } : false}
      animate={{ scale: 1, rotate: -2, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 160, damping: 12 }}
      className="relative inline-flex flex-col items-center"
      style={{ fontSize: `${scale}rem` }}
    >
      <div className="title-stroke leading-none" style={{ fontSize: '2.2em', color: '#fff4dc' }}>
        LA BATALLA DEL
      </div>
      <div className="title-stroke leading-[0.9]" style={{ fontSize: '5.2em' }}>
        BUÑUELO
      </div>
      <div
        className="mt-[0.4em] rounded-full border-[0.18em] border-cocoa px-[0.9em] py-[0.15em] font-display text-[1.1em] tracking-wider text-cocoa"
        style={{ background: 'linear-gradient(180deg,#ffd86b,#f5b82e)' }}
      >
        NAVIDAD · MEDELLÍN 2026
      </div>
    </motion.div>
  );
}

/** Fila de bombillos tipo alumbrado navideño (titilan en cascada). */
export function BulbString({ count = 24, className = '' }: { count?: number; className?: string }) {
  const colors = ['#f5b82e', '#ef4444', '#22c55e', '#38bdf8', '#f472b6'];
  return (
    <div className={`pointer-events-none flex w-full justify-between ${className}`}>
      {Array.from({ length: count }).map((_, i) => (
        <span
          key={i}
          className="block h-4 w-4 rounded-full animate-twinkle"
          style={{
            background: colors[i % colors.length],
            boxShadow: `0 0 12px 3px ${colors[i % colors.length]}`,
            animationDelay: `${(i % 6) * 0.22}s`,
          }}
        />
      ))}
    </div>
  );
}
