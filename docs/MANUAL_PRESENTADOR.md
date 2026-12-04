# Manual del presentador

## Antes de la fiesta (día anterior)
1. Entra a `/host`, inicia sesión con tu cuenta y crea una partida de prueba. Al abrir el panel, el banco se guarda solo en ese navegador para el modo sin internet.
2. Ensaya con dos celulares y la TV.
3. Ten el computador conectado a la corriente y la TV por HDMI. Sube el volumen del computador.
4. Prepara el plan B: deja `npm run local` funcionando en el computador (ver CONTINGENCIA.md).

## Crear la partida
`/host` → **Nueva partida**:
- **Título y modo**: individual, madres e hijas, parejas, amigos, aleatorio, multigeneracional o personalizado.
- **Duración**: exprés (~20 min), parranda (~45), familiar (~60), legendario (~90), infinito o personalizado.
- **Rondas**: activa o desactiva cada ronda y fija cuántas preguntas tiene.
- **Tiempo por pregunta, bono de velocidad, eventos sorpresa y mezcla de dificultad**.

## Durante la partida
- **Abrir TV**: abre `/tv/CODIGO` en el computador conectado a la TV. Pulsa *Activar sonido* y luego pantalla completa.
- Los jugadores escanean el QR o entran a la dirección con el código de 5 letras.
- **Botón principal (grande, amarillo)**: siempre muestra el siguiente paso (formar equipos, empezar ronda, abrir respuestas, revelar, clasificación…).
- **Piloto ON**: abre la pregunta tras la vista previa y la cierra al acabarse el tiempo o cuando todos respondieron. Apágalo si quieres llevar el ritmo a mano.
- **Respuesta**: el panel muestra la respuesta correcta. Ocúltala con el ojo si alguien mira tu pantalla.
- **Tiempo ±**: −5 / +5 / +10 / +15 s mientras la pregunta está abierta. **Pausa** congela el reloj.
- **Otra pregunta**: cambia la pregunta en vista previa si no te gusta.
- **Dar por buena**: en preguntas escritas, valida una respuesta correcta que no coincidió exactamente.

### Pestañas
- **Equipos**: crear equipos, repartir al azar o mezclando generaciones, nombrar capitán, quitar o expulsar personas. El punto verde indica que la persona está conectada.
- **Rondas**: saltar a cualquier ronda, agregar rondas, lanzar minijuegos (memoria, secuencia, oído, ritmo, buñuelo dorado, el diferente) o elegir una pregunta concreta del banco.
- **Eventos**: los 11 eventos sorpresa. A veces el panel sugiere uno en la clasificación.
- **Puntos**: sumar o restar con un motivo. Todo queda en la bitácora.
- **Música**: pista, intensidad, volúmenes, silenciar la TV y efectos de sonido.
- **Banco**: buscar, desactivar o activar preguntas, importar o editar en JSON, y descargar el banco.
- **Bitácora**: todos los movimientos de puntos.

### Rondas especiales
- **Fuera del celular (retos)**: el panel elige quién actúa. Si hay palabra secreta, aparece solo en el celular de esa persona. Califica con +300 / +600 / +1000.
- **¿Qué tanto nos conocemos?**: cada integrante responde por separado y ganan si coinciden. En modo individual se convierte en "¿qué respondió la mayoría?".
- **Final**: abre las apuestas. Cada equipo apuesta en secreto hasta el 50 % de sus puntos. Después viene la pregunta experta y, si hay empate, un desempate por aproximación.

## Si algo falla
- Un celular se desconectó: que vuelva a abrir el enlace; conserva su apodo y su equipo.
- El capitán se fue: otro integrante pulsa "Ser capitán" (disponible tras 40 s).
- La TV se quedó congelada: recarga la página; el estado se recupera solo.
- Se cayó internet: pasa al modo sin internet (CONTINGENCIA.md). Los puntajes se pueden copiar a mano con la pestaña Puntos.
