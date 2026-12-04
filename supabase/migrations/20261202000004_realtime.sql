-- =====================================================================
-- Migración 0004: Realtime
-- Las suscripciones postgres_changes respetan RLS: cada cliente solo
-- recibe cambios de las salas a las que pertenece.
-- =====================================================================
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['game_rooms','game_settings','game_rounds','teams','participants','team_members',
                           'game_questions','submissions','score_events','team_powerups','powerup_uses',
                           'final_bets','game_events','achievements','music_settings']
  loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
