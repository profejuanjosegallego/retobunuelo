# Despliegue (Supabase + Vercel)

> Nada se despliega automáticamente. Estos pasos los ejecuta el dueño del proyecto.

## 1. Supabase
1. Usa el proyecto Supabase destinado al juego. No reutilices tablas de otros proyectos.
2. **SQL Editor** → ejecuta, en orden:
   - `supabase/migrations/20261202000001_schema.sql`
   - `…000002_security.sql`
   - `…000003_game_rpc.sql`
   - `…000004_realtime.sql`
   - `…000005_tv_media.sql`
   - `supabase/seed.sql` (575 preguntas; se puede volver a ejecutar sin duplicar)

   Con la CLI: `npx supabase link --project-ref <ref>`, luego `npx supabase db push` y por último ejecutar el seed.
3. **Authentication → Sign In / Providers**:
   - Activa **Allow anonymous sign-ins** (jugadores y TV).
   - Deja **Email** activo (presentador). Si quieres entrar sin confirmar el correo, desactiva "Confirm email" o confirma la cuenta desde el panel.
4. **Authentication → URL Configuration**: pon la URL de Vercel como *Site URL* y añádela en *Redirect URLs*.
5. **Database → Publications**: verifica que `supabase_realtime` incluya las tablas del juego (la migración 4 lo hace).
6. **Project Settings → API**: copia la *Project URL* y la clave **anon / publishable**. **Nunca** la `service_role`.
7. Crea la cuenta del presentador entrando a `/host` → "Crear cuenta". Toda cuenta con correo puede crear salas; las anónimas no.

## 2. Vercel
1. Importa el repositorio. Framework: Vite. Build: `npm run build`. Output: `dist`.
2. Variables de entorno:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_PUBLIC_SITE_URL` (la URL final, para el QR)
3. `vercel.json` ya incluye las reescrituras de la SPA y el caché.
4. Después del primer despliegue, actualiza la *Site URL* en Supabase si cambió.

## 3. Verificación rápida
- `/` carga.
- `/host` permite crear una cuenta y una partida.
- `/tv/CODIGO` muestra el QR.
- Un celular entra con el código.
- Se juega una pregunta completa.
