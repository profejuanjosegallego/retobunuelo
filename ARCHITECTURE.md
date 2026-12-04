# Arquitectura

```
 Celulares (/play)        TV (/tv)                 Presentador (/host)
   │ RPC submit_answer       │ solo lectura + música    │ RPC host_* (cuenta con correo)
   ▼                         ▼                          ▼
 ┌──────────────────────────── Supabase ────────────────────────────┐
 │ Auth: anónima (jugadores y TV) · correo/contraseña (presentador)  │
 │ Postgres + RLS: lectura filtrada por sala; escritura solo vía RPC │
 │ Realtime: postgres_changes por tabla + broadcast (sugerencias)    │
 └───────────────────────────────────────────────────────────────────┘
```

## Máquina de estados

`LOBBY → TEAM_SELECTION → ROUND_INTRO → QUESTION_PREVIEW → QUESTION_ACTIVE → QUESTION_CLOSED → ANSWER_REVEAL → LEADERBOARD (→ SPECIAL_EVENT) → … → ROUND_COMPLETE → … → FINAL_BET → (pregunta final, desempate) → GAME_OVER`

- La fase vive en `game_rooms.phase`. Cada cambio incrementa `version`. `host_set_phase(p_expected_version)` rechaza cambios con una versión vieja (`VERSION_CONFLICT`), así dos pestañas del presentador no se pisan.
- Los temporizadores usan marcas de tiempo del servidor: `phase_deadline` y `closes_at`. Los clientes corrigen su reloj con la RPC `server_time`.
- La pausa guarda `paused_remaining_ms` y acumula `paused_ms`.
- El servidor acepta respuestas hasta 1,5 s después del cierre, para compensar la latencia.
- El piloto automático del panel abre la pregunta tras el tiempo de memorizar y la cierra al acabarse el tiempo o cuando todos respondieron.

## Seguridad

| Dato | Quién lo lee |
|---|---|
| `game_questions` (enunciado, opciones barajadas, media pública) | miembros de la sala |
| `game_question_keys` (respuesta, explicación, fuente) | solo el presentador de la sala |
| `game_question_tv` (escenas de memoria, secuencias, audio) | presentador y TV |
| `questions` / `question_options` (banco) | solo presentadores |
| `final_bets` | el propio equipo; todos después de revelar |
| `submissions` de conocimiento mutuo | el autor; todos después de revelar |

- Al revelar, el servidor copia la explicación y la respuesta en `game_questions.reveal`.
- El ID de opción se asigna después de barajar, así la letra no revela nada.
- La build pública no incluye el banco.

## Puntuación (servidor)

Base 1000 y bono de velocidad de hasta 500, que se puede desactivar. Por tipo de pregunta:

| Tipo | Regla |
|---|---|
| Aproximación | 1000 / 600 / 300, y +500 si es exacta |
| Reflejos | por niveles de tiempo, promediados por equipo |
| Conocimiento mutuo | proporcional a las coincidencias |
| Mayoría | 1000 a quien coincide con la mayoría |

Racha: +250 cada 3 aciertos seguidos.

Eventos:
- Buñuelo dorado: ×2
- Lluvia: +500
- Revancha: ×2 a la mitad baja de la tabla
- Racha: +750
- Duelo: +1000
- Contra el líder: +500 a quien lo supere, o +1000 al líder si nadie lo supera
- Natilla: +15 s
- Grinch: quita 2 opciones
- Milagro: permite corregir una respuesta
- Regalo
- Cambio generacional

Comodines: mitad, doble y tiempo. El multiplicador total está topado en ×4.

Apuesta final: hasta el 50 % de los puntos; se suma o se resta. Desempate: aproximación, +100 al más cercano.

`score_events.idempotency_key` impide sumar dos veces.

## Tiempo real y recuperación

`useRoom` hace lo siguiente:
- Carga todo y se suscribe a cada tabla filtrada por sala.
- Agrupa las recargas en ráfagas.
- Al reconectar, al volver a la pestaña o al recuperar internet, recarga el estado completo.
- Consulta cada 20 s como red de seguridad.

Los jugadores reconectan con la misma sesión anónima, guardada en localStorage, y conservan su equipo. Si el capitán se cae, otro integrante puede tomar la capitanía tras 40 s.

## Música

`MusicEngine` crea con Tone.js un bus principal con limitador y dos sub-buses (música y efectos).

- Siete pistas: navidad, parranda, kpop, arcade, misterio, final y victoria.
- Cada pista tiene capas por intensidad de 0 a 3, una capa de tensión para los últimos 5 s y fundidos al cambiar de pista.
- Las melodías siguen la estructura A A' B A y resuelven en la tónica. Se generan con una semilla, así que son reproducibles.
- La TV elige la pista según la fase y la ronda. El presentador puede forzarla, cambiar volúmenes o enviar *cues* (repetir audio o efectos).
- El panel tiene un botón para activar el audio, como exigen los navegadores.

## Modo sin internet

`src/local/localGame.ts` replica las fases y la puntuación en el navegador. Guarda el estado en localStorage y lo transmite a `/local/tv` con BroadcastChannel; la TV recibe el estado sin claves. El presentador marca los aciertos. Ver [docs/CONTINGENCIA.md](docs/CONTINGENCIA.md).
