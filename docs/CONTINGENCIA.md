# Plan de contingencia (sin internet)

## Opción A: instalación local (recomendada; prepárala antes)
1. En el computador del evento, con internet, ejecuta en la carpeta del proyecto: `npm install`.
2. Ejecuta `npm run local`. Compila la versión con el banco incluido y la sirve en `http://localhost:4173`.
3. Abre `http://localhost:4173/local` (panel) y pulsa **Abrir pantalla TV**. Lleva esa ventana a la TV, pulsa *Activar sonido* y luego pantalla completa.
4. Funciona sin internet desde ese momento: no usa Supabase ni servicios externos.

## Opción B: sitio en línea guardado en el navegador
Si el presentador ya abrió `/host/...` con internet en ese navegador, el banco quedó guardado. Abre `/local` en ese mismo navegador. Si la página dice "solo práctica", usa la opción A.

## Cómo se juega en modo local
- Registra los equipos (nombre; el avatar y el color se cambian tocándolos).
- No hay celulares: el presentador lee la pregunta, los equipos responden en voz alta o en papel, y el presentador marca ✓ / ✗. En aproximación escribe la cifra de cada equipo; en la final, la apuesta de cada uno.
- Las rondas que dependen del celular (reflejos, conocimiento mutuo y Universo gamer con minijuegos táctiles) se omiten. Memoria, secuencia y oído musical sí funcionan en la TV.
- Eventos, puntos manuales, pausa, ±tiempo y música funcionan igual. El estado se guarda en el navegador: si se cierra la ventana, se recupera al volver a abrir `/local`.

## Pasar de en línea a local a mitad de la noche
Anota la clasificación actual (está en el panel). En modo local crea los mismos equipos y usa **Equipos y puntos** para cargar sus puntajes. Sigue desde la ronda en la que iban.
