-- =====================================================================
-- Migración 0003: lógica de juego en el servidor (RPC security definer)
-- Toda puntuación se calcula aquí. El cliente nunca envía puntos.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Datos de referencia
-- ---------------------------------------------------------------------
insert into public.powerups (id, name, description, default_uses) values
  ('mitad',  'Grinch de bolsillo', 'Elimina dos opciones incorrectas solo para tu equipo.', 1),
  ('doble',  'Buñuelo doble',      'Duplica los puntos que gane tu equipo en esta pregunta.', 1),
  ('tiempo', 'Natilla extra',      'Diez segundos adicionales solo para tu equipo.', 1)
on conflict (id) do update set name = excluded.name, description = excluded.description, default_uses = excluded.default_uses;

insert into public.categories (id, name, description) values
  ('general',      'Cultura general',              'Ciencia, geografía, historia, animales, gastronomía y tecnología.'),
  ('ciencia',      'Ciencia y curiosidades',       'Datos científicos verificables.'),
  ('colombia',     'Colombia tiene talento',       'Cultura colombiana contemporánea.'),
  ('navidad',      'Navidad a la colombiana',      'Tradiciones decembrinas.'),
  ('nostalgia',    'Nostalgia',                    'Cultura de los 80, 90 y 2000.'),
  ('juvenil',      'Cultura juvenil',              'Internet, series, videojuegos y tendencias verificables.'),
  ('kpop',         'Guerreras K-pop',              'K-pop y KPop Demon Hunters.'),
  ('videojuegos',  'Universo gamer',               'Videojuegos clásicos y actuales.'),
  ('logica',       'Cerebros en llamas',           'Lógica, acertijos y razonamiento.'),
  ('peliculas',    'Películas, series y anime',    'Cine, televisión y animación.'),
  ('emoji',        'Emoji enigma',                 'Adivinanzas con pictogramas.'),
  ('aproximacion', 'El precio justo',              'Preguntas de aproximación numérica.'),
  ('mutuo',        '¿Qué tanto nos conocemos?',    'Coincidencias entre compañeros.'),
  ('retos',        'Fuera del celular',            'Retos presenciales calificados por el presentador.'),
  ('memoria',      'Memoria extrema',              'Retos generados dinámicamente.'),
  ('musica',       'Oído musical',                 'Retos sonoros generados por el motor musical.'),
  ('reflejos',     'Reflejos',                     'Minijuegos de velocidad.')
on conflict (id) do update set name = excluded.name, description = excluded.description;

-- ---------------------------------------------------------------------
-- Utilidades internas (no expuestas)
-- ---------------------------------------------------------------------
create or replace function public._norm(t text) returns text
language sql immutable as $$
  select regexp_replace(
           trim(regexp_replace(regexp_replace(
             translate(lower(coalesce(t, '')), 'áàäâãéèëêíìïîóòöôõúùüûñç', 'aaaaaeeeeiiiiooooouuuunc'),
             '[^a-z0-9 ]', ' ', 'g'), '\s+', ' ', 'g')),
           '^(el|la|los|las|un|una|the) ', '');
$$;

create or replace function public._name_ok(t text) returns boolean
language sql immutable as $$
  select not (
    translate(public._norm(t), '013457@$', 'oieastas')
    ~ '(put[ao]|mierd|maric|malparid|hijueput|gonorre|pirob|verga|pene|vagin|sexo|porn|nazi|hitler|idiot|estupid|imbecil|perra|zorra|fuck|shit|bitch|dick|cock|pussy|nigg|cono|pendej|cabron|culer|marihuan|cocain|violad|suicid)'
  );
$$;

create or replace function public._text_match(p_answer text, p_accepted jsonb) returns boolean
language plpgsql immutable as $$
declare a text; na text := public._norm(p_answer); nacc text;
begin
  if na = '' then return false; end if;
  for a in select jsonb_array_elements_text(coalesce(p_accepted, '[]'::jsonb)) loop
    nacc := public._norm(a);
    if nacc = '' then continue; end if;
    if na = nacc or replace(na, ' ', '') = replace(nacc, ' ', '') then return true; end if;
    if char_length(nacc) >= 4 and position(nacc in na) > 0 and char_length(na) <= char_length(nacc) + 14 then
      return true;
    end if;
  end loop;
  return false;
end $$;

create or replace function public._is_correct(p_kind text, p_key jsonb, p_answer jsonb) returns boolean
language plpgsql immutable as $$
begin
  if p_answer is null then return false; end if;
  if p_kind = 'mcq' then
    return coalesce(p_key->'correct', '[]'::jsonb) ? (p_answer->>'option');
  elsif p_kind = 'text' then
    return public._text_match(p_answer->>'text', p_key->'accepted');
  elsif p_kind = 'sequence' then
    return (p_answer->'seq') = (p_key->'seq');
  end if;
  return false;
end $$;

-- Puntos por niveles para reflejos: nunca se decide por pocos milisegundos.
create or replace function public._reflex_points(p_answer jsonb, p_key jsonb) returns integer
language plpgsql immutable as $$
declare ms integer := coalesce((p_answer->>'ms')::integer, 99999);
begin
  if coalesce((p_answer->>'false_start')::boolean, false) then return 0; end if;
  if coalesce(p_key->>'variant', 'golden') = 'oddone'
     and coalesce((p_answer->>'cell')::integer, -1) <> coalesce((p_key->>'cell')::integer, -2) then
    return 0;
  end if;
  if ms < 120 then return 0; end if;          -- anticipación imposible para un humano
  if ms <= 450 then return 1000; end if;
  if ms <= 700 then return 800; end if;
  if ms <= 1000 then return 600; end if;
  if ms <= 1500 then return 400; end if;
  if ms <= 3000 then return 200; end if;
  return 100;
end $$;

create or replace function public._log(p_room uuid, p_type text, p_payload jsonb default '{}'::jsonb) returns void
language sql security definer set search_path = public as $$
  insert into public.game_events (room_id, type, payload) values (p_room, p_type, coalesce(p_payload, '{}'::jsonb));
$$;

create or replace function public._room_for_host(p_room uuid) returns public.game_rooms
language plpgsql security definer set search_path = public as $$
declare r public.game_rooms;
begin
  select * into r from public.game_rooms where id = p_room for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if r.host_id is distinct from auth.uid() then raise exception 'NOT_HOST'; end if;
  return r;
end $$;

create or replace function public._me(p_room uuid) returns public.participants
language plpgsql security definer set search_path = public as $$
declare p public.participants;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into p from public.participants where room_id = p_room and user_id = auth.uid() and role = 'player';
  if not found then raise exception 'NOT_IN_ROOM'; end if;
  return p;
end $$;

create or replace function public._create_team(p_room uuid, p_name text, p_color text, p_avatar text, p_emblem text, p_solo boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_name text := trim(p_name); v_try integer := 1;
begin
  if char_length(v_name) < 2 or char_length(v_name) > 24 then raise exception 'BAD_TEAM_NAME'; end if;
  if not public._name_ok(v_name) then raise exception 'NAME_NOT_ALLOWED'; end if;
  -- Si el nombre existe, se agrega un sufijo numérico.
  while exists (select 1 from public.teams where room_id = p_room and lower(name) = lower(v_name)) loop
    v_try := v_try + 1;
    v_name := left(trim(p_name), 21) || ' ' || v_try;
  end loop;
  insert into public.teams (room_id, name, color, avatar, emblem, is_solo)
  values (p_room, v_name, coalesce(nullif(p_color, ''), '#f5b82e'), coalesce(nullif(p_avatar, ''), 'bunuelo'),
          coalesce(nullif(p_emblem, ''), 'star'), coalesce(p_solo, false))
  returning id into v_id;
  insert into public.team_powerups (team_id, room_id, powerup_id, uses_left)
  select v_id, p_room, pw.id, pw.default_uses from public.powerups pw;
  return v_id;
end $$;

create or replace function public._leave_team(p_participant uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_team uuid; v_was_captain boolean; v_solo boolean; v_next uuid;
begin
  delete from public.team_members where participant_id = p_participant
  returning team_id, is_captain into v_team, v_was_captain;
  if v_team is null then return; end if;
  select is_solo into v_solo from public.teams where id = v_team;
  if not exists (select 1 from public.team_members where team_id = v_team) then
    -- Equipos vacíos sin puntos desaparecen para no ensuciar la sala.
    delete from public.teams where id = v_team and score = 0 and (v_solo or true)
      and not exists (select 1 from public.score_events where team_id = v_team);
  elsif v_was_captain then
    select participant_id into v_next from public.team_members where team_id = v_team order by joined_at limit 1;
    update public.team_members set is_captain = true where participant_id = v_next;
  end if;
end $$;

create or replace function public._bump(p_room uuid) returns void
language sql security definer set search_path = public as $$
  update public.game_rooms set version = version + 1, updated_at = now() where id = p_room;
$$;

-- ---------------------------------------------------------------------
-- Reloj del servidor
-- ---------------------------------------------------------------------
create or replace function public.server_time() returns timestamptz
language sql stable as $$ select now(); $$;

-- ---------------------------------------------------------------------
-- Presentador: salas
-- ---------------------------------------------------------------------
create or replace function public.host_create_room(
  p_title text, p_mode text, p_preset text, p_settings jsonb, p_rounds text[]
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_code text; v_room uuid; v_alpha text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; i integer; k text;
  v_qpr integer := coalesce((p_settings->>'questions_per_round')::integer, 5);
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then raise exception 'HOST_REQUIRES_ACCOUNT'; end if;
  insert into public.hosts (id) values (v_uid) on conflict (id) do nothing;

  loop
    v_code := '';
    for i in 1..5 loop
      v_code := v_code || substr(v_alpha, 1 + floor(random() * length(v_alpha))::integer, 1);
    end loop;
    exit when not exists (select 1 from public.game_rooms where code = v_code);
  end loop;

  insert into public.game_rooms (code, host_id, title, participation_mode, preset)
  values (v_code, v_uid, coalesce(nullif(trim(p_title), ''), 'La Batalla del Buñuelo'),
          coalesce(p_mode, 'individual'), coalesce(p_preset, 'parranda'))
  returning id into v_room;

  insert into public.game_settings (room_id, speed_bonus, default_time_s, difficulty_mix, team_max,
                                    players_create_teams, random_events, questions_per_round)
  values (v_room,
          coalesce((p_settings->>'speed_bonus')::boolean, true),
          coalesce((p_settings->>'default_time_s')::integer, 25),
          coalesce(p_settings->'difficulty_mix', '{"facil":15,"media":35,"dificil":35,"experta":15}'::jsonb),
          case when coalesce(p_mode, 'individual') = 'individual' then 1
               else least(4, greatest(1, coalesce((p_settings->>'team_max')::integer, 4))) end,
          coalesce((p_settings->>'players_create_teams')::boolean, true),
          coalesce((p_settings->>'random_events')::boolean, true),
          v_qpr);

  i := 0;
  foreach k in array coalesce(p_rounds, array['calentando']) loop
    i := i + 1;
    insert into public.game_rounds (room_id, round_key, position, questions_planned)
    values (v_room, k, i, coalesce((p_settings->'round_counts'->>k)::integer, v_qpr));
  end loop;

  insert into public.music_settings (room_id) values (v_room);
  perform public._log(v_room, 'room_created', jsonb_build_object('code', v_code));
  return jsonb_build_object('room_id', v_room, 'code', v_code);
end $$;

create or replace function public.host_update_settings(p_room uuid, p_patch jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare r public.game_rooms;
begin
  r := public._room_for_host(p_room);
  update public.game_settings set
    speed_bonus     = coalesce((p_patch->>'speed_bonus')::boolean, speed_bonus),
    default_time_s  = coalesce((p_patch->>'default_time_s')::integer, default_time_s),
    random_events   = coalesce((p_patch->>'random_events')::boolean, random_events),
    team_max        = coalesce((p_patch->>'team_max')::integer, team_max),
    players_create_teams = coalesce((p_patch->>'players_create_teams')::boolean, players_create_teams),
    questions_per_round  = coalesce((p_patch->>'questions_per_round')::integer, questions_per_round),
    difficulty_mix  = coalesce(p_patch->'difficulty_mix', difficulty_mix),
    updated_at = now()
  where room_id = p_room;
  if p_patch ? 'title' then
    update public.game_rooms set title = left(trim(p_patch->>'title'), 80) where id = p_room;
  end if;
  if p_patch ? 'participation_mode' then
    update public.game_rooms set participation_mode = p_patch->>'participation_mode' where id = p_room;
  end if;
  perform public._bump(p_room);
end $$;

create or replace function public.host_set_rounds(p_room uuid, p_rounds text[]) returns void
language plpgsql security definer set search_path = public as $$
declare r public.game_rooms; k text; i integer := 0; v_qpr integer;
begin
  r := public._room_for_host(p_room);
  select questions_per_round into v_qpr from public.game_settings where room_id = p_room;
  update public.game_rooms set current_round_id = null where id = p_room and current_round_id in
    (select id from public.game_rounds where room_id = p_room and status = 'pending');
  delete from public.game_rounds where room_id = p_room and status = 'pending';
  select coalesce(max(position), 0) into i from public.game_rounds where room_id = p_room;
  foreach k in array p_rounds loop
    i := i + 1;
    insert into public.game_rounds (room_id, round_key, position, questions_planned) values (p_room, k, i, v_qpr);
  end loop;
  perform public._bump(p_room);
end $$;

-- Transiciones generales controladas por el presentador.
create or replace function public.host_set_phase(p_room uuid, p_phase text, p_expected_version integer default null)
returns integer language plpgsql security definer set search_path = public as $$
declare r public.game_rooms;
begin
  r := public._room_for_host(p_room);
  if p_expected_version is not null and r.version <> p_expected_version then
    raise exception 'VERSION_CONFLICT';
  end if;
  if p_phase not in ('LOBBY','TEAM_SELECTION','ROUND_INTRO','LEADERBOARD','SPECIAL_EVENT','ROUND_COMPLETE','FINAL_BET','GAME_OVER') then
    raise exception 'INVALID_PHASE';
  end if;
  if r.phase = 'QUESTION_ACTIVE' and p_phase <> 'GAME_OVER' then
    raise exception 'CLOSE_QUESTION_FIRST';
  end if;
  if p_phase = 'GAME_OVER' then
    perform public._finish_game(p_room);
  end if;
  if p_phase = 'ROUND_COMPLETE' and r.current_round_id is not null then
    update public.game_rounds set status = 'done' where id = r.current_round_id;
  end if;
  if p_phase = 'FINAL_BET' then
    delete from public.final_bets where room_id = p_room and not revealed;
    update public.teams set bet_locked = false where room_id = p_room;
  end if;
  update public.game_rooms set phase = p_phase, phase_started_at = now(), phase_deadline = null,
         paused = false, paused_remaining_ms = null,
         status = case when p_phase = 'GAME_OVER' then 'finished' else 'open' end,
         version = version + 1, updated_at = now()
  where id = p_room;
  perform public._log(p_room, 'phase', jsonb_build_object('phase', p_phase));
  return r.version + 1;
end $$;

create or replace function public.host_start_round(p_room uuid, p_round uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.game_rooms;
begin
  r := public._room_for_host(p_room);
  if r.phase = 'QUESTION_ACTIVE' then raise exception 'CLOSE_QUESTION_FIRST'; end if;
  if not exists (select 1 from public.game_rounds where id = p_round and room_id = p_room) then
    raise exception 'ROUND_NOT_FOUND';
  end if;
  update public.game_rounds set status = 'done' where room_id = p_room and status = 'active' and id <> p_round;
  update public.game_rounds set status = 'active' where id = p_round;
  update public.game_rooms set current_round_id = p_round, phase = 'ROUND_INTRO', phase_started_at = now(),
         phase_deadline = null, paused = false, version = version + 1, updated_at = now()
  where id = p_room;
  perform public._log(p_room, 'round_start', jsonb_build_object('round_id', p_round));
end $$;

-- Presentar una pregunta: desde el banco (p_source_id) o generada (p_custom).
-- La respuesta queda en game_question_keys, invisible para jugadores y TV.
create or replace function public.host_present_question(
  p_room uuid, p_source_id text default null, p_custom jsonb default null, p_overrides jsonb default '{}'::jsonb
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  r public.game_rooms; s public.game_settings; q public.questions;
  v_id uuid; v_pos integer; v_kind text; v_scope text := 'team'; v_prompt text; v_opts jsonb; v_correct jsonb;
  v_key jsonb; v_media jsonb; v_time integer; v_cat text; v_diff text; v_special text; v_points integer := 1000;
  v_ov jsonb := coalesce(p_overrides, '{}'::jsonb);
begin
  r := public._room_for_host(p_room);
  if r.phase = 'QUESTION_ACTIVE' then raise exception 'CLOSE_QUESTION_FIRST'; end if;
  select * into s from public.game_settings where room_id = p_room;

  if p_source_id is not null then
    select * into q from public.questions where id = p_source_id;
    if not found then raise exception 'QUESTION_NOT_FOUND'; end if;
    v_kind := q.kind; v_prompt := q.prompt; v_media := q.media; v_cat := q.category_id; v_diff := q.difficulty;
    v_time := q.time_limit_s;
    if coalesce((q.media->>'keep_order')::boolean, false) then
      select coalesce(jsonb_agg(jsonb_build_object('id', chr(96 + position), 'label', label) order by position), '[]'::jsonb),
             coalesce(jsonb_agg(chr(96 + position)) filter (where is_correct), '[]'::jsonb)
        into v_opts, v_correct from public.question_options where question_id = q.id;
    else
      with o as (
        select row_number() over (order by random()) as rn, label, is_correct
        from public.question_options where question_id = q.id
      )
      select coalesce(jsonb_agg(jsonb_build_object('id', chr(96 + rn::integer), 'label', label) order by rn), '[]'::jsonb),
             coalesce(jsonb_agg(chr(96 + rn::integer)) filter (where is_correct), '[]'::jsonb)
        into v_opts, v_correct from o;
    end if;
    v_key := coalesce(q.answer, '{}'::jsonb) || jsonb_build_object('correct', v_correct, 'explanation', q.explanation, 'source', q.source);
    if v_kind = 'mutual' then
      v_scope := 'participant';
      if r.participation_mode = 'individual' then
        v_kind := 'majority';
        v_prompt := coalesce(q.answer->>'majority_prompt', q.prompt);
      end if;
      v_media := v_media || jsonb_build_object('subtype', coalesce(q.answer->>'subtype', 'pick'));
    end if;
    if v_kind = 'challenge' then
      v_media := v_media || jsonb_build_object('has_secret', (q.answer ? 'secrets'));
      if q.answer ? 'secrets' then
        v_key := v_key || jsonb_build_object('secret',
          (q.answer->'secrets')->>(floor(random() * jsonb_array_length(q.answer->'secrets')))::integer);
      end if;
    end if;
  elsif p_custom is not null then
    v_kind := p_custom->>'kind';
    v_scope := coalesce(p_custom->>'scope', 'team');
    v_prompt := p_custom->>'prompt';
    v_opts := coalesce(p_custom->'options', '[]'::jsonb);
    v_media := coalesce(p_custom->'media', '{}'::jsonb);
    v_key := coalesce(p_custom->'key', '{}'::jsonb);
    v_cat := coalesce(p_custom->>'category', 'general');
    v_diff := coalesce(p_custom->>'difficulty', 'media');
    v_time := coalesce((p_custom->>'time_limit_s')::integer, s.default_time_s);
    v_points := coalesce((p_custom->>'points_base')::integer, 1000);
    v_special := p_custom->>'special';
    if v_kind not in ('mcq','text','number','sequence','reflex','mutual','majority','challenge') then
      raise exception 'INVALID_KIND';
    end if;
    if v_prompt is null or char_length(v_prompt) < 3 then raise exception 'INVALID_PROMPT'; end if;
  else
    raise exception 'NO_QUESTION_SOURCE';
  end if;

  if v_kind = 'reflex' then v_scope := 'participant'; end if;
  if v_ov ? 'time_limit_s' then v_time := greatest(5, least(600, (v_ov->>'time_limit_s')::integer)); end if;
  if v_ov ? 'special' then v_special := v_ov->>'special'; end if;
  if v_ov ? 'performer_id' then v_media := v_media || jsonb_build_object('performer_id', v_ov->>'performer_id'); end if;
  if v_ov ? 'performer_team_id' then v_media := v_media || jsonb_build_object('performer_team_id', v_ov->>'performer_team_id'); end if;
  if v_ov ? 'tied_team_ids' then v_key := v_key || jsonb_build_object('teams', v_ov->'tied_team_ids'); end if;
  if v_special = 'final' and v_kind not in ('mcq','text','number') then raise exception 'INVALID_FINAL'; end if;

  -- Las preguntas abiertas sin bono de velocidad dan tiempo para pensar.
  if v_time is null then v_time := s.default_time_s; end if;

  select coalesce(max(position), 0) + 1 into v_pos from public.game_questions where room_id = p_room;
  insert into public.game_questions (room_id, round_id, position, source_question_id, kind, scope, special,
                                     category, difficulty, prompt, options, media, time_limit_s, points_base, status)
  values (p_room, r.current_round_id, v_pos, p_source_id, v_kind, v_scope, v_special,
          v_cat, v_diff, v_prompt, coalesce(v_opts, '[]'::jsonb), coalesce(v_media, '{}'::jsonb), v_time, v_points, 'preview')
  returning id into v_id;
  insert into public.game_question_keys (game_question_id, room_id, answer) values (v_id, p_room, coalesce(v_key, '{}'::jsonb));

  update public.game_rooms set current_game_question_id = v_id, phase = 'QUESTION_PREVIEW', phase_started_at = now(),
         phase_deadline = case when (v_media ? 'memorize_s') then now() + make_interval(secs => (v_media->>'memorize_s')::integer) else null end,
         paused = false, version = version + 1, updated_at = now()
  where id = p_room;
  perform public._log(p_room, 'question_preview', jsonb_build_object('game_question_id', v_id, 'kind', v_kind));
  return v_id;
end $$;

create or replace function public.host_open_question(p_room uuid) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare
  r public.game_rooms; gq public.game_questions; v_extra integer := 0; v_mods jsonb; v_removed jsonb := '[]'::jsonb;
  v_key jsonb; v_closes timestamptz;
begin
  r := public._room_for_host(p_room);
  select * into gq from public.game_questions where id = r.current_game_question_id for update;
  if not found then raise exception 'NO_QUESTION'; end if;
  if gq.status = 'active' then return gq.closes_at; end if;
  if gq.status <> 'preview' then raise exception 'QUESTION_ALREADY_USED'; end if;

  v_mods := coalesce(r.armed_events, '[]'::jsonb);
  -- Los eventos que solo tienen sentido para ciertas preguntas se conservan para la siguiente.
  if gq.special is not null then v_mods := '[]'::jsonb; end if;
  if v_mods @> '[{"type":"natilla"}]' then v_extra := v_extra + 15; end if;
  if v_mods @> '[{"type":"grinch"}]' and gq.kind = 'mcq' and jsonb_array_length(gq.options) >= 3 then
    select answer into v_key from public.game_question_keys where game_question_id = gq.id;
    select coalesce(jsonb_agg(id), '[]'::jsonb) into v_removed from (
      select o->>'id' as id from jsonb_array_elements(gq.options) o
      where not (coalesce(v_key->'correct', '[]'::jsonb) ? (o->>'id'))
      order by random() limit 2
    ) x;
  end if;

  v_closes := now() + make_interval(secs => gq.time_limit_s + v_extra);
  update public.game_questions set status = 'active', opened_at = now(), closes_at = v_closes,
         modifiers = v_mods, removed_options = v_removed
  where id = gq.id;
  update public.game_rooms set phase = 'QUESTION_ACTIVE', phase_started_at = now(), phase_deadline = v_closes,
         armed_events = case when gq.special is not null then armed_events else '[]'::jsonb end,
         paused = false, paused_remaining_ms = null, version = version + 1, updated_at = now()
  where id = p_room;
  perform public._log(p_room, 'question_open', jsonb_build_object('game_question_id', gq.id, 'modifiers', v_mods));
  return v_closes;
end $$;

create or replace function public.host_close_question(p_room uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.game_rooms; gq public.game_questions;
begin
  r := public._room_for_host(p_room);
  select * into gq from public.game_questions where id = r.current_game_question_id for update;
  if not found then raise exception 'NO_QUESTION'; end if;
  if gq.status = 'active' then
    update public.game_questions set status = 'closed',
           paused_ms = paused_ms + case when paused_at is not null then (extract(epoch from now() - paused_at) * 1000)::integer else 0 end,
           paused_at = null
    where id = gq.id;
  end if;
  if gq.status in ('active','closed') and r.phase = 'QUESTION_ACTIVE' then
    update public.game_rooms set phase = 'QUESTION_CLOSED', phase_started_at = now(), phase_deadline = null,
           paused = false, paused_remaining_ms = null, version = version + 1, updated_at = now()
    where id = p_room;
    perform public._log(p_room, 'question_close', jsonb_build_object('game_question_id', gq.id));
  end if;
end $$;

create or replace function public.host_pause(p_room uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.game_rooms; gq public.game_questions;
begin
  r := public._room_for_host(p_room);
  if r.paused then return; end if;
  if r.phase = 'QUESTION_ACTIVE' then
    select * into gq from public.game_questions where id = r.current_game_question_id for update;
    update public.game_questions set paused_at = now() where id = gq.id;
    update public.game_rooms set paused = true,
           paused_remaining_ms = greatest(0, (extract(epoch from gq.closes_at - now()) * 1000)::integer),
           version = version + 1, updated_at = now()
    where id = p_room;
  else
    update public.game_rooms set paused = true,
           paused_remaining_ms = case when phase_deadline is null then null
                                      else greatest(0, (extract(epoch from phase_deadline - now()) * 1000)::integer) end,
           version = version + 1, updated_at = now()
    where id = p_room;
  end if;
  perform public._log(p_room, 'pause', '{}'::jsonb);
end $$;

create or replace function public.host_resume(p_room uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.game_rooms; gq public.game_questions; v_closes timestamptz;
begin
  r := public._room_for_host(p_room);
  if not r.paused then return; end if;
  if r.phase = 'QUESTION_ACTIVE' then
    select * into gq from public.game_questions where id = r.current_game_question_id for update;
    v_closes := now() + make_interval(secs => coalesce(r.paused_remaining_ms, 0) / 1000.0);
    update public.game_questions set closes_at = v_closes,
           paused_ms = paused_ms + case when paused_at is not null then (extract(epoch from now() - paused_at) * 1000)::integer else 0 end,
           paused_at = null
    where id = gq.id;
    update public.game_rooms set paused = false, paused_remaining_ms = null, phase_deadline = v_closes,
           version = version + 1, updated_at = now() where id = p_room;
  else
    update public.game_rooms set paused = false,
           phase_deadline = case when paused_remaining_ms is null then null
                                 else now() + make_interval(secs => paused_remaining_ms / 1000.0) end,
           paused_remaining_ms = null, version = version + 1, updated_at = now()
    where id = p_room;
  end if;
  perform public._log(p_room, 'resume', '{}'::jsonb);
end $$;

create or replace function public.host_adjust_time(p_room uuid, p_seconds integer) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare r public.game_rooms; gq public.game_questions; v_closes timestamptz;
begin
  r := public._room_for_host(p_room);
  if r.phase <> 'QUESTION_ACTIVE' then raise exception 'NO_ACTIVE_QUESTION'; end if;
  if p_seconds < -120 or p_seconds > 120 then raise exception 'INVALID_SECONDS'; end if;
  select * into gq from public.game_questions where id = r.current_game_question_id for update;
  if r.paused then
    update public.game_rooms set paused_remaining_ms = greatest(1000, paused_remaining_ms + p_seconds * 1000),
           version = version + 1 where id = p_room;
    return null;
  end if;
  v_closes := greatest(now() + interval '3 seconds', gq.closes_at + make_interval(secs => p_seconds));
  update public.game_questions set closes_at = v_closes where id = gq.id;
  update public.game_rooms set phase_deadline = v_closes, version = version + 1, updated_at = now() where id = p_room;
  perform public._log(p_room, 'time_adjust', jsonb_build_object('seconds', p_seconds));
  return v_closes;
end $$;

-- ---------------------------------------------------------------------
-- Revelar y puntuar (corazón del sistema de puntos)
-- ---------------------------------------------------------------------
create or replace function public.host_reveal_question(p_room uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r public.game_rooms; gq public.game_questions; s public.game_settings; k jsonb;
  t record;
  v_limit integer; v_target numeric; v_teams jsonb;
  v_mult numeric; v_bonus integer; v_delta integer; v_total integer; v_new_streak integer; v_bet integer;
  v_results jsonb := '[]'::jsonb; v_counts jsonb := '{}'::jsonb; v_majority jsonb := '[]'::jsonb;
  v_reveal jsonb; v_extra jsonb;
  v_dorado boolean; v_lluvia boolean; v_racha boolean; v_revancha jsonb; v_duelo jsonb; v_lider jsonb;
  v_winner uuid; v_leader_res record; v_beaten integer;
begin
  r := public._room_for_host(p_room);
  select * into gq from public.game_questions where id = r.current_game_question_id for update;
  if not found then raise exception 'NO_QUESTION'; end if;
  if gq.status = 'revealed' then return gq.reveal; end if;
  if gq.status = 'preview' then raise exception 'NOT_OPENED'; end if;

  select answer into k from public.game_question_keys where game_question_id = gq.id;
  select * into s from public.game_settings where room_id = p_room;
  v_limit := greatest(1000, gq.time_limit_s * 1000);

  v_dorado  := gq.modifiers @> '[{"type":"dorado"}]';
  v_lluvia  := gq.modifiers @> '[{"type":"lluvia"}]';
  v_racha   := gq.modifiers @> '[{"type":"racha"}]';
  select m->'payload' into v_revancha from jsonb_array_elements(gq.modifiers) m where m->>'type' = 'revancha' limit 1;
  select m->'payload' into v_duelo    from jsonb_array_elements(gq.modifiers) m where m->>'type' = 'duelo' limit 1;
  select m->'payload' into v_lider    from jsonb_array_elements(gq.modifiers) m where m->>'type' = 'contra_lider' limit 1;

  create temp table if not exists _res (
    team_id uuid primary key, answered boolean, correct boolean, base integer, elapsed integer, label text, delta integer
  ) on commit drop;
  delete from _res where true;  -- Supabase (pg-safeupdate) exige WHERE

  insert into _res (team_id, answered, correct, base, elapsed, label, delta)
  select t2.id, false, false, 0, 2147483647, null, 0 from public.teams t2 where t2.room_id = p_room;

  if gq.kind in ('mcq','text','sequence') then
    update _res set answered = true,
           correct = public._is_correct(gq.kind, k, sb.answer),
           elapsed = sb.elapsed_ms,
           label = case gq.kind
                     when 'mcq' then (select o->>'label' from jsonb_array_elements(gq.options) o where o->>'id' = sb.answer->>'option' limit 1)
                     when 'text' then left(sb.answer->>'text', 60)
                     else null end
    from public.submissions sb
    where sb.game_question_id = gq.id and sb.team_scope and sb.team_id = _res.team_id;
    update _res set base = case when correct then gq.points_base +
                       case when s.speed_bonus then greatest(0, round(500 * (1 - elapsed::numeric / v_limit)))::integer else 0 end
                     else 0 end
    where true;
    if gq.kind = 'mcq' then
      select coalesce(jsonb_object_agg(opt, n), '{}'::jsonb) into v_counts from (
        select sb.answer->>'option' as opt, count(*) as n from public.submissions sb
        where sb.game_question_id = gq.id group by 1) c;
    end if;

  elsif gq.kind = 'number' then
    v_target := (k->>'value')::numeric;
    v_teams := k->'teams';
    update _res set answered = true, elapsed = sb.elapsed_ms, label = sb.answer->>'value'
    from public.submissions sb where sb.game_question_id = gq.id and sb.team_scope and sb.team_id = _res.team_id;
    with d as (
      select sb.team_id, abs((sb.answer->>'value')::numeric - v_target) as dist
      from public.submissions sb
      where sb.game_question_id = gq.id and sb.team_scope
        and (v_teams is null or jsonb_array_length(v_teams) = 0 or v_teams ? sb.team_id::text)
    ), rk as (select team_id, dist, dense_rank() over (order by dist) as rnk from d)
    update _res set correct = (rk.rnk = 1),
           base = case when gq.special = 'tiebreak' then case when rk.rnk = 1 then 100 else 0 end
                       else (case rk.rnk when 1 then 1000 when 2 then 600 when 3 then 300 else 0 end)
                            + case when rk.dist = 0 then 500 else 0 end end
    from rk where rk.team_id = _res.team_id;

  elsif gq.kind = 'reflex' then
    update public.submissions sb set points = public._reflex_points(sb.answer, k),
           is_correct = public._reflex_points(sb.answer, k) > 0
    where sb.game_question_id = gq.id;
    update _res set answered = true, base = x.avg_pts, correct = x.avg_pts > 0, elapsed = x.best_ms
    from (select team_id, round(avg(points))::integer as avg_pts, min((answer->>'ms')::integer) as best_ms
          from public.submissions where game_question_id = gq.id group by team_id) x
    where x.team_id = _res.team_id;

  elsif gq.kind = 'mutual' then
    update _res set answered = true,
           base = case when x.tot >= 2 and x.mx >= 2 then round(1000.0 * (x.mx - 1) / (x.tot - 1))::integer else 0 end,
           correct = (x.tot >= 2 and x.mx >= 2)
    from (select team_id, max(n) as mx, sum(n) as tot from (
            select team_id, answer->>'option' as opt, count(*) as n from public.submissions
            where game_question_id = gq.id group by 1, 2) c group by team_id) x
    where x.team_id = _res.team_id;
    update public.submissions sb set is_correct = r2.correct, points = r2.base
    from _res r2 where sb.game_question_id = gq.id and sb.team_id = r2.team_id;

  elsif gq.kind = 'majority' then
    select coalesce(jsonb_object_agg(opt, n), '{}'::jsonb) into v_counts from (
      select answer->>'option' as opt, count(*) as n from public.submissions where game_question_id = gq.id group by 1) c;
    select coalesce(jsonb_agg(opt), '[]'::jsonb) into v_majority from (
      select answer->>'option' as opt, count(*) as n from public.submissions where game_question_id = gq.id group by 1
    ) c where n = (select max(n2) from (select count(*) as n2 from public.submissions where game_question_id = gq.id group by answer->>'option') m);
    update public.submissions sb set is_correct = v_majority ? (sb.answer->>'option'),
           points = case when v_majority ? (sb.answer->>'option') then 1000 else 0 end
    where sb.game_question_id = gq.id;
    update _res set answered = true, base = x.avg_pts, correct = x.avg_pts > 0
    from (select team_id, round(avg(points))::integer as avg_pts from public.submissions
          where game_question_id = gq.id group by team_id) x
    where x.team_id = _res.team_id;
  end if;
  -- 'challenge': sin puntuación automática; el presentador asigna puntos.

  -- Aplicar modificadores, rachas, apuestas y registrar auditoría.
  for t in select * from _res loop
    v_total := 0;
    if gq.special = 'final' then
      select amount into v_bet from public.final_bets where room_id = p_room and team_id = t.team_id;
      v_bet := coalesce(v_bet, 0);
      v_delta := case when t.correct then v_bet else -v_bet end;
      update public.final_bets set revealed = true, result_delta = v_delta where room_id = p_room and team_id = t.team_id;
      if v_delta <> 0 then
        insert into public.score_events (room_id, team_id, game_question_id, delta, reason, meta, idempotency_key)
        values (p_room, t.team_id, gq.id, v_delta, 'apuesta_final', jsonb_build_object('bet', v_bet), 'gq:' || gq.id || ':' || t.team_id || ':final')
        on conflict (idempotency_key) do nothing;
      end if;
      v_total := v_delta;
      if t.correct then update public.teams set correct_count = correct_count + 1 where id = t.team_id; end if;
    elsif gq.kind <> 'challenge' then
      v_mult := 1; v_bonus := 0;
      if t.base > 0 and gq.special is null then
        if v_dorado then v_mult := v_mult * 2; end if;
        if exists (select 1 from public.powerup_uses where team_id = t.team_id and game_question_id = gq.id and powerup_id = 'doble') then
          v_mult := v_mult * 2;
        end if;
        if v_revancha is not null and (v_revancha->'teams') ? t.team_id::text then v_mult := v_mult * 2; end if;
        v_mult := least(v_mult, 4);
        if v_lluvia and t.correct then v_bonus := v_bonus + 500; end if;
      end if;
      v_delta := round(t.base * v_mult)::integer + v_bonus;
      if v_delta <> 0 then
        insert into public.score_events (room_id, team_id, game_question_id, delta, reason, meta, idempotency_key)
        values (p_room, t.team_id, gq.id, v_delta, 'respuesta',
                jsonb_build_object('base', t.base, 'mult', v_mult, 'bonus', v_bonus, 'kind', gq.kind),
                'gq:' || gq.id || ':' || t.team_id || ':base')
        on conflict (idempotency_key) do nothing;
      end if;
      v_total := v_delta;

      if gq.special is null then
        select case when t.correct then streak + 1 else 0 end into v_new_streak from public.teams where id = t.team_id;
        if t.correct and v_new_streak > 0 and v_new_streak % 3 = 0 then
          insert into public.score_events (room_id, team_id, game_question_id, delta, reason, meta, idempotency_key)
          values (p_room, t.team_id, gq.id, 250, 'racha', jsonb_build_object('streak', v_new_streak), 'gq:' || gq.id || ':' || t.team_id || ':streak')
          on conflict (idempotency_key) do nothing;
          v_total := v_total + 250;
        end if;
        if v_racha and t.correct and v_new_streak >= 3 then
          insert into public.score_events (room_id, team_id, game_question_id, delta, reason, meta, idempotency_key)
          values (p_room, t.team_id, gq.id, 750, 'evento:racha_parrandera', '{}'::jsonb, 'gq:' || gq.id || ':' || t.team_id || ':racha')
          on conflict (idempotency_key) do nothing;
          v_total := v_total + 750;
        end if;
        update public.teams set streak = v_new_streak, best_streak = greatest(best_streak, v_new_streak),
               correct_count = correct_count + case when t.correct then 1 else 0 end
        where id = t.team_id;
      end if;
      update public.submissions set is_correct = coalesce(is_correct, t.correct), points = coalesce(points, v_delta)
      where game_question_id = gq.id and team_id = t.team_id and team_scope;
    end if;
    update _res set delta = v_total where team_id = t.team_id;
  end loop;

  -- Duelo relámpago: entre dos equipos, el acierto más rápido gana +1000.
  if v_duelo is not null and gq.special is null then
    select team_id into v_winner from _res
    where correct and team_id::text in (v_duelo->>'a', v_duelo->>'b') order by elapsed limit 1;
    if v_winner is not null then
      insert into public.score_events (room_id, team_id, game_question_id, delta, reason, meta, idempotency_key)
      values (p_room, v_winner, gq.id, 1000, 'evento:duelo', v_duelo, 'gq:' || gq.id || ':duelo')
      on conflict (idempotency_key) do nothing;
      update _res set delta = delta + 1000 where team_id = v_winner;
    end if;
  end if;

  -- Todos contra el líder.
  if v_lider is not null and gq.special is null then
    select * into v_leader_res from _res where team_id::text = v_lider->>'leader';
    if found then
      v_beaten := 0;
      for t in select * from _res where team_id::text <> v_lider->>'leader' and correct
               and (not v_leader_res.correct or elapsed < v_leader_res.elapsed) loop
        v_beaten := v_beaten + 1;
        insert into public.score_events (room_id, team_id, game_question_id, delta, reason, meta, idempotency_key)
        values (p_room, t.team_id, gq.id, 500, 'evento:contra_lider', '{}'::jsonb, 'gq:' || gq.id || ':' || t.team_id || ':lider')
        on conflict (idempotency_key) do nothing;
        update _res set delta = delta + 500 where team_id = t.team_id;
      end loop;
      if v_beaten = 0 and v_leader_res.correct then
        insert into public.score_events (room_id, team_id, game_question_id, delta, reason, meta, idempotency_key)
        values (p_room, v_leader_res.team_id, gq.id, 1000, 'evento:lider_resiste', '{}'::jsonb, 'gq:' || gq.id || ':lider_resiste')
        on conflict (idempotency_key) do nothing;
        update _res set delta = delta + 1000 where team_id = v_leader_res.team_id;
      end if;
    end if;
  end if;

  update public.teams tm set score = tm.score + x.delta
  from _res x where x.team_id = tm.id and x.delta <> 0;

  select coalesce(jsonb_agg(jsonb_build_object(
           'team_id', team_id, 'answered', answered, 'correct', correct, 'points', delta, 'label', label)
         order by delta desc), '[]'::jsonb)
    into v_results from _res;

  v_extra := jsonb_build_object('results', v_results, 'counts', v_counts, 'majority', v_majority);
  v_reveal := (k - 'secrets') || v_extra;

  update public.game_questions set status = 'revealed', reveal = v_reveal, paused_at = null where id = gq.id;
  update public.game_rooms set phase = 'ANSWER_REVEAL', phase_started_at = now(), phase_deadline = null,
         paused = false, paused_remaining_ms = null, active_event = null, version = version + 1, updated_at = now()
  where id = p_room;
  perform public._log(p_room, 'question_reveal', jsonb_build_object('game_question_id', gq.id));
  return v_reveal;
end $$;

-- Puntos manuales (retos presenciales, correcciones). Idempotente por clave.
create or replace function public.host_award_points(p_room uuid, p_team uuid, p_delta integer, p_reason text, p_key text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare r public.game_rooms; v_inserted integer;
begin
  r := public._room_for_host(p_room);
  if p_delta < -10000 or p_delta > 10000 or p_delta = 0 then raise exception 'INVALID_DELTA'; end if;
  if not exists (select 1 from public.teams where id = p_team and room_id = p_room) then raise exception 'TEAM_NOT_FOUND'; end if;
  insert into public.score_events (room_id, team_id, game_question_id, delta, reason, meta, created_by, idempotency_key)
  values (p_room, p_team, r.current_game_question_id, p_delta, coalesce(nullif(left(p_reason, 80), ''), 'manual'),
          '{"manual":true}'::jsonb, auth.uid(), p_key)
  on conflict (idempotency_key) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then return false; end if;
  update public.teams set score = score + p_delta where id = p_team;
  perform public._log(p_room, 'manual_points', jsonb_build_object('team_id', p_team, 'delta', p_delta, 'reason', p_reason));
  perform public._bump(p_room);
  return true;
end $$;

-- ---------------------------------------------------------------------
-- Eventos sorpresa
-- ---------------------------------------------------------------------
create or replace function public.host_trigger_event(p_room uuid, p_type text, p_payload jsonb default '{}'::jsonb, p_show boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r public.game_rooms; gq public.game_questions; v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
  v_key jsonb; v_removed jsonb; v_team uuid; v_gift text; v_n integer; v_a uuid; v_b uuid; v_applied boolean := false;
begin
  r := public._room_for_host(p_room);
  if p_type not in ('lluvia','natilla','grinch','dorado','milagro','racha','revancha','duelo','contra_lider','regalo','cambio') then
    raise exception 'INVALID_EVENT';
  end if;
  select count(*) into v_n from public.teams where room_id = p_room;
  if r.current_game_question_id is not null then
    select * into gq from public.game_questions where id = r.current_game_question_id for update;
  end if;

  if p_type = 'revancha' then
    select jsonb_build_object('teams', coalesce(jsonb_agg(id), '[]'::jsonb)) into v_payload from (
      select id from public.teams where room_id = p_room order by score asc, created_at desc limit greatest(1, v_n / 2)) x;
  elsif p_type = 'contra_lider' then
    select id into v_team from public.teams where room_id = p_room order by score desc, created_at limit 1;
    v_payload := jsonb_build_object('leader', v_team);
  elsif p_type = 'duelo' then
    if v_payload ? 'a' and v_payload ? 'b' then
      v_a := (v_payload->>'a')::uuid; v_b := (v_payload->>'b')::uuid;
    else
      -- Los dos equipos con puntajes más cercanos (rivalidad pareja).
      select a.id, b.id into v_a, v_b from public.teams a join public.teams b
        on a.room_id = b.room_id and a.id < b.id
      where a.room_id = p_room order by abs(a.score - b.score), random() limit 1;
    end if;
    if v_a is null or v_b is null then raise exception 'NEED_TWO_TEAMS'; end if;
    v_payload := jsonb_build_object('a', v_a, 'b', v_b);
  elsif p_type = 'regalo' then
    -- Beneficio aleatorio equilibrado: favorece a la mitad inferior.
    select id into v_team from (
      select id from public.teams where room_id = p_room order by score asc limit greatest(1, (v_n + 1) / 2)
    ) x order by random() limit 1;
    if v_team is null then raise exception 'NO_TEAMS'; end if;
    v_gift := (array['puntos','mitad','doble','tiempo'])[1 + floor(random() * 4)::integer];
    if v_gift = 'puntos' then
      insert into public.score_events (room_id, team_id, delta, reason, meta, created_by)
      values (p_room, v_team, 500, 'evento:regalo', '{}'::jsonb, auth.uid());
      update public.teams set score = score + 500 where id = v_team;
    else
      update public.team_powerups set uses_left = uses_left + 1 where team_id = v_team and powerup_id = v_gift;
    end if;
    v_payload := jsonb_build_object('team_id', v_team, 'gift', v_gift);
    v_applied := true;
  end if;

  if p_type = 'natilla' and gq.id is not null and gq.status = 'active' then
    update public.game_questions set closes_at = closes_at + interval '15 seconds' where id = gq.id;
    update public.game_rooms set phase_deadline = phase_deadline + interval '15 seconds',
           paused_remaining_ms = case when paused then paused_remaining_ms + 15000 else null end
    where id = p_room;
    v_applied := true;
  elsif p_type = 'grinch' and gq.id is not null and gq.status = 'active' and gq.kind = 'mcq' then
    select answer into v_key from public.game_question_keys where game_question_id = gq.id;
    select coalesce(jsonb_agg(id), '[]'::jsonb) into v_removed from (
      select o->>'id' as id from jsonb_array_elements(gq.options) o
      where not (coalesce(v_key->'correct', '[]'::jsonb) ? (o->>'id')) and not (gq.removed_options ? (o->>'id'))
      order by random() limit 2) x;
    update public.game_questions set removed_options = removed_options || v_removed where id = gq.id;
    v_applied := true;
  elsif p_type = 'milagro' and gq.id is not null and gq.status = 'active' then
    update public.game_questions set modifiers = modifiers || jsonb_build_array(jsonb_build_object('type', 'milagro')) where id = gq.id;
    v_applied := true;
  end if;

  if not v_applied then
    update public.game_rooms set armed_events =
      (select coalesce(jsonb_agg(e), '[]'::jsonb) from jsonb_array_elements(armed_events) e where e->>'type' <> p_type)
      || jsonb_build_array(jsonb_build_object('type', p_type, 'payload', v_payload))
    where id = p_room;
  end if;

  update public.game_rooms set active_event = jsonb_build_object('type', p_type, 'payload', v_payload, 'at', now(),
                                                                 'applied', v_applied),
         phase = case when p_show and phase not in ('QUESTION_ACTIVE','QUESTION_PREVIEW','QUESTION_CLOSED','FINAL_BET','GAME_OVER')
                      then 'SPECIAL_EVENT' else phase end,
         phase_started_at = case when p_show and phase not in ('QUESTION_ACTIVE','QUESTION_PREVIEW','QUESTION_CLOSED','FINAL_BET','GAME_OVER')
                      then now() else phase_started_at end,
         version = version + 1, updated_at = now()
  where id = p_room;
  perform public._log(p_room, 'event', jsonb_build_object('type', p_type, 'payload', v_payload, 'applied', v_applied));
  return jsonb_build_object('type', p_type, 'payload', v_payload, 'applied', v_applied);
end $$;

-- ---------------------------------------------------------------------
-- Equipos (presentador)
-- ---------------------------------------------------------------------
create or replace function public.host_create_team(p_room uuid, p_name text, p_color text, p_avatar text, p_emblem text)
returns uuid language plpgsql security definer set search_path = public as $$
declare r public.game_rooms; v_id uuid;
begin
  r := public._room_for_host(p_room);
  v_id := public._create_team(p_room, p_name, p_color, p_avatar, p_emblem, false);
  perform public._bump(p_room);
  return v_id;
end $$;

create or replace function public.host_update_team(p_team uuid, p_patch jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v_room uuid; r public.game_rooms;
begin
  select room_id into v_room from public.teams where id = p_team;
  r := public._room_for_host(v_room);
  if p_patch ? 'name' and not public._name_ok(p_patch->>'name') then raise exception 'NAME_NOT_ALLOWED'; end if;
  update public.teams set
    name   = coalesce(nullif(left(trim(p_patch->>'name'), 24), ''), name),
    color  = coalesce(p_patch->>'color', color),
    avatar = coalesce(p_patch->>'avatar', avatar),
    emblem = coalesce(p_patch->>'emblem', emblem)
  where id = p_team;
  perform public._bump(v_room);
end $$;

create or replace function public.host_delete_team(p_team uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_room uuid; r public.game_rooms;
begin
  select room_id into v_room from public.teams where id = p_team;
  r := public._room_for_host(v_room);
  delete from public.teams where id = p_team;
  perform public._bump(v_room);
end $$;

create or replace function public.host_assign_participant(p_participant uuid, p_team uuid, p_captain boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare v_room uuid; r public.game_rooms; v_max integer;
begin
  select room_id into v_room from public.participants where id = p_participant;
  r := public._room_for_host(v_room);
  perform public._leave_team(p_participant);
  if p_team is not null then
    if not exists (select 1 from public.teams where id = p_team and room_id = v_room) then raise exception 'TEAM_NOT_FOUND'; end if;
    if p_captain or not exists (select 1 from public.team_members where team_id = p_team) then
      update public.team_members set is_captain = false where team_id = p_team;
      insert into public.team_members (participant_id, team_id, room_id, is_captain) values (p_participant, p_team, v_room, true);
    else
      insert into public.team_members (participant_id, team_id, room_id, is_captain) values (p_participant, p_team, v_room, false);
    end if;
  end if;
  perform public._bump(v_room);
end $$;

create or replace function public.host_kick_participant(p_participant uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_room uuid; r public.game_rooms;
begin
  select room_id into v_room from public.participants where id = p_participant;
  r := public._room_for_host(v_room);
  perform public._leave_team(p_participant);
  delete from public.participants where id = p_participant;
  perform public._bump(v_room);
end $$;

-- Reparte equipos al azar o equilibrando generaciones (niños/jóvenes/adultos).
create or replace function public.host_shuffle_teams(p_room uuid, p_size integer, p_multigen boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare
  r public.game_rooms; v_players uuid[]; v_n integer; v_teams integer; v_ids uuid[] := '{}'; i integer; v_tid uuid;
  v_names text[] := array['Buñuelos Voladores','Natillas Ninja','Las Velitas Locas','Pandebonos Furiosos',
                          'Tamales Turbo','Arepas Galácticas','Los Aguinaldos','Farolitos Fugaces',
                          'Empanadas Épicas','Los Villancicos','Pesebre Power','Brevas Bravas'];
  v_colors text[] := array['#f5b82e','#e2363f','#1f9d6b','#3b82f6','#a855f7','#f97316','#14b8a6','#ec4899',
                           '#84cc16','#06b6d4','#eab308','#8b5cf6'];
  v_avatars text[] := array['bunuelo','natilla','velita','pandebono','tamal','arepa','estrella','farol','empanada','tiple','colibri','frailejon'];
  v_emblems text[] := array['star','flame','zap','crown','rocket','music','gamepad','snowflake','gift','heart','sparkles','trophy'];
begin
  r := public._room_for_host(p_room);
  if r.phase not in ('LOBBY','TEAM_SELECTION') then raise exception 'ONLY_BEFORE_START'; end if;
  if p_size < 1 or p_size > 4 then raise exception 'INVALID_SIZE'; end if;

  if p_multigen then
    -- Intercala generaciones para que cada equipo mezcle edades.
    select array_agg(id order by gen_rank, rnd) into v_players from (
      select id, random() as rnd,
             case generation when 'nino' then 0 when 'joven' then 1 when 'adulto' then 2 else 3 end as gen_rank
      from public.participants where room_id = p_room and role = 'player') x;
  else
    select array_agg(id order by random()) into v_players from public.participants where room_id = p_room and role = 'player';
  end if;
  v_n := coalesce(array_length(v_players, 1), 0);
  if v_n = 0 then return 0; end if;

  delete from public.teams where room_id = p_room;
  v_teams := greatest(1, ceil(v_n::numeric / p_size)::integer);
  for i in 1..v_teams loop
    v_tid := public._create_team(p_room, v_names[1 + ((i - 1) % 12)], v_colors[1 + ((i - 1) % 12)],
                                 v_avatars[1 + ((i - 1) % 12)], v_emblems[1 + ((i - 1) % 12)], p_size = 1);
    v_ids := v_ids || v_tid;
  end loop;
  -- Reparto en serpiente: el i-ésimo jugador va al equipo (i mod n).
  for i in 1..v_n loop
    insert into public.team_members (participant_id, team_id, room_id, is_captain)
    values (v_players[i], v_ids[1 + ((i - 1) % v_teams)], p_room, i <= v_teams);
  end loop;
  perform public._log(p_room, 'teams_shuffled', jsonb_build_object('teams', v_teams));
  perform public._bump(p_room);
  return v_teams;
end $$;

-- ---------------------------------------------------------------------
-- Música (controlada por el presentador, reproducida por la TV)
-- ---------------------------------------------------------------------
create or replace function public.host_set_music(p_room uuid, p_patch jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare r public.game_rooms;
begin
  r := public._room_for_host(p_room);
  update public.music_settings set
    track         = case when p_patch ? 'track' then nullif(p_patch->>'track', '') else track end,
    intensity     = coalesce((p_patch->>'intensity')::integer, intensity),
    master_volume = coalesce((p_patch->>'master_volume')::real, master_volume),
    music_volume  = coalesce((p_patch->>'music_volume')::real, music_volume),
    sfx_volume    = coalesce((p_patch->>'sfx_volume')::real, sfx_volume),
    muted         = coalesce((p_patch->>'muted')::boolean, muted),
    cue           = case when p_patch ? 'cue' then (p_patch->'cue') || jsonb_build_object('id', gen_random_uuid(), 'at', now()) else cue end,
    updated_at    = now()
  where room_id = p_room;
end $$;

-- ---------------------------------------------------------------------
-- Fin del juego y reconocimientos
-- ---------------------------------------------------------------------
create or replace function public._finish_game(p_room uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_max integer; v_team uuid;
begin
  delete from public.achievements where room_id = p_room;

  insert into public.achievements (room_id, team_id, award_key, title, description)
  select p_room, id, 'bunuelo_legendario', 'Buñuelo legendario', 'Campeones absolutos de la noche.'
  from public.teams where room_id = p_room order by score desc, correct_count desc limit 1;

  insert into public.achievements (room_id, team_id, award_key, title, description)
  select p_room, team_id, award, title, descr from (
    select distinct on (award) award, title, descr, team_id
    from (
      select 'cerebro_navidad' as award, 'Cerebro de la Navidad' as title, 'Más respuestas correctas en toda la partida.' as descr,
             tm.id as team_id, tm.correct_count::numeric as metric
      from public.teams tm where tm.room_id = p_room
      union all
      select x.award, x.title, x.descr, sb.team_id, count(*)::numeric
      from public.submissions sb
      join public.game_questions g on g.id = sb.game_question_id
      join (values ('leyenda_kpop','Leyenda del K-pop','Dominaron la arena K-pop.','kpop'),
                   ('maestro_gamer','Maestro gamer','Nadie les ganó en videojuegos.','videojuegos'),
                   ('parrandero_oficial','Parrandero oficial','Saben todo de la Navidad y de Colombia.','navidad'),
                   ('parrandero_oficial','Parrandero oficial','Saben todo de la Navidad y de Colombia.','colombia'),
                   ('rey_acertijos','Realeza de los acertijos','Los cerebros más afilados de la sala.','logica'))
        as x(award, title, descr, cat) on x.cat = g.category
      where sb.room_id = p_room and sb.is_correct and sb.team_scope
      group by x.award, x.title, x.descr, sb.team_id
      union all
      select 'equipo_revelacion', 'Equipo revelación', 'Más puntos en minijuegos de memoria, música y reflejos.',
             se.team_id, sum(se.delta)::numeric
      from public.score_events se join public.game_questions g on g.id = se.game_question_id
      where se.room_id = p_room and (g.kind in ('reflex','sequence') or g.category in ('memoria','musica','reflejos'))
      group by se.team_id
      union all
      select 'remontada', 'Remontada del año', 'Más puntos en el último tercio de la partida.',
             se.team_id, sum(se.delta)::numeric
      from public.score_events se join public.game_questions g on g.id = se.game_question_id
      where se.room_id = p_room
        and g.position > (select coalesce(max(position), 0) * 2 / 3 from public.game_questions where room_id = p_room)
      group by se.team_id
    ) m
    where metric > 0
    order by award, metric desc
  ) best;

  perform public._log(p_room, 'game_over', '{}'::jsonb);
end $$;

-- ---------------------------------------------------------------------
-- Banco de preguntas (edición e importación por presentadores)
-- ---------------------------------------------------------------------
create or replace function public.host_upsert_question(p_item jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare v_id text := p_item->>'id'; o jsonb; i integer := 0;
begin
  if not public.is_host() then raise exception 'NOT_HOST'; end if;
  if v_id is null or v_id !~ '^[A-Za-z0-9_-]{2,40}$' then raise exception 'INVALID_ID'; end if;
  insert into public.questions (id, category_id, kind, difficulty, prompt, explanation, time_limit_s, generation,
                                age_min, age_max, source, media, answer, pool, active, tags, created_by)
  values (v_id, p_item->>'category', coalesce(p_item->>'kind', 'mcq'), coalesce(p_item->>'difficulty', 'media'),
          p_item->>'prompt', coalesce(p_item->>'explanation', ''), coalesce((p_item->>'time_limit_s')::integer, 25),
          coalesce(p_item->>'generation', 'todas'), coalesce((p_item->>'age_min')::integer, 10),
          coalesce((p_item->>'age_max')::integer, 99), p_item->>'source', coalesce(p_item->'media', '{}'::jsonb),
          coalesce(p_item->'answer', '{}'::jsonb), coalesce(p_item->>'pool', 'main'),
          coalesce((p_item->>'active')::boolean, true),
          coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p_item->'tags', '[]'::jsonb)) x), '{}'),
          auth.uid())
  on conflict (id) do update set category_id = excluded.category_id, kind = excluded.kind, difficulty = excluded.difficulty,
          prompt = excluded.prompt, explanation = excluded.explanation, time_limit_s = excluded.time_limit_s,
          generation = excluded.generation, age_min = excluded.age_min, age_max = excluded.age_max, source = excluded.source,
          media = excluded.media, answer = excluded.answer, pool = excluded.pool, active = excluded.active, tags = excluded.tags,
          updated_at = now();
  if p_item ? 'options' then
    delete from public.question_options where question_id = v_id;
    for o in select * from jsonb_array_elements(p_item->'options') loop
      i := i + 1;
      insert into public.question_options (question_id, position, label, is_correct)
      values (v_id, i, o->>'label', coalesce((o->>'correct')::boolean, false));
    end loop;
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- Participantes
-- ---------------------------------------------------------------------
create or replace function public.join_room(p_code text, p_nickname text, p_avatar text, p_generation text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); r public.game_rooms; p public.participants; v_nick text := trim(p_nickname);
  v_team uuid;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into r from public.game_rooms where code = upper(trim(p_code));
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if r.status <> 'open' then raise exception 'ROOM_CLOSED'; end if;
  if char_length(v_nick) < 2 or char_length(v_nick) > 16 then raise exception 'BAD_NICKNAME'; end if;
  if not public._name_ok(v_nick) then raise exception 'NAME_NOT_ALLOWED'; end if;
  if p_generation is not null and p_generation not in ('nino','joven','adulto') then p_generation := null; end if;

  select * into p from public.participants where room_id = r.id and user_id = v_uid;
  if found then
    if exists (select 1 from public.participants where room_id = r.id and role = 'player'
               and lower(nickname) = lower(v_nick) and id <> p.id) then
      raise exception 'NICK_TAKEN';
    end if;
    update public.participants set nickname = v_nick, avatar = coalesce(nullif(p_avatar, ''), avatar), role = 'player',
           generation = coalesce(p_generation, generation), last_seen_at = now()
    where id = p.id returning * into p;
  else
    if exists (select 1 from public.participants where room_id = r.id and role = 'player' and lower(nickname) = lower(v_nick)) then
      raise exception 'NICK_TAKEN';
    end if;
    insert into public.participants (room_id, user_id, nickname, avatar, generation)
    values (r.id, v_uid, v_nick, coalesce(nullif(p_avatar, ''), 'bunuelo'), p_generation)
    returning * into p;
    perform public._log(r.id, 'join', jsonb_build_object('participant_id', p.id, 'nickname', v_nick, 'avatar', p.avatar));
  end if;

  select team_id into v_team from public.team_members where participant_id = p.id;
  -- En "todos contra todos" cada jugador es su propio equipo.
  if v_team is null and r.participation_mode = 'individual' then
    v_team := public._create_team(r.id, v_nick, (array['#f5b82e','#e2363f','#1f9d6b','#3b82f6','#a855f7','#f97316','#14b8a6','#ec4899'])[1 + floor(random() * 8)::integer],
                                  p.avatar, 'star', true);
    insert into public.team_members (participant_id, team_id, room_id, is_captain) values (p.id, v_team, r.id, true);
  elsif v_team is not null and r.participation_mode = 'individual' then
    update public.teams set avatar = p.avatar where id = v_team and is_solo;
  end if;
  perform public._bump(r.id);
  return jsonb_build_object('room_id', r.id, 'participant_id', p.id, 'team_id', v_team, 'code', r.code);
end $$;

create or replace function public.join_as_tv(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); r public.game_rooms;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into r from public.game_rooms where code = upper(trim(p_code));
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  insert into public.participants (room_id, user_id, role, nickname)
  values (r.id, v_uid, 'tv', 'Pantalla')
  on conflict (room_id, user_id) do update set last_seen_at = now();
  return r.id;
end $$;

create or replace function public.create_team(p_room uuid, p_name text, p_color text, p_avatar text, p_emblem text)
returns uuid language plpgsql security definer set search_path = public as $$
declare p public.participants; r public.game_rooms; s public.game_settings; v_id uuid;
begin
  p := public._me(p_room);
  select * into r from public.game_rooms where id = p_room;
  select * into s from public.game_settings where room_id = p_room;
  if r.participation_mode in ('individual','aleatorio') or not s.players_create_teams then raise exception 'TEAMS_LOCKED'; end if;
  if r.phase not in ('LOBBY','TEAM_SELECTION') then raise exception 'ONLY_BEFORE_START'; end if;
  perform public._leave_team(p.id);
  v_id := public._create_team(p_room, p_name, p_color, p_avatar, p_emblem, false);
  insert into public.team_members (participant_id, team_id, room_id, is_captain) values (p.id, v_id, p_room, true);
  perform public._log(p_room, 'team_created', jsonb_build_object('team_id', v_id));
  perform public._bump(p_room);
  return v_id;
end $$;

create or replace function public.join_team(p_team uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_room uuid; p public.participants; r public.game_rooms; s public.game_settings; v_count integer;
begin
  select room_id into v_room from public.teams where id = p_team;
  if v_room is null then raise exception 'TEAM_NOT_FOUND'; end if;
  p := public._me(v_room);
  select * into r from public.game_rooms where id = v_room;
  select * into s from public.game_settings where room_id = v_room;
  if r.participation_mode in ('individual','aleatorio') then raise exception 'TEAMS_LOCKED'; end if;
  if exists (select 1 from public.team_members where participant_id = p.id and team_id = p_team) then return; end if;
  -- Bloqueo para evitar que dos personas ocupen el último cupo a la vez.
  perform 1 from public.teams where id = p_team for update;
  select count(*) into v_count from public.team_members where team_id = p_team;
  if v_count >= s.team_max then raise exception 'TEAM_FULL'; end if;
  perform public._leave_team(p.id);
  insert into public.team_members (participant_id, team_id, room_id, is_captain) values (p.id, p_team, v_room, v_count = 0);
  perform public._bump(v_room);
end $$;

create or replace function public.leave_team(p_room uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p public.participants; r public.game_rooms;
begin
  p := public._me(p_room);
  select * into r from public.game_rooms where id = p_room;
  if r.participation_mode = 'individual' then raise exception 'TEAMS_LOCKED'; end if;
  perform public._leave_team(p.id);
  perform public._bump(p_room);
end $$;

-- Si el capitán se desconecta (más de 40 s sin señal), otro integrante puede tomar el control.
create or replace function public.claim_captain(p_room uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare p public.participants; v_team uuid; v_cap uuid; v_seen timestamptz;
begin
  p := public._me(p_room);
  select team_id into v_team from public.team_members where participant_id = p.id;
  if v_team is null then raise exception 'NO_TEAM'; end if;
  select tm.participant_id, pa.last_seen_at into v_cap, v_seen
  from public.team_members tm join public.participants pa on pa.id = tm.participant_id
  where tm.team_id = v_team and tm.is_captain;
  if v_cap = p.id then return true; end if;
  if v_cap is not null and v_seen > now() - interval '40 seconds' then raise exception 'CAPTAIN_ACTIVE'; end if;
  update public.team_members set is_captain = false where team_id = v_team;
  update public.team_members set is_captain = true where participant_id = p.id;
  perform public._bump(p_room);
  return true;
end $$;

create or replace function public.heartbeat(p_room uuid) returns timestamptz
language plpgsql security definer set search_path = public as $$
begin
  update public.participants set last_seen_at = now() where room_id = p_room and user_id = auth.uid();
  return now();
end $$;

create or replace function public.submit_answer(p_gq uuid, p_answer jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  gq public.game_questions; p public.participants; v_team uuid; v_captain boolean; v_existing public.submissions;
  v_extra integer := 0; v_elapsed integer; v_r public.game_rooms; v_allowed boolean;
begin
  select * into gq from public.game_questions where id = p_gq;
  if not found then raise exception 'QUESTION_NOT_FOUND'; end if;
  p := public._me(gq.room_id);
  select team_id, is_captain into v_team, v_captain from public.team_members where participant_id = p.id;
  if v_team is null then raise exception 'NO_TEAM'; end if;
  if gq.status <> 'active' then raise exception 'QUESTION_NOT_ACTIVE'; end if;
  select * into v_r from public.game_rooms where id = gq.room_id;
  if v_r.current_game_question_id is distinct from gq.id then raise exception 'QUESTION_NOT_ACTIVE'; end if;

  if exists (select 1 from public.powerup_uses where team_id = v_team and game_question_id = gq.id and powerup_id = 'tiempo') then
    v_extra := 10;
  end if;
  -- 1,5 s de gracia para compensar la latencia de red.
  if not v_r.paused and now() > gq.closes_at + make_interval(secs => v_extra + 1.5) then
    raise exception 'TIME_UP';
  end if;
  if gq.kind = 'challenge' then raise exception 'NO_ANSWER_NEEDED'; end if;
  if gq.scope = 'team' and not v_captain then raise exception 'NOT_CAPTAIN'; end if;

  -- Validación de forma según el tipo de pregunta.
  if gq.kind in ('mcq','majority') then
    v_allowed := exists (select 1 from jsonb_array_elements(gq.options) o where o->>'id' = p_answer->>'option')
                 and not (gq.removed_options ? (p_answer->>'option'));
    if not v_allowed then raise exception 'INVALID_OPTION'; end if;
  elsif gq.kind = 'mutual' then
    if coalesce(gq.media->>'subtype', 'pick') = 'who' then
      v_allowed := exists (select 1 from public.team_members where team_id = v_team and participant_id::text = p_answer->>'option');
    else
      v_allowed := exists (select 1 from jsonb_array_elements(gq.options) o where o->>'id' = p_answer->>'option');
    end if;
    if not v_allowed then raise exception 'INVALID_OPTION'; end if;
  elsif gq.kind = 'text' then
    if coalesce(char_length(p_answer->>'text'), 0) not between 1 and 80 then raise exception 'INVALID_TEXT'; end if;
  elsif gq.kind = 'number' then
    if jsonb_typeof(p_answer->'value') <> 'number' then raise exception 'INVALID_NUMBER'; end if;
  elsif gq.kind = 'sequence' then
    if jsonb_typeof(p_answer->'seq') <> 'array' or jsonb_array_length(p_answer->'seq') > 24 then raise exception 'INVALID_SEQUENCE'; end if;
  elsif gq.kind = 'reflex' then
    if jsonb_typeof(p_answer->'ms') <> 'number' then raise exception 'INVALID_REFLEX'; end if;
  end if;

  v_elapsed := greatest(0, (extract(epoch from now() - gq.opened_at) * 1000)::integer - gq.paused_ms
               - case when gq.paused_at is not null then (extract(epoch from now() - gq.paused_at) * 1000)::integer else 0 end);

  if gq.scope = 'team' then
    select * into v_existing from public.submissions where game_question_id = gq.id and team_id = v_team and team_scope;
  else
    select * into v_existing from public.submissions where game_question_id = gq.id and participant_id = p.id;
  end if;

  if found then
    if v_existing.answer = p_answer then
      return jsonb_build_object('ok', true, 'revision', v_existing.revision, 'duplicate', true);
    end if;
    -- Milagro navideño: una sola corrección antes del cierre.
    if gq.modifiers @> '[{"type":"milagro"}]' and v_existing.revision = 0 then
      update public.submissions set answer = p_answer, revision = 1, submitted_at = now(), elapsed_ms = v_elapsed,
             participant_id = p.id
      where id = v_existing.id;
      return jsonb_build_object('ok', true, 'revision', 1);
    end if;
    raise exception 'ALREADY_ANSWERED';
  end if;

  begin
    insert into public.submissions (game_question_id, room_id, team_id, participant_id, team_scope, answer, elapsed_ms)
    values (gq.id, gq.room_id, v_team, p.id, gq.scope = 'team', p_answer, v_elapsed);
  exception when unique_violation then
    raise exception 'ALREADY_ANSWERED';
  end;

  update public.game_questions set answer_count = answer_count + 1,
         answered_team_ids = case when v_team = any(answered_team_ids) then answered_team_ids else answered_team_ids || v_team end
  where id = gq.id;
  update public.participants set last_seen_at = now() where id = p.id;
  return jsonb_build_object('ok', true, 'revision', 0);
end $$;

create or replace function public.use_powerup(p_gq uuid, p_powerup text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare gq public.game_questions; p public.participants; v_team uuid; v_captain boolean; v_left integer;
        v_key jsonb; v_removed jsonb := '[]'::jsonb; v_meta jsonb := '{}'::jsonb;
begin
  select * into gq from public.game_questions where id = p_gq;
  if not found then raise exception 'QUESTION_NOT_FOUND'; end if;
  p := public._me(gq.room_id);
  select team_id, is_captain into v_team, v_captain from public.team_members where participant_id = p.id;
  if v_team is null then raise exception 'NO_TEAM'; end if;
  if not v_captain then raise exception 'NOT_CAPTAIN'; end if;
  if gq.status <> 'active' then raise exception 'QUESTION_NOT_ACTIVE'; end if;
  if gq.special is not null then raise exception 'NOT_IN_FINAL'; end if;
  if gq.kind in ('challenge','reflex','mutual','majority') then raise exception 'NOT_FOR_THIS_KIND'; end if;
  if p_powerup = 'mitad' and (gq.kind <> 'mcq' or jsonb_array_length(gq.options) < 3) then raise exception 'NOT_FOR_THIS_KIND'; end if;
  if exists (select 1 from public.submissions where game_question_id = gq.id and team_id = v_team and team_scope) then
    raise exception 'ALREADY_ANSWERED';
  end if;

  select uses_left into v_left from public.team_powerups where team_id = v_team and powerup_id = p_powerup for update;
  if coalesce(v_left, 0) <= 0 then raise exception 'NO_USES_LEFT'; end if;

  if p_powerup = 'mitad' then
    select answer into v_key from public.game_question_keys where game_question_id = gq.id;
    select coalesce(jsonb_agg(id), '[]'::jsonb) into v_removed from (
      select o->>'id' as id from jsonb_array_elements(gq.options) o
      where not (coalesce(v_key->'correct', '[]'::jsonb) ? (o->>'id')) and not (gq.removed_options ? (o->>'id'))
      order by random() limit 2) x;
    v_meta := jsonb_build_object('removed', v_removed);
  elsif p_powerup = 'tiempo' then
    v_meta := jsonb_build_object('extra_s', 10);
  end if;

  begin
    insert into public.powerup_uses (room_id, team_id, game_question_id, powerup_id, meta)
    values (gq.room_id, v_team, gq.id, p_powerup, v_meta);
  exception when unique_violation then
    raise exception 'ALREADY_USED';
  end;
  update public.team_powerups set uses_left = uses_left - 1 where team_id = v_team and powerup_id = p_powerup;
  perform public._log(gq.room_id, 'powerup', jsonb_build_object('team_id', v_team, 'powerup', p_powerup));
  return v_meta || jsonb_build_object('powerup', p_powerup);
end $$;

create or replace function public.place_bet(p_room uuid, p_amount integer) returns integer
language plpgsql security definer set search_path = public as $$
declare p public.participants; r public.game_rooms; v_team uuid; v_captain boolean; v_score integer; v_max integer;
begin
  p := public._me(p_room);
  select * into r from public.game_rooms where id = p_room;
  if r.phase <> 'FINAL_BET' then raise exception 'NOT_BETTING_TIME'; end if;
  select team_id, is_captain into v_team, v_captain from public.team_members where participant_id = p.id;
  if v_team is null then raise exception 'NO_TEAM'; end if;
  if not v_captain then raise exception 'NOT_CAPTAIN'; end if;
  select score into v_score from public.teams where id = v_team;
  v_max := greatest(0, floor(v_score * 0.5))::integer;
  if p_amount < 0 or p_amount > v_max then raise exception 'INVALID_BET'; end if;
  insert into public.final_bets (room_id, team_id, amount, placed_by)
  values (p_room, v_team, p_amount, p.id)
  on conflict (room_id, team_id) do update set amount = excluded.amount, placed_by = excluded.placed_by, locked_at = now()
  where not public.final_bets.revealed;
  update public.teams set bet_locked = true where id = v_team;
  perform public._bump(p_room);
  return p_amount;
end $$;

-- Secreto de un reto presencial (p. ej. palabra de mímica): solo para quien actúa y el presentador.
create or replace function public.get_challenge_secret(p_gq uuid) returns text
language plpgsql security definer set search_path = public as $$
declare gq public.game_questions; v_me uuid;
begin
  select * into gq from public.game_questions where id = p_gq;
  if not found then return null; end if;
  if public.is_room_host(gq.room_id) then
    return (select answer->>'secret' from public.game_question_keys where game_question_id = p_gq);
  end if;
  v_me := public.my_participant_id(gq.room_id);
  if v_me is not null and (gq.media->>'performer_id') = v_me::text and gq.status in ('preview','active') then
    return (select answer->>'secret' from public.game_question_keys where game_question_id = p_gq);
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------------
-- Permisos de ejecución
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.server_time(), public.is_host(), public.is_room_host(uuid), public.is_room_member(uuid), public.can_view_room(uuid),
  public.my_participant_id(uuid), public.my_team_id(uuid),
  public.host_create_room(text, text, text, jsonb, text[]), public.host_update_settings(uuid, jsonb),
  public.host_set_rounds(uuid, text[]), public.host_set_phase(uuid, text, integer), public.host_start_round(uuid, uuid),
  public.host_present_question(uuid, text, jsonb, jsonb), public.host_open_question(uuid), public.host_close_question(uuid),
  public.host_pause(uuid), public.host_resume(uuid), public.host_adjust_time(uuid, integer),
  public.host_reveal_question(uuid), public.host_award_points(uuid, uuid, integer, text, text),
  public.host_trigger_event(uuid, text, jsonb, boolean), public.host_create_team(uuid, text, text, text, text),
  public.host_update_team(uuid, jsonb), public.host_delete_team(uuid), public.host_assign_participant(uuid, uuid, boolean),
  public.host_kick_participant(uuid), public.host_shuffle_teams(uuid, integer, boolean), public.host_set_music(uuid, jsonb),
  public.host_upsert_question(jsonb),
  public.join_room(text, text, text, text), public.join_as_tv(text), public.create_team(uuid, text, text, text, text),
  public.join_team(uuid), public.leave_team(uuid), public.claim_captain(uuid), public.heartbeat(uuid),
  public.submit_answer(uuid, jsonb), public.use_powerup(uuid, text), public.place_bet(uuid, integer),
  public.get_challenge_secret(uuid)
to authenticated;
