// Director musical de la TV: traduce el estado del juego en música adaptativa.
import { useEffect, useRef, useState } from 'react';
import { music } from '../audio/MusicEngine';
import { roundDef } from '../game/rounds';
import type { GameEventRow, MusicRow, TrackId } from '../game/types';
import type { TvData } from './TvScreen';
import { serverNow } from '../lib/clock';

/**
 * `phone`: modo celular. El volumen lo controla cada jugador (no el presentador) y el audio del
 * oído musical no suena, para que no se adelante ni se cruce con el del televisor.
 */
export function useTvAudio(
  data: TvData & { music?: MusicRow | null; events?: GameEventRow[] },
  now: () => number = serverNow,
  opts: { phone?: boolean } = {},
) {
  const phone = !!opts.phone;
  const { room, question, round } = data;
  const phase = room?.phase;
  const [earLabel, setEarLabel] = useState<string | null>(null);
  const lastLeader = useRef<string | null>(null);
  const lastPhase = useRef<string | null>(null);
  const seenEvents = useRef<Set<string>>(new Set());
  const lastCue = useRef<string | null>(null);
  const earPlayed = useRef<string | null>(null);
  const playersCount = useRef(0);

  // Pista e intensidad según fase y ronda.
  useEffect(() => {
    if (!phase) return;
    const rd = roundDef(round?.round_key);
    const override = data.music?.track ?? null;
    let track: TrackId = rd.track;
    let intensity = 1;
    switch (phase) {
      case 'LOBBY':
      case 'TEAM_SELECTION':
        track = 'navidad';
        intensity = 1;
        break;
      case 'ROUND_INTRO':
        intensity = 3;
        break;
      case 'QUESTION_PREVIEW':
        intensity = 1;
        break;
      case 'QUESTION_ACTIVE':
        intensity = 2;
        break;
      case 'QUESTION_CLOSED':
      case 'ANSWER_REVEAL':
        intensity = 1;
        break;
      case 'LEADERBOARD':
      case 'ROUND_COMPLETE':
        intensity = 2;
        break;
      case 'SPECIAL_EVENT':
        intensity = 3;
        break;
      case 'FINAL_BET':
        track = 'final';
        intensity = 1;
        break;
      case 'GAME_OVER':
        track = 'victoria';
        intensity = 3;
        break;
    }
    if (question?.special === 'final' && phase.startsWith('QUESTION')) {
      track = 'final';
      intensity = phase === 'QUESTION_ACTIVE' ? 3 : 2;
    }
    if (override && phase !== 'GAME_OVER') track = override;
    if (data.music && phase !== 'ROUND_INTRO' && phase !== 'GAME_OVER') intensity = Math.max(0, Math.min(3, intensity + (data.music.intensity - 1)));
    music.play(track, intensity);
    if (phase !== 'QUESTION_ACTIVE') music.setTension(false);

    if (lastPhase.current !== phase) {
      if (phase === 'ROUND_INTRO') music.sfx('whoosh');
      if (phase === 'ANSWER_REVEAL') {
        music.sfx('reveal');
        const anyCorrect = question?.reveal?.results?.some((r) => r.correct);
        window.setTimeout(() => music.sfx(anyCorrect ? 'correct' : 'wrong'), 950);
      }
      if (phase === 'QUESTION_CLOSED') music.sfx('buzzer');
      if (phase === 'QUESTION_ACTIVE') music.sfx('go');
      if (phase === 'SPECIAL_EVENT') music.sfx('event');
      if (phase === 'GAME_OVER') window.setTimeout(() => music.sfx('victory'), 3700);
      lastPhase.current = phase;
    }
  }, [phase, round?.round_key, question?.id, question?.special, question?.reveal, data.music?.track, data.music?.intensity]); // eslint-disable-line react-hooks/exhaustive-deps

  // Volumen y silencio controlados desde el panel del presentador.
  useEffect(() => {
    if (!data.music || phone) return;
    music.setVolumes({ master: data.music.master_volume, music: data.music.music_volume, sfx: data.music.sfx_volume, muted: data.music.muted });
  }, [data.music?.master_volume, data.music?.music_volume, data.music?.sfx_volume, data.music?.muted]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tensión y tic-tac de los últimos cinco segundos.
  useEffect(() => {
    if (phase !== 'QUESTION_ACTIVE' || !room?.phase_deadline || room.paused) return;
    let lastSec = -1;
    const id = window.setInterval(() => {
      const ms = new Date(room.phase_deadline!).getTime() - now();
      const sec = Math.ceil(ms / 1000);
      if (ms <= 5000 && ms > 0) {
        music.setTension(true);
        if (sec !== lastSec) {
          music.sfx(sec <= 3 ? 'tickUrgent' : 'tick');
          lastSec = sec;
        }
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [phase, room?.phase_deadline, room?.paused, now]);

  // Oído musical: suena al presentar la pregunta.
  useEffect(() => {
    const ear = question?.media?.ear;
    if (!ear || !question || phone) return;
    if (phase !== 'QUESTION_PREVIEW') return;
    if (earPlayed.current === question.id) return;
    earPlayed.current = question.id;
    music.playEar(ear, (_i, label) => setEarLabel(_i < 0 ? null : (label ?? 'Escuchen…')));
  }, [question?.id, phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // Comandos manuales (repetir audio, efectos) enviados por el presentador.
  useEffect(() => {
    const cue = data.music?.cue;
    if (!cue || cue.id === lastCue.current) return;
    const first = lastCue.current === null;
    lastCue.current = cue.id;
    if (first) return; // no reproducir comandos viejos al cargar
    if (cue.action === 'replay_ear' && question?.media?.ear && !phone) {
      music.playEar(question.media.ear, (_i, label) => setEarLabel(_i < 0 ? null : (label ?? 'Escuchen…')));
    } else if (cue.action === 'sfx' && typeof cue.name === 'string') {
      music.sfx(cue.name as any);
    }
  }, [data.music?.cue]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cambio de líder: fanfarria.
  useEffect(() => {
    if (phase !== 'LEADERBOARD' && phase !== 'ANSWER_REVEAL') return;
    const sorted = [...data.teams].sort((a, b) => b.score - a.score);
    const leader = sorted[0] && sorted[0].score > 0 && (!sorted[1] || sorted[0].score > sorted[1].score) ? sorted[0].id : null;
    if (leader && lastLeader.current && leader !== lastLeader.current && phase === 'LEADERBOARD') music.sfx('leader');
    if (leader) lastLeader.current = leader;
  }, [phase, data.teams]);

  // Entradas a la sala, comodines y rachas.
  useEffect(() => {
    if (data.participants.length > playersCount.current && playersCount.current > 0) music.sfx('join');
    playersCount.current = data.participants.length;
  }, [data.participants.length]);
  useEffect(() => {
    const evs = data.events ?? [];
    const fresh = evs.filter((e) => !seenEvents.current.has(e.id));
    const initial = seenEvents.current.size === 0;
    fresh.forEach((e) => seenEvents.current.add(e.id));
    if (initial) return;
    if (fresh.some((e) => e.type === 'powerup')) music.sfx('powerup');
    if (fresh.some((e) => e.type === 'event' && e.payload?.applied)) music.sfx('event');
  }, [data.events]);

  return { earLabel };
}
