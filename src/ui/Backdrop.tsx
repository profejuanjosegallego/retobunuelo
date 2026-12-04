// Fondos animados con identidad distinta por ronda (CSS/SVG livianos).
import { memo } from 'react';
import type { ThemeId } from '../game/rounds';
import { BulbString } from './brand';

type Props = { theme?: ThemeId | 'lobby' | 'victory'; intense?: boolean };

const GRADIENTS: Record<string, string> = {
  lobby: 'radial-gradient(ellipse at 50% 110%, #5b2a9e 0%, #2b1450 40%, #12081f 75%)',
  aceite: 'radial-gradient(ellipse at 50% 120%, #f59e0b 0%, #b45309 30%, #451a03 65%, #1c0a02 100%)',
  generaciones: 'linear-gradient(120deg, #0f172a 0%, #134e4a 48%, #3b0764 52%, #1e1b4b 100%)',
  kpop: 'radial-gradient(ellipse at 50% 0%, #831843 0%, #3b0764 40%, #0b0218 80%)',
  colombia: 'linear-gradient(180deg, #1e3a8a 0%, #172554 55%, #0b1026 100%)',
  navidad: 'radial-gradient(ellipse at 50% 120%, #14532d 0%, #052e16 40%, #020617 85%)',
  cerebros: 'radial-gradient(circle at 50% 50%, #4c1d95 0%, #1e1b4b 55%, #0b0618 100%)',
  gamer: 'linear-gradient(180deg, #052e16 0%, #022c22 60%, #000 100%)',
  emoji: 'radial-gradient(ellipse at 30% 20%, #c2410c 0%, #7c2d12 45%, #1c0a02 100%)',
  memoria: 'radial-gradient(circle at 50% 40%, #155e75 0%, #083344 50%, #020617 100%)',
  precio: 'radial-gradient(ellipse at 50% 100%, #047857 0%, #064e3b 45%, #022c22 100%)',
  conocemos: 'radial-gradient(ellipse at 50% 80%, #9d174d 0%, #500724 50%, #1a0210 100%)',
  oido: 'radial-gradient(ellipse at 50% 50%, #6b21a8 0%, #3b0764 50%, #0b0218 100%)',
  reflejos: 'radial-gradient(ellipse at 50% 50%, #a16207 0%, #422006 55%, #0c0a02 100%)',
  fuera: 'radial-gradient(ellipse at 50% 30%, #7f1d1d 0%, #450a0a 50%, #0c0202 100%)',
  final: 'radial-gradient(ellipse at 50% 35%, #92400e 0%, #451a03 40%, #0c0602 85%)',
  victory: 'radial-gradient(ellipse at 50% 40%, #b45309 0%, #5b2a9e 55%, #12081f 100%)',
};

const rand = (i: number, salt = 1) => {
  const x = Math.sin(i * 12.9898 * salt + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function Particles({ n = 24, color = '#ffd86b', size = [6, 18], speed = [9, 18], round = true, glow = true }: any) {
  return (
    <>
      {Array.from({ length: n }).map((_, i) => {
        const s = size[0] + rand(i, 2) * (size[1] - size[0]);
        return (
          <span
            key={i}
            className="absolute bottom-[-40px] block"
            style={{
              left: `${rand(i) * 100}%`,
              width: s,
              height: s,
              borderRadius: round ? '50%' : 2,
              background: color,
              boxShadow: glow ? `0 0 ${s}px ${color}` : undefined,
              opacity: 0.8,
              animation: `rise ${speed[0] + rand(i, 3) * (speed[1] - speed[0])}s linear ${-rand(i, 4) * 18}s infinite`,
            }}
          />
        );
      })}
    </>
  );
}

function Rays({ color = 'rgba(255,216,107,0.12)' }) {
  return (
    <div
      className="absolute left-1/2 top-1/2 h-[260vmax] w-[260vmax] -translate-x-1/2 -translate-y-1/2 animate-spin-slow"
      style={{ background: `repeating-conic-gradient(${color} 0deg 8deg, transparent 8deg 20deg)` }}
    />
  );
}

function Beams({ colors = ['#f472b6', '#38bdf8', '#a78bfa'] }) {
  return (
    <>
      {colors.map((c, i) => (
        <div
          key={i}
          className="absolute top-[-10%] h-[130%] w-[18%] origin-top opacity-30 blur-md"
          style={{
            left: `${15 + i * 32}%`,
            background: `linear-gradient(180deg, ${c}, transparent 85%)`,
            clipPath: 'polygon(45% 0, 55% 0, 100% 100%, 0 100%)',
            animation: `sweep ${5 + i * 1.3}s ease-in-out ${i * 0.7}s infinite`,
          }}
        />
      ))}
    </>
  );
}

function Grid({ color = 'rgba(74,222,128,0.18)', size = 64, scroll = true }) {
  return (
    <div
      className="absolute inset-0"
      style={{
        backgroundImage: `linear-gradient(${color} 2px, transparent 2px), linear-gradient(90deg, ${color} 2px, transparent 2px)`,
        backgroundSize: `${size}px ${size}px`,
        animation: scroll ? 'scan 2.5s linear infinite' : undefined,
        maskImage: 'linear-gradient(180deg, transparent, #000 40%, #000 80%, transparent)',
      }}
    />
  );
}

function StageFloor({ color = '#f472b6' }) {
  return (
    <div className="absolute inset-x-0 bottom-0 h-[38%] [perspective:600px]">
      <div
        className="absolute inset-0 origin-bottom [transform:rotateX(62deg)]"
        style={{
          backgroundImage: `linear-gradient(${color}66 2px, transparent 2px), linear-gradient(90deg, ${color}66 2px, transparent 2px)`,
          backgroundSize: '80px 80px',
          animation: 'scan 1.6s linear infinite',
        }}
      />
    </div>
  );
}

function Skyline() {
  // Silueta original del valle de Aburrá con montañas y edificios.
  return (
    <svg className="absolute inset-x-0 bottom-0 w-full opacity-70" viewBox="0 0 1920 300" preserveAspectRatio="none" aria-hidden>
      <path d="M0 200 Q240 80 480 170 T960 140 T1440 160 T1920 120 V300 H0Z" fill="#1b0d2e" />
      <path
        d="M0 260 h80 v-50 h40 v30 h60 v-80 h30 v80 h50 v-40 h70 v-60 h20 v60 h60 v-30 h40 v50 h90 v-90 h24 v-30 h12 v30 h24 v90 h70 v-40 h60 v40 h50 v-110 h40 v110 h60 v-50 h80 v50 h40 v-70 h60 v70 h90 v-30 h70 v-60 h30 v60 h60 v-40 h80 v40 h60 v-20 h70 v40 h100 V300 H0Z"
        fill="#0d0618"
      />
      {Array.from({ length: 40 }).map((_, i) => (
        <rect key={i} x={40 + i * 46} y={220 + (i % 5) * 9} width="6" height="8" fill="#ffd86b" opacity={rand(i) > 0.4 ? 0.8 : 0.15} />
      ))}
    </svg>
  );
}

function Curtains() {
  const curtain = 'repeating-linear-gradient(90deg, #7f1d1d 0 40px, #991b1b 40px 70px, #7f1d1d 70px 110px)';
  return (
    <>
      <div className="absolute inset-y-0 left-0 w-[12%] shadow-[20px_0_40px_rgba(0,0,0,.6)]" style={{ background: curtain }} />
      <div className="absolute inset-y-0 right-0 w-[12%] shadow-[-20px_0_40px_rgba(0,0,0,.6)]" style={{ background: curtain }} />
      <div className="absolute inset-x-0 top-0 h-[9%]" style={{ background: 'linear-gradient(#450a0a,#7f1d1d)', borderBottom: '6px solid #f5b82e' }} />
    </>
  );
}

function Waves() {
  return (
    <div className="absolute inset-x-0 bottom-[8%] flex h-[30%] items-end justify-center gap-3 opacity-30">
      {Array.from({ length: 48 }).map((_, i) => (
        <span
          key={i}
          className="block w-3 rounded-full bg-fuchsia-300"
          style={{ height: `${20 + rand(i) * 80}%`, animation: `bob ${0.8 + rand(i, 5) * 1.2}s ease-in-out ${-rand(i, 7)}s infinite` }}
        />
      ))}
    </div>
  );
}

function FloatingShapes({ chars, color }: { chars: string[]; color: string }) {
  return (
    <>
      {Array.from({ length: 16 }).map((_, i) => (
        <span
          key={i}
          className="absolute select-none font-display"
          style={{
            left: `${rand(i, 9) * 95}%`,
            top: `${rand(i, 11) * 90}%`,
            fontSize: 40 + rand(i, 13) * 90,
            color,
            opacity: 0.12,
            transform: `rotate(${rand(i, 17) * 60 - 30}deg)`,
            animation: `bob ${4 + rand(i) * 4}s ease-in-out ${-rand(i, 3) * 4}s infinite`,
          }}
        >
          {chars[i % chars.length]}
        </span>
      ))}
    </>
  );
}

export const Backdrop = memo(function Backdrop({ theme = 'lobby', intense = false }: Props) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ background: GRADIENTS[theme] ?? GRADIENTS.lobby }}>
      {theme === 'lobby' && (
        <>
          <Particles n={30} color="#fff4dc" size={[2, 5]} speed={[14, 26]} />
          <Skyline />
          <BulbString count={28} className="absolute left-0 top-4 px-6" />
        </>
      )}
      {theme === 'aceite' && <Particles n={36} color="#ffd86b" size={[8, 26]} speed={[6, 12]} glow={false} />}
      {theme === 'generaciones' && (
        <>
          <div className="absolute inset-0 opacity-20" style={{ background: 'repeating-linear-gradient(180deg, #fff 0 2px, transparent 2px 6px)' }} />
          <Grid color="rgba(56,189,248,0.15)" size={48} />
        </>
      )}
      {theme === 'kpop' && (
        <>
          <Beams />
          <StageFloor />
          <Particles n={40} color="#fdf2f8" size={[2, 6]} speed={[8, 16]} />
        </>
      )}
      {theme === 'colombia' && (
        <>
          <div className="absolute inset-x-0 top-0 h-3" style={{ background: 'linear-gradient(90deg,#facc15 50%,#1d4ed8 50% 75%,#dc2626 75%)' }} />
          <Skyline />
          <Particles n={18} color="#facc15" size={[4, 10]} speed={[12, 20]} />
        </>
      )}
      {theme === 'navidad' && (
        <>
          <BulbString count={28} className="absolute left-0 top-4 px-6" />
          <BulbString count={28} className="absolute bottom-6 left-0 px-10" />
          <Particles n={30} color="#fef9c3" size={[3, 8]} speed={[16, 28]} />
          <FloatingShapes chars={['✦', '★', '❄']} color="#fde68a" />
        </>
      )}
      {theme === 'cerebros' && (
        <>
          <FloatingShapes chars={['?', '∑', '△', '∞', '!', '◯']} color="#c4b5fd" />
          <Grid color="rgba(167,139,250,0.10)" size={90} scroll={false} />
        </>
      )}
      {theme === 'gamer' && (
        <>
          <Grid color="rgba(74,222,128,0.22)" size={56} />
          <Particles n={20} color="#4ade80" size={[8, 14]} speed={[8, 14]} round={false} />
        </>
      )}
      {theme === 'emoji' && <FloatingShapes chars={['◉', '◕', '♥', '✿', '☺']} color="#fed7aa" />}
      {theme === 'memoria' && <Grid color="rgba(34,211,238,0.12)" size={120} scroll={false} />}
      {theme === 'precio' && <FloatingShapes chars={['$', '%', '#', '≈', '±']} color="#6ee7b7" />}
      {theme === 'conocemos' && <FloatingShapes chars={['♥', '♡', '✦']} color="#fbcfe8" />}
      {theme === 'oido' && <Waves />}
      {theme === 'reflejos' && (
        <>
          <Rays color="rgba(253,224,71,0.08)" />
          <Particles n={20} color="#fde047" size={[4, 10]} speed={[4, 8]} />
        </>
      )}
      {theme === 'fuera' && <Curtains />}
      {(theme === 'final' || theme === 'victory') && (
        <>
          <Rays />
          <Particles n={intense ? 60 : 36} color="#fbbf24" size={[3, 9]} speed={[6, 12]} />
        </>
      )}
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.55) 100%)' }} />
    </div>
  );
});
