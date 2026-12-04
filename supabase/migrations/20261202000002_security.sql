-- =====================================================================
-- Migración 0002: funciones auxiliares de seguridad y Row Level Security
-- Principio: TODAS las escrituras de juego pasan por funciones RPC
-- (security definer) que validan pertenencia, fase y tiempos.
-- Los clientes solo tienen SELECT, filtrado por sala.
-- =====================================================================

create or replace function public.is_host() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.hosts h where h.id = auth.uid());
$$;

create or replace function public.is_room_host(p_room uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.game_rooms r where r.id = p_room and r.host_id = auth.uid());
$$;

create or replace function public.is_room_member(p_room uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.participants p where p.room_id = p_room and p.user_id = auth.uid());
$$;

create or replace function public.can_view_room(p_room uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_room_host(p_room) or public.is_room_member(p_room);
$$;

create or replace function public.my_participant_id(p_room uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select p.id from public.participants p where p.room_id = p_room and p.user_id = auth.uid() limit 1;
$$;

create or replace function public.my_team_id(p_room uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select tm.team_id from public.team_members tm
  join public.participants p on p.id = tm.participant_id
  where p.room_id = p_room and p.user_id = auth.uid() limit 1;
$$;

-- ---------------------------------------------------------------------
-- Activar RLS en todas las tablas
-- ---------------------------------------------------------------------
alter table public.hosts               enable row level security;
alter table public.game_rooms          enable row level security;
alter table public.game_settings       enable row level security;
alter table public.game_rounds         enable row level security;
alter table public.teams               enable row level security;
alter table public.participants        enable row level security;
alter table public.team_members        enable row level security;
alter table public.categories          enable row level security;
alter table public.questions           enable row level security;
alter table public.question_options    enable row level security;
alter table public.game_questions      enable row level security;
alter table public.game_question_keys  enable row level security;
alter table public.submissions         enable row level security;
alter table public.score_events        enable row level security;
alter table public.powerups            enable row level security;
alter table public.team_powerups       enable row level security;
alter table public.powerup_uses        enable row level security;
alter table public.final_bets          enable row level security;
alter table public.game_events         enable row level security;
alter table public.achievements        enable row level security;
alter table public.music_settings      enable row level security;

-- ---------------------------------------------------------------------
-- Políticas de lectura
-- ---------------------------------------------------------------------
drop policy if exists hosts_self on public.hosts;
create policy hosts_self on public.hosts for select to authenticated using (id = auth.uid());

drop policy if exists rooms_view on public.game_rooms;
create policy rooms_view on public.game_rooms for select to authenticated using (public.can_view_room(id));

do $$
declare t text;
begin
  foreach t in array array['game_settings','game_rounds','teams','participants','team_members',
                           'game_questions','score_events','team_powerups','game_events',
                           'achievements','music_settings']
  loop
    execute format('drop policy if exists %I on public.%I', t || '_view', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.can_view_room(room_id))', t || '_view', t);
  end loop;
end $$;

drop policy if exists categories_read on public.categories;
create policy categories_read on public.categories for select to authenticated using (true);
drop policy if exists powerups_read on public.powerups;
create policy powerups_read on public.powerups for select to authenticated using (true);

-- Banco de preguntas: solo presentadores (contiene respuestas correctas).
drop policy if exists questions_host_read on public.questions;
create policy questions_host_read on public.questions for select to authenticated using (public.is_host());
drop policy if exists questions_host_write on public.questions;
create policy questions_host_write on public.questions for update to authenticated using (public.is_host()) with check (public.is_host());
drop policy if exists options_host_read on public.question_options;
create policy options_host_read on public.question_options for select to authenticated using (public.is_host());

-- Claves de respuesta: solo el presentador de la sala.
drop policy if exists keys_host on public.game_question_keys;
create policy keys_host on public.game_question_keys for select to authenticated using (public.is_room_host(room_id));

-- Respuestas: el presentador ve todo; cada jugador ve las suyas y las de equipo
-- (las de alcance individual —conocimiento mutuo— no se comparten antes de revelar).
drop policy if exists submissions_view on public.submissions;
create policy submissions_view on public.submissions for select to authenticated using (
  public.is_room_host(room_id)
  or participant_id = public.my_participant_id(room_id)
  or (team_scope and team_id = public.my_team_id(room_id))
);

drop policy if exists powerup_uses_view on public.powerup_uses;
create policy powerup_uses_view on public.powerup_uses for select to authenticated using (
  public.is_room_host(room_id) or team_id = public.my_team_id(room_id)
);

-- Apuestas: ocultas hasta la revelación final.
drop policy if exists final_bets_view on public.final_bets;
create policy final_bets_view on public.final_bets for select to authenticated using (
  public.is_room_host(room_id) or team_id = public.my_team_id(room_id) or revealed
);

-- ---------------------------------------------------------------------
-- Privilegios: nada para el rol anon (sin sesión). Lectura para authenticated.
-- Las escrituras se hacen solo con funciones RPC.
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke insert, update, delete, truncate on all tables in schema public from authenticated;
grant select on all tables in schema public to authenticated;
grant update on public.questions to authenticated;
