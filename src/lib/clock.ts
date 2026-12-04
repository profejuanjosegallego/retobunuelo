// Sincronización de reloj con el servidor: los temporizadores usan timestamps
// del servidor (phase_deadline), corregidos por el desfase de cada dispositivo.
import { onlineConfigured, supabase } from './supabase';

let offsetMs = 0;
let synced = false;

export async function syncClock(samples = 3) {
  if (!onlineConfigured) return 0;
  const results: { offset: number; rtt: number }[] = [];
  for (let i = 0; i < samples; i++) {
    const t0 = Date.now();
    const { data, error } = await supabase.rpc('server_time');
    const t1 = Date.now();
    if (error || !data) continue;
    const server = new Date(data as string).getTime();
    results.push({ offset: server - (t0 + t1) / 2, rtt: t1 - t0 });
  }
  if (results.length) {
    // La muestra con menor latencia es la más confiable.
    results.sort((a, b) => a.rtt - b.rtt);
    offsetMs = results[0].offset;
    synced = true;
  }
  return offsetMs;
}

export const serverNow = () => Date.now() + offsetMs;
export const isClockSynced = () => synced;
export function msUntil(iso: string | null | undefined) {
  if (!iso) return null;
  return new Date(iso).getTime() - serverNow();
}
