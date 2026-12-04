-- Migración 0008: contenido para niñas y familias, y equipos "mamá e hija".
-- 1. Categorías nuevas del banco (novelas/farándula y series infantiles).
-- 2. Marca "Somos mamá e hija" en los equipos (la pone el capitán antes de empezar).
-- 3. "¿Qué tanto nos conocemos?" con equipos de una persona en salas mixtas: en preguntas de
--    elección no pueden coincidir consigo mismos, así que ganan si eligen lo que eligió la
--    mayoría de la sala (espejo en src/game/scoring.ts: soloMutualPoints).

insert into public.categories (id, name, description) values
  ('farandula', 'Novelas, música y farándula', 'Telenovelas colombianas, realities, famosos y música pop y urbana.'),
  ('infantil',  'Pantalla de niñas',           'Series, películas y personajes para niñas y niños de 6 a 13 años.')
on conflict (id) do update set name = excluded.name, description = excluded.description;

alter table public.teams add column if not exists is_family boolean not null default false;

create or replace function public.set_team_family(p_team uuid, p_value boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_room uuid; p public.participants; r public.game_rooms;
begin
  select room_id into v_room from public.teams where id = p_team;
  if v_room is null then raise exception 'TEAM_NOT_FOUND'; end if;
  p := public._me(v_room);
  select * into r from public.game_rooms where id = v_room;
  if r.phase not in ('LOBBY','TEAM_SELECTION') then raise exception 'ONLY_BEFORE_START'; end if;
  if not exists (select 1 from public.team_members where team_id = p_team and participant_id = p.id and is_captain) then
    raise exception 'NOT_CAPTAIN';
  end if;
  update public.teams set is_family = coalesce(p_value, false) where id = p_team;
  perform public._log(v_room, 'team_family', jsonb_build_object('team_id', p_team, 'value', coalesce(p_value, false)));
  perform public._bump(v_room);
end $$;
revoke execute on function public.set_team_family(uuid, boolean) from public, anon;
grant execute on function public.set_team_family(uuid, boolean) to authenticated;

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
    -- Equipos de una persona en preguntas de elección: aciertan si eligen lo de la mayoría de la sala.
    if coalesce(gq.media->>'subtype', 'pick') = 'pick' then
      select coalesce(jsonb_agg(c.opt), '[]'::jsonb) into v_majority from (
        select answer->>'option' as opt, count(*) as n from public.submissions where game_question_id = gq.id group by 1
      ) c where c.n = (select max(n2) from (select count(*) as n2 from public.submissions
                                            where game_question_id = gq.id group by answer->>'option') m);
      update _res set base = case when v_majority ? (sb.answer->>'option') then 1000 else 0 end,
                      correct = v_majority ? (sb.answer->>'option')
      from public.submissions sb
      where sb.game_question_id = gq.id and sb.team_id = _res.team_id
        and (select count(*) from public.team_members tm where tm.team_id = _res.team_id) = 1;
    end if;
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
