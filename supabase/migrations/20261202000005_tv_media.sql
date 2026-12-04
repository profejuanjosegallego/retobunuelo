-- =====================================================================
-- Migración 0005: contenido visible solo en la TV
-- Escenas de memoria, secuencias de colores y clips de audio delatan la
-- respuesta si se leen desde la red. Por eso viven en una tabla que solo
-- pueden leer el presentador y las pantallas registradas como TV.
-- =====================================================================

create table if not exists public.game_question_tv (
  game_question_id  uuid primary key references public.game_questions(id) on delete cascade,
  room_id           uuid not null references public.game_rooms(id) on delete cascade,
  media             jsonb not null default '{}'::jsonb
);
create index if not exists game_question_tv_room_idx on public.game_question_tv(room_id);

create or replace function public.is_room_tv(p_room uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.participants p
                 where p.room_id = p_room and p.user_id = auth.uid() and p.role = 'tv');
$$;

alter table public.game_question_tv enable row level security;
drop policy if exists tv_media_view on public.game_question_tv;
create policy tv_media_view on public.game_question_tv for select to authenticated
  using (public.is_room_host(room_id) or public.is_room_tv(room_id));
revoke all on public.game_question_tv from anon;
revoke insert, update, delete on public.game_question_tv from authenticated;
grant select on public.game_question_tv to authenticated;
grant execute on function public.is_room_tv(uuid) to authenticated;

-- Envoltura: host_present_question acepta p_custom->'tv_media'.
create or replace function public.host_present_question_tv(
  p_room uuid, p_custom jsonb, p_overrides jsonb default '{}'::jsonb
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  v_id := public.host_present_question(p_room, null, p_custom - 'tv_media', p_overrides);
  if p_custom ? 'tv_media' then
    insert into public.game_question_tv (game_question_id, room_id, media)
    values (v_id, p_room, p_custom->'tv_media')
    on conflict (game_question_id) do update set media = excluded.media;
  end if;
  return v_id;
end $$;
grant execute on function public.host_present_question_tv(uuid, jsonb, jsonb) to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_question_tv') then
    alter publication supabase_realtime add table public.game_question_tv;
  end if;
end $$;
