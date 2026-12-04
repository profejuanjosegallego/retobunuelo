# CLAUDE.md

Juego de fiesta en React 19 + Vite + TypeScript + Tailwind v4, con Supabase (Postgres, Realtime y Auth). Toda la interfaz está en español de Colombia.

## Comandos
- `npm test`: Vitest. Prueba la lógica del juego y todo el SQL de `supabase/migrations` sobre PGlite (Postgres en memoria).
- `npx tsc -b --noEmit`: typecheck.
- `npm run build` / `npm run build:offline`.
- `npm run seed` después de editar `src/content/**`. Luego ejecuta `npm test`, porque `bank.test.ts` valida la distribución y los campos.

## Reglas que no se rompen
- **La lógica de puntos vive en el servidor**: `host_reveal_question` en `20261202000003_game_rpc.sql`. `src/game/scoring.ts` es un espejo para el modo local y la práctica: si cambias uno, cambia el otro y sus pruebas.
- **Las respuestas nunca van al navegador de los jugadores antes de revelar**:
  - las claves están en `game_question_keys` (solo las lee el presentador);
  - la media que revela la respuesta está en `game_question_tv` (solo TV y presentador), y los generadores la ponen en `tv_media`;
  - el banco está en `questions` (solo presentadores);
  - la build pública usa `bank-stub.ts` mediante el alias `@bank`.
- Los clientes no escriben tablas directamente: todo pasa por RPC `security definer` que validan rol, fase y tiempo.
- Toda suma de puntos crea un registro idempotente en `score_events`.
- Nada de datos personales de menores: solo apodo y avatar predefinido.
- No uses audio, imágenes ni logos con derechos de autor.
- No despliegues sin autorización del dueño.
- No uses nunca la service_role en el cliente.

## Mapa
- `src/game/`: tipos, rondas y presets, eventos, generadores procedurales, selector y puntuación.
- `src/online/`: `api.ts` (envoltorio de las RPC) y `useRoom.ts` (estado en tiempo real con resincronización).
- `src/pages/`: Home, Host, HostRoom, Tv, Play, Practice, LocalHost y LocalTv.
- `src/views/`: TvScreen (compartida por la TV en línea y la local) y useTvAudio.
- `src/audio/`: MusicEngine (Tone.js), tracks y theory.
- `src/local/localGame.ts`: motor sin internet (zustand + BroadcastChannel).
- `src/content/bank/`: banco fuente; `practice.ts` es el banco de práctica.
- `tests/unit/`: pruebas.
