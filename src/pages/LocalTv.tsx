// Pantalla de TV del modo local: recibe el estado por BroadcastChannel desde el panel.
import { useEffect, useMemo, useState } from 'react';
import { Maximize, Volume2 } from 'lucide-react';
import { CHANNEL, publicState, type LocalState } from '../local/localGame';
import { TvScreen, type TvData } from '../views/TvScreen';
import { useTvAudio } from '../views/useTvAudio';
import { music } from '../audio/MusicEngine';
import { Bunu } from '../ui/brand';

const localNow = () => Date.now();

function readStored(): LocalState | null {
  try {
    const raw = localStorage.getItem('bunuelo-local-v1');
    return raw ? publicState(JSON.parse(raw).state) : null;
  } catch {
    return null;
  }
}

export default function LocalTv() {
  const [state, setState] = useState<LocalState | null>(readStored);
  const [unlocked, setUnlocked] = useState(music.unlocked);
  useEffect(() => music.subscribe((s) => setUnlocked(s.unlocked)), []);
  useEffect(() => {
    let ch: BroadcastChannel | null = null;
    try {
      ch = new BroadcastChannel(CHANNEL);
      ch.onmessage = (ev) => ev.data?.type === 'state' && setState(ev.data.state);
    } catch {
      /* sin BroadcastChannel */
    }
    const onStorage = (e: StorageEvent) => e.key === 'bunuelo-local-v1' && setState(readStored());
    window.addEventListener('storage', onStorage);
    return () => {
      ch?.close();
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const data: TvData & { music: LocalState['music'] } = useMemo(() => {
    const s = state;
    const question = s?.questions.find((q) => q.id === s.room?.current_game_question_id) ?? null;
    const round = s?.rounds.find((r) => r.id === s.room?.current_round_id) ?? null;
    return {
      room: s?.room ?? null,
      rounds: s?.rounds ?? [],
      teams: s?.teams ?? [],
      participants: [],
      members: [],
      question,
      round,
      achievements: s?.achievements ?? [],
      questions: s?.questions ?? [],
      music: s?.music ?? (null as any),
    };
  }, [state]);

  const { earLabel } = useTvAudio(data, localNow);

  if (!state?.room)
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-4 p-8 text-center">
        <Bunu size={160} />
        <div className="title-stroke text-4xl">Pantalla local</div>
        <p className="text-cream/80">Crea la partida en el panel local (/local) de este mismo computador.</p>
      </div>
    );

  return (
    <>
      <TvScreen data={data} now={localNow} earLabel={earLabel} />
      {!unlocked && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-black/80">
          <Bunu size={160} mood="party" />
          <button
            className="btn-game text-2xl"
            onClick={async () => {
              await music.unlock();
              document.documentElement.requestFullscreen?.().catch(() => undefined);
            }}
          >
            <Volume2 /> Activar sonido <Maximize />
          </button>
        </div>
      )}
    </>
  );
}
