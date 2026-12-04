# Instructivo para la noche: La Batalla del Buñuelo

Guía corta para el viernes. Reemplaza `TU-SITIO` por la dirección de Vercel.

## Qué llevar
- Un computador con cargador, conectado a la TV por HDMI.
- Parlantes o el volumen de la TV alto.
- Tu celular, para entrar como presentador si quieres moverte.
- Internet estable. Si falla, usa el plan B del final.

## 1 hora antes
1. En el computador abre `https://TU-SITIO/host` e inicia sesión con tu correo.
2. Pulsa **Nueva partida**:
   - **Modo**: madres e hijas, parejas, amigos o aleatorio, según el grupo.
   - **Duración**: *Familiar (~60 min)* es la opción segura.
   - Lo demás déjalo como viene.
3. Pulsa **Abrir TV**. En la ventana que se abre:
   - lleva la ventana a la TV;
   - pulsa **Activar sonido**;
   - pulsa pantalla completa (F11).
4. Prueba con tu celular: escanea el QR y entra con un apodo. Si apareces en la TV, todo funciona.

## Cuando llegan los invitados
1. Diles: **«Escaneen el QR de la TV, pongan un apodo y elijan un avatar.»**
   - Sin QR: entran a `TU-SITIO` y escriben el código de 5 letras.
   - No se pide nombre real ni correo.
2. Cuando estén todos, en tu panel pulsa el **botón grande amarillo**. Siempre indica el siguiente paso.
3. Para los equipos usa **Repartir al azar** o **Mezclar generaciones**, en la pestaña *Equipos*.

## Durante el juego: solo un botón
El **botón amarillo** lleva toda la partida:

> Formar equipos → Empezar ronda → Abrir respuestas → Revelar → Clasificación → siguiente…

- Deja el **Piloto** en **ON**: abre y cierra las preguntas solo.
- Para leer la pregunta con calma, apaga el Piloto y avanza a mano.
- El panel muestra la respuesta correcta. Tápala con el **ojo** si alguien mira tu pantalla.
- **Pausa** detiene el reloj. **+10 s** da más tiempo.
- Si una respuesta escrita está bien pero mal deletreada, pulsa **Dar por buena**.

### Qué hacen los jugadores en el celular
- Ven la pregunta en la TV y responden tocando en el celular.
- Responde **el capitán** de cada equipo; los demás ven la respuesta de su equipo.
- Responder rápido da bono de puntos.

### Momentos especiales
- **Retos fuera del celular**: la TV dice quién actúa. Si hay palabra secreta, aparece solo en el celular de esa persona. Tú calificas con +300, +600 o +1000.
- **Eventos sorpresa**: el panel a veces sugiere uno. Lánzalo desde la pestaña *Eventos*.
- **Final**: cada equipo apuesta en secreto hasta la mitad de sus puntos y luego viene la pregunta difícil.

## Si algo falla
| Problema | Qué hacer |
|---|---|
| Un celular se desconectó | Que vuelva a abrir el enlace. Conserva apodo y equipo. |
| El capitán se fue | Otro integrante pulsa **Ser capitán**; el botón aparece a los 40 s. |
| La TV se congeló | Recarga la página (F5). El juego sigue donde iba. |
| No suena | En la TV pulsa **Activar sonido** y revisa el volumen del computador. |
| Hay que corregir puntos | Usa la pestaña **Puntos** y escribe un motivo. |
| Se cayó internet | Plan B (abajo). |

## Plan B sin internet
Déjalo listo antes de la fiesta:

1. En la carpeta del proyecto ejecuta `npm install` y luego `npm run local`.
2. Abre `http://localhost:4173/local` y pulsa **Abrir pantalla TV**.
3. En este modo no se usan celulares: los equipos responden en voz alta o en papel y tú marcas ✓ o ✗.
4. Para seguir una partida que iba en línea, crea los mismos equipos y carga sus puntos en **Equipos y puntos**.
