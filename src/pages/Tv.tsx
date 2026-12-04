import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Maximize, Volume2 } from 'lucide-react';
import { ensureAnonSession, onlineConfigured, siteUrl } from '../lib/supabase';
import { api, friendly } from '../online/api';
import { useRoom } from '../online/useRoom';
import { TvScreen } from '../views/TvScreen';
import { useTvAudio } from '../views/useTvAudio';
import { music } from '../audio/MusicEngine';
import { Bunu } from '../ui/brand';
import { ConnBadge } from '../ui/widgets';
import { Loading } from '../App';
import { OfflineNotice } from './Play';

export default function Tv() {
  const { roomCode = '' } = useParams();
  const [roomId, setRoomId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!onlineConfigured) return;
    (async () => {
      try {
        await ensureAnonSession();
        setRoomId(await api.joinTv(roomCode));
      } catch (e) {
        setErr(friendly(e));
      }
    })();
  }, [roomCode]);

  if (!onlineConfigured) return <OfflineNotice />;
  if (err)
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-4 p-8 text-center">
        <Bunu mood="sad" size={140} />
        <div className="font-display text-3xl">{err}</div>
      </div>
    );
  if (!roomId) return <Loading text="Encendiendo la pantalla…" />;
  return <TvLive roomId={roomId} code={roomCode.toUpperCase()} />;
}

function TvLive({ roomId, code }: { roomId: string; code: string }) {
  const room = useRoom(roomId, 'tv');
  const { earLabel } = useTvAudio(room);
  const [unlocked, setUnlocked] = useState(music.unlocked);
  useEffect(() => music.subscribe((s) => setUnlocked(s.unlocked)), []);
  useEffect(() => music.preload(), []);
  if (!room.room) return <Loading text="Cargando la sala…" />;
  const joinUrl = `${siteUrl()}/play/${code}`;

  const start = async () => {
    await music.unlock();
    try {
      await document.documentElement.requestFullscreen?.();
    } catch {
      /* el navegador puede negarlo */
    }
  };

  return (
    <>
      <TvScreen data={room} joinUrl={joinUrl} earLabel={earLabel} />
      {!unlocked && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-black/80">
          <Bunu size={180} mood="party" />
          <div className="title-stroke text-5xl">Pantalla del televisor</div>
          <p className="max-w-lg text-center text-cream/80">Esta pantalla reproduce la música y los efectos. En los celulares el sonido es opcional (botón 🔊).</p>
          <button className="btn-game text-2xl" onClick={start}>
            <Volume2 /> Activar sonido <Maximize />
          </button>
        </div>
      )}
      <div className="fixed left-3 top-3 z-50 opacity-60 hover:opacity-100">
        <ConnBadge conn={room.conn} />
      </div>
    </>
  );
}
