import type { EventType, PowerupId } from './types';

export interface EventDef {
  type: EventType;
  title: string;
  description: string;
  when: 'next' | 'now' | 'both';
  color: string;
}

// Ningún evento elimina jugadores ni genera tiempos muertos.
export const EVENTS: EventDef[] = [
  { type: 'lluvia', title: 'Lluvia de buñuelos', description: '+500 puntos extra a quien acierte la siguiente pregunta.', when: 'next', color: '#f5b82e' },
  { type: 'natilla', title: 'Natilla congelada', description: '15 segundos adicionales para responder.', when: 'both', color: '#7dd3fc' },
  { type: 'grinch', title: 'El Grinch', description: 'Se roba dos opciones incorrectas.', when: 'both', color: '#22c55e' },
  { type: 'dorado', title: 'Buñuelo dorado', description: 'La siguiente pregunta vale el doble.', when: 'next', color: '#fbbf24' },
  { type: 'milagro', title: 'Milagro navideño', description: 'Se puede corregir la respuesta una vez antes del cierre.', when: 'both', color: '#e0e7ff' },
  { type: 'racha', title: 'Racha parrandera', description: 'Quien complete tres aciertos seguidos gana +750.', when: 'next', color: '#fb7185' },
  { type: 'revancha', title: 'Revancha', description: 'Los equipos de la mitad de abajo ganan el doble en la siguiente.', when: 'next', color: '#a78bfa' },
  { type: 'duelo', title: 'Duelo relámpago', description: 'Dos equipos parejos: el acierto más rápido gana +1000.', when: 'next', color: '#f97316' },
  { type: 'contra_lider', title: 'Todos contra el líder', description: 'Quien supere al primero gana +500. Si nadie lo logra, el líder gana +1000.', when: 'next', color: '#ef4444' },
  { type: 'regalo', title: 'Regalo misterioso', description: 'Un equipo de la parte baja recibe un beneficio sorpresa.', when: 'now', color: '#ec4899' },
  { type: 'cambio', title: 'Cambio generacional', description: 'La siguiente pregunta es de la otra generación.', when: 'next', color: '#38bdf8' },
];
export const EVENT_BY_TYPE = Object.fromEntries(EVENTS.map((e) => [e.type, e])) as Record<EventType, EventDef>;

export interface PowerupDef {
  id: PowerupId;
  title: string;
  description: string;
}
export const POWERUPS: PowerupDef[] = [
  { id: 'mitad', title: 'Grinch de bolsillo', description: 'Quita dos opciones incorrectas solo para tu equipo.' },
  { id: 'doble', title: 'Buñuelo doble', description: 'Duplica los puntos de esta pregunta.' },
  { id: 'tiempo', title: 'Natilla extra', description: '+10 segundos solo para tu equipo.' },
];
export const POWERUP_BY_ID = Object.fromEntries(POWERUPS.map((p) => [p.id, p])) as Record<PowerupId, PowerupDef>;

export const GIFT_LABEL: Record<string, string> = {
  puntos: '+500 puntos',
  mitad: 'un Grinch de bolsillo extra',
  doble: 'un Buñuelo doble extra',
  tiempo: 'una Natilla extra',
};
