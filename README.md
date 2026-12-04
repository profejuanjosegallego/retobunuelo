# La Batalla del Buñuelo 🎄

Juego de fiesta navideño para la familia (Medellín, 4 de diciembre de 2026). Una TV muestra el juego y suena la música; cada persona responde desde su celular; el presentador lo controla todo desde un panel.

- **TV** (`/tv/CODIGO`): pantalla 16:9 con música procedural original.
- **Jugadores** (`/play/CODIGO`): celulares, sin música, solo apodo y avatar.
- **Presentador** (`/host`): crea la partida, avanza las fases, eventos, puntos, música y banco.
- **Práctica** (`/practice`) y **modo sin internet** (`/local` + `/local/tv`).

## Requisitos

- Node 20+ (probado con Node 22.14) y npm.
- Un proyecto de Supabase (gratis) para jugar en línea. El modo sin internet no lo necesita.

## Puesta en marcha

```bash
npm install
cp .env.example .env.local      # pon VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY (nunca la service_role)
npm run dev                     # http://localhost:5173
```

Base de datos: aplica `supabase/migrations/*.sql` en orden y después `supabase/seed.sql`. Activa el inicio de sesión anónimo. Los pasos están en [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md).

## Scripts

| Script | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Typecheck y build pública (sin banco de respuestas) en `dist/` |
| `npm run build:offline` | Build de contingencia con el banco incluido, en `dist-offline/` |
| `npm run local` | Compila y sirve el modo sin internet en `http://localhost:4173/local` |
| `npm test` | Pruebas unitarias y de base de datos (PGlite) |
| `npm run seed` | Regenera `supabase/seed.sql` desde `src/content` |

## Documentación

- [ARCHITECTURE.md](ARCHITECTURE.md): arquitectura, seguridad y flujo de datos.
- [CLAUDE.md](CLAUDE.md): guía rápida para agentes y desarrolladores.
- [docs/MANUAL_PRESENTADOR.md](docs/MANUAL_PRESENTADOR.md): cómo conducir la noche.
- [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md): Supabase y Vercel paso a paso.
- [docs/CONTINGENCIA.md](docs/CONTINGENCIA.md): qué hacer si falla internet.
- [docs/INFORME_PRUEBAS.md](docs/INFORME_PRUEBAS.md): qué se probó y qué falta.
- [docs/CHECKLIST.md](docs/CHECKLIST.md): estado de cada funcionalidad.

## Contenido y privacidad

- Hay 555 ítems originales: 444 de trivia, 31 de aproximación, 40 de conocimiento mutuo y 40 retos. Además, 20 preguntas de práctica.
- Toda la música se compone en vivo con Tone.js. No hay audio, imágenes ni logos de terceros. KPop Demon Hunters aparece solo como referencia textual de trivia.
- No se piden correos, fotos, nombres completos, fechas de nacimiento ni ubicación a los jugadores. Hay un filtro básico de apodos.
- No hay anuncios, compras ni apuestas de dinero: los puntos no tienen valor económico.
