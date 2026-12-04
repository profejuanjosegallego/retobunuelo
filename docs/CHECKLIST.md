# Checklist de funcionalidades

Leyenda:
- ✅ implementado y probado
- 🟡 implementado y probado solo a nivel de servidor o unitario; falta la prueba de extremo a extremo con Supabase
- ⬜ pendiente

| Funcionalidad | Estado |
|---|---|
| Rutas `/`, `/host`, `/tv/:code`, `/play/:code`, `/practice`, `/local`, `/local/tv` | ✅ compilan; inicio, práctica y local probados en Chrome; 🟡 host, TV y play en línea |
| Máquina de 12 fases con control de versión | ✅ SQL; 🟡 UI en línea |
| 7 modos de participación y equipos de 1 a 4 (capitán, apodos, avatar, color, emblema) | 🟡 |
| 15 rondas, presets de duración y modo personalizado | ✅ selector y presets; 🟡 UI en línea |
| Puntuación en el servidor, idempotente y sin duplicados | ✅ |
| Bono de velocidad, modo sin bono, rachas, multiplicadores, puntos manuales, apuesta final, aproximación, desempate e historial | ✅ |
| 11 eventos sorpresa y 3 comodines | ✅ SQL (dorado, lluvia, mitad, doble); 🟡 resto |
| Logros al final | ✅ SQL |
| Respuestas invisibles antes de revelar (RLS, `tv_media`, banco fuera de la build pública) | ✅ |
| Generadores: memoria, secuencia, oído, ritmo, reflejos, el diferente | ✅ |
| MusicEngine: 7 pistas, intensidad, tensión, efectos, volúmenes, activar audio | ✅ en la TV local (Chrome) |
| Banco: ≥400 preguntas + 40 retos + 40 mutuas + 30 aproximación | ✅ (444 + 40 + 40 + 31) |
| Editar, desactivar e importar preguntas desde el panel | ✅ SQL (desactivar, upsert); 🟡 UI |
| Modo práctica | ✅ Chrome |
| Modo sin internet en un solo computador | ✅ Chrome + unitarias |
| Reconexión y recuperación de estado | 🟡 |
| Seguridad infantil: solo apodos y avatares, filtro de nombres, sin datos personales, sin compras | ✅ |
| Migraciones, seed y documentación | ✅ |
| Proyecto Supabase configurado | ⬜ falta que el dueño lo proporcione |
| Prueba en Chrome con presentador + TV + 4 jugadores | ⬜ depende de Supabase |
| Despliegue en Vercel | ⬜ lo hace el dueño (configuración lista) |
