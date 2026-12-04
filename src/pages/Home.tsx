import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Gamepad2, LogIn, Mic2, PlusCircle, WifiOff, Dumbbell } from 'lucide-react';
import { Backdrop } from '../ui/Backdrop';
import { Bunu, Logo, Trophy } from '../ui/brand';
import { music } from '../audio/MusicEngine';
import { MuteToggle } from '../ui/widgets';
import { onlineConfigured } from '../lib/supabase';

export default function Home() {
  const nav = useNavigate();
  const [entered, setEntered] = useState(music.unlocked);
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (entered) music.play('navidad', 2);
  }, [entered]);

  const enter = async () => {
    await music.unlock();
    music.sfx('whoosh');
    setEntered(true);
  };

  const join = () => {
    const c = code.trim().toUpperCase();
    if (c.length === 5) nav(`/play/${c}`);
  };

  return (
    <div className="relative min-h-full overflow-hidden">
      <div className="fixed inset-0">
        <Backdrop theme="lobby" />
      </div>
      <div className="absolute right-4 top-4 z-20">
        <MuteToggle />
      </div>
      <div className="relative z-10 mx-auto flex min-h-full max-w-5xl flex-col items-center justify-center gap-6 px-5 py-14">
        <div className="relative">
          <Logo scale={0.95} />
        </div>
        <AnimatePresence mode="wait">
          {!entered ? (
            <motion.div key="intro" exit={{ opacity: 0, y: 20 }} className="flex flex-col items-center gap-6">
              <motion.div animate={{ y: [0, -14, 0], rotate: [-3, 3, -3] }} transition={{ repeat: Infinity, duration: 3 }}>
                <Bunu size={170} mood="wink" />
              </motion.div>
              <button className="btn-game text-2xl" onClick={enter}>
                ¡Que empiece la parranda!
              </button>
              <p className="max-w-md text-center text-sm text-cream/60">Toca para entrar con música. Todo el sonido es original y se compone en vivo.</p>
            </motion.div>
          ) : (
            <motion.div key="menu" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} className="flex w-full flex-col items-center gap-6 md:flex-row md:items-stretch md:justify-center">
              <div className="hidden flex-col items-center justify-end md:flex">
                <Trophy size={170} />
              </div>
              <div className="panel flex w-full max-w-md flex-col gap-4 p-5">
                <div className="flex flex-col gap-2">
                  <label className="font-display text-lg text-gold-2" htmlFor="code">
                    Unirse a partida
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="code"
                      className="input-game text-center font-display !text-2xl uppercase tracking-[0.3em]"
                      placeholder="CÓDIGO"
                      maxLength={5}
                      value={code}
                      autoComplete="off"
                      onFocus={() => setJoining(true)}
                      onChange={(e) => setCode(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())}
                      onKeyDown={(e) => e.key === 'Enter' && join()}
                    />
                    <button className="btn-game btn-green" onClick={join} disabled={code.length !== 5} aria-label="Entrar">
                      <LogIn />
                    </button>
                  </div>
                  {joining && !onlineConfigured && <p className="text-sm text-amber-300">El modo en línea aún no está configurado en este sitio.</p>}
                </div>
                <div className="h-px bg-white/10" />
                <button className="btn-game w-full" onClick={() => nav('/host?new=1')}>
                  <PlusCircle /> Crear partida
                </button>
                <button className="btn-game btn-blue w-full" onClick={() => nav('/practice')}>
                  <Dumbbell /> Practicar
                </button>
                <button className="btn-game btn-plum w-full" onClick={() => nav('/host')}>
                  <Mic2 /> Acceso del presentador
                </button>
                <button className="btn-game btn-ghost btn-sm w-full" onClick={() => nav('/local')}>
                  <WifiOff size={18} /> Modo sin internet (un solo computador)
                </button>
              </div>
              <div className="hidden flex-col items-center justify-end md:flex">
                <motion.div animate={{ y: [0, -10, 0] }} transition={{ repeat: Infinity, duration: 2.6 }}>
                  <Bunu size={150} mood="party" />
                </motion.div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="mt-4 flex items-center gap-2 text-xs text-cream/40">
          <Gamepad2 size={14} /> Juego familiar sin anuncios, compras ni datos personales. Los puntos no tienen valor económico.
        </div>
      </div>
    </div>
  );
}
