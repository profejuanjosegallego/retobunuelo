-- Equipos de una sola persona.
-- "¿Qué tanto nos conocemos?" puntúa coincidencias dentro del equipo, imposible con un
-- integrante. Si ningún equipo tiene dos o más personas, la pregunta se juega como en el
-- modo individual: adivinar lo que dirá la mayoría. Las preguntas "quién" (que eligen a
-- un compañero) no tienen sentido sin compañeros y se rechazan.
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
      if r.participation_mode = 'individual' or not exists (
           select 1 from public.team_members tm where tm.room_id = p_room
           group by tm.team_id having count(*) >= 2) then
        if coalesce(q.answer->>'subtype', 'pick') = 'who' then raise exception 'NEEDS_PARTNERS'; end if;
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
