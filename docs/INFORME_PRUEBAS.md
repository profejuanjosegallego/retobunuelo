# Informe de pruebas — 2 de diciembre de 2026

## Automatizadas (`npm test`): 51 de 51 pasan

| Archivo | Qué cubre |
|---|---|
| `sql-game.test.ts` (18) | Las migraciones reales sobre PGlite con roles `authenticated`/anon y `auth.uid()` simulado (ver detalle abajo). |
| `sql-content.test.ts` (6) | Carga e idempotencia del seed; pregunta del banco presentada con clave oculta; las escenas de memoria solo las leen la TV y el presentador (RLS de `game_question_tv`); un jugador no puede presentar preguntas; desactivar preguntas. |
| `game.test.ts` (17) | Espejo de puntuación; plan de dificultad; cada ronda encuentra preguntas sin repetir; filtro de "¿quién del equipo?" en modo individual; final experta; generadores deterministas cuya media pública nunca contiene la respuesta (600 combinaciones); filtro de apodos; melodías en la escala y que terminan en la tónica. |
| `bank.test.ts` (7) | Mínimos por categoría; IDs únicos; campos completos; una sola respuesta correcta y sin opciones repetidas; sin enunciados duplicados; mezcla de dificultad; palabras secretas aptas; práctica separada. |
| `local.test.ts` (3) | Motor sin internet: pregunta completa con buñuelo dorado (2000), revelar dos veces no suma doble, apuesta final ±, aproximación. |

`sql-game.test.ts` comprueba:
- Un usuario anónimo no crea salas.
- Unirse a una sala; apodos repetidos u ofensivos rechazados.
- Claves invisibles para jugadores y TV; salas aisladas.
- Puntuación en el servidor con bono, idempotencia y bloqueo de trampas.
- Modo sin bono; solo el capitán responde en equipos.
- Comodines, eventos dorado y lluvia, aproximación, texto con tildes, conocimiento mutuo, reflejos.
- Apuesta final oculta y con tope del 50 %; logros.
- Pausa y reanudación, conflicto de versión, reparto multigeneracional.

Otras verificaciones:
- `tsc -b --noEmit` sin errores.
- `npm run build` y `npm run build:offline` compilan.
- Se comprobó con grep que la build pública **no** contiene el banco y que la build offline sí.

## Manuales en Chrome (build offline servida en localhost:4173)
- Inicio: animación, menú y botones. Sin errores en la consola.
- Práctica: reto de secuencia completo (memorizar → responder → resultado).
- Modo sin internet con panel y TV en dos pestañas:
  - creación de la partida, registro de 2 equipos e inicio de ronda;
  - pregunta del banco sincronizada en la TV;
  - abrir, marcar, cerrar y revelar: TV con ✓ y explicación, +1000 y racha 1 verificados en el estado;
  - clasificación;
  - minijuego de memoria: la TV muestra la escena, el piloto abre y cierra solo, y la música suena.

Errores encontrados y corregidos:
1. Excepción de Tone.js por notas repetidas en el mismo instante: se añadió `guard()` a todos los sintetizadores.
2. En memoria, la TV mostraba la pregunta durante el tiempo de memorizar: ahora dice "¡Memoricen todo lo que vean!".
3. "de el regalo" → "del regalo"; "aparecía los guantes" → "aparecían".
4. El tablero de memoria empujaba las opciones fuera de la pantalla: se reduce en la fase de respuesta.

## Pendiente (requiere el proyecto Supabase)
- **No probado todavía**: el flujo en línea en navegador real (presentador + TV + 4 jugadores en pestañas de Chrome), Realtime, reconexión y autenticación anónima. El SQL está probado en PGlite, pero falta la prueba de extremo a extremo contra Supabase.
- Prueba en celulares físicos (táctil, pantalla bloqueada, red móvil).
