import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** true si hay credenciales públicas configuradas para el modo en línea. */
export const onlineConfigured = Boolean(url && key && !url.includes('TU-PROYECTO'));

export const supabase: SupabaseClient = onlineConfigured
  ? createClient(url!, key!, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'bunuelo-auth' },
      realtime: { params: { eventsPerSecond: 20 } },
    })
  : (null as unknown as SupabaseClient);

/** Sesión anónima para jugadores y TV (sin correo ni datos personales). */
export async function ensureAnonSession() {
  if (!onlineConfigured) throw new Error('El modo en línea no está configurado.');
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session;
  const { data: d2, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  return d2.session!;
}

export function siteUrl() {
  const fromEnv = import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined;
  return (fromEnv && fromEnv.replace(/\/$/, '')) || `${window.location.origin}${import.meta.env.BASE_URL}`.replace(/\/$/, '');
}
