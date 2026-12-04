-- =====================================================================
-- La Batalla del Buñuelo — Esquema relacional
-- Migración 0001: tablas, índices y restricciones
-- =====================================================================

-- gen_random_uuid() es nativo desde PostgreSQL 13 (no requiere extensiones).

-- ---------------------------------------------------------------------
-- Presentadores (usuarios autenticados con correo, no anónimos)
-- ---------------------------------------------------------------------
create table if not exists public.hosts (
  id            uuid primary key references auth.users(id) on delete cascade,
  display_name  text not null default 'Presentador',
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Salas de juego
-- ---------------------------------------------------------------------
create table if not exists public.game_rooms (
  id                        uuid primary key default gen_random_uuid(),
  code                      text not null unique check (code ~ '^[A-Z0-9]{5}$'),
  host_id                   uuid not null references public.hosts(id) on delete cascade,
  title                     text not null default 'La Batalla del Buñuelo' check (char_length(title) between 1 and 80),
  participation_mode        text not null default 'individual' check (participation_mode in
                              ('individual','madres_hijas','parejas','amigos','aleatorio','multigeneracional','personalizado')),
  preset                    text not null default 'parranda' check (preset in
                              ('expres','parranda','familiar','legendario','infinito','personalizado')),
  phase                     text not null default 'LOBBY' check (phase in
                              ('LOBBY','TEAM_SELECTION','ROUND_INTRO','QUESTION_PREVIEW','QUESTION_ACTIVE',
                               'QUESTION_CLOSED','ANSWER_REVEAL','LEADERBOARD','SPECIAL_EVENT','ROUND_COMPLETE',
                               'FINAL_BET','GAME_OVER')),
  phase_started_at          timestamptz not null default now(),
  phase_deadline            timestamptz,
  paused                    boolean not null default false,
  paused_remaining_ms       integer,
  current_round_id          uuid,
  current_game_question_id  uuid,
  active_event              jsonb,
  armed_events              jsonb not null default '[]'::jsonb,
  status                    text not null default 'open' check (status in ('open','finished','archived')),
  version                   integer not null default 1,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);
create index if not exists game_rooms_host_idx on public.game_rooms(host_id, created_at desc);

create table if not exists public.game_settings (
  room_id             uuid primary key references public.game_rooms(id) on delete cascade,
  speed_bonus         boolean not null default true,
  default_time_s      integer not null default 25 check (default_time_s between 5 and 300),
  difficulty_mix      jsonb not null default '{"facil":15,"media":35,"dificil":35,"experta":15}'::jsonb,
  team_max            integer not null default 4 check (team_max between 1 and 4),
  players_create_teams boolean not null default true,
  random_events       boolean not null default true,
  questions_per_round integer not null default 5 check (questions_per_round between 1 and 50),
  updated_at          timestamptz not null default now()
);

create table if not exists public.game_rounds (
  id                uuid primary key default gen_random_uuid(),
  room_id           uuid not null references public.game_rooms(id) on delete cascade,
  round_key         text not null,
  position          integer not null,
  status            text not null default 'pending' check (status in ('pending','active','done')),
  questions_planned integer not null default 5,
  created_at        timestamptz not null default now(),
  unique (room_id, position)
);
create index if not exists game_rounds_room_idx on public.game_rounds(room_id);

-- ---------------------------------------------------------------------
-- Equipos y participantes
-- ---------------------------------------------------------------------
create table if not exists public.teams (
  id             uuid primary key default gen_random_uuid(),
  room_id        uuid not null references public.game_rooms(id) on delete cascade,
  name           text not null check (char_length(name) between 2 and 24),
  color          text not null default '#f5b82e' check (color ~ '^#[0-9a-fA-F]{6}$'),
  avatar         text not null default 'bunuelo',
  emblem         text not null default 'star',
  is_solo        boolean not null default false,
  score          integer not null default 0,
  streak         integer not null default 0,
  best_streak    integer not null default 0,
  correct_count  integer not null default 0,
  bet_locked     boolean not null default false,
  created_at     timestamptz not null default now()
);
create unique index if not exists teams_room_name_uq on public.teams(room_id, lower(name));
create index if not exists teams_room_idx on public.teams(room_id);

create table if not exists public.participants (
  id            uuid primary key default gen_random_uuid(),
  room_id       uuid not null references public.game_rooms(id) on delete cascade,
  user_id       uuid not null,
  role          text not null default 'player' check (role in ('player','tv')),
  nickname      text not null check (char_length(nickname) between 2 and 24),
  avatar        text not null default 'bunuelo',
  generation    text check (generation in ('nino','joven','adulto')),
  last_seen_at  timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  unique (room_id, user_id)
);
create unique index if not exists participants_room_nick_uq on public.participants(room_id, lower(nickname)) where role = 'player';
create index if not exists participants_user_idx on public.participants(user_id);

create table if not exists public.team_members (
  participant_id  uuid primary key references public.participants(id) on delete cascade,
  team_id         uuid not null references public.teams(id) on delete cascade,
  room_id         uuid not null references public.game_rooms(id) on delete cascade,
  is_captain      boolean not null default false,
  joined_at       timestamptz not null default now()
);
create unique index if not exists team_members_one_captain on public.team_members(team_id) where is_captain;
create index if not exists team_members_room_idx on public.team_members(room_id);
create index if not exists team_members_team_idx on public.team_members(team_id);

-- ---------------------------------------------------------------------
-- Banco de preguntas (solo visible para presentadores)
-- ---------------------------------------------------------------------
create table if not exists public.categories (
  id          text primary key,
  name        text not null,
  description text not null default ''
);

create table if not exists public.questions (
  id            text primary key,
  category_id   text not null references public.categories(id),
  kind          text not null check (kind in ('mcq','text','number','mutual','challenge')),
  difficulty    text not null check (difficulty in ('facil','media','dificil','experta')),
  prompt        text not null check (char_length(prompt) between 3 and 500),
  explanation   text not null default '',
  time_limit_s  integer not null default 25 check (time_limit_s between 5 and 300),
  generation    text not null default 'todas' check (generation in ('todas','adultos','jovenes','ninos')),
  age_min       integer not null default 10,
  age_max       integer not null default 99,
  source        text,
  media         jsonb not null default '{}'::jsonb,
  answer        jsonb not null default '{}'::jsonb,
  pool          text not null default 'main' check (pool in ('main','practice')),
  active        boolean not null default true,
  tags          text[] not null default '{}',
  created_by    uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists questions_cat_idx on public.questions(category_id, difficulty) where active;

create table if not exists public.question_options (
  id           uuid primary key default gen_random_uuid(),
  question_id  text not null references public.questions(id) on delete cascade,
  position     integer not null,
  label        text not null check (char_length(label) between 1 and 160),
  is_correct   boolean not null default false,
  unique (question_id, position)
);

-- ---------------------------------------------------------------------
-- Preguntas jugadas en una sala (copia pública, SIN respuesta correcta)
-- ---------------------------------------------------------------------
create table if not exists public.game_questions (
  id                  uuid primary key default gen_random_uuid(),
  room_id             uuid not null references public.game_rooms(id) on delete cascade,
  round_id            uuid references public.game_rounds(id) on delete set null,
  position            integer not null,
  source_question_id  text references public.questions(id) on delete set null,
  kind                text not null check (kind in ('mcq','text','number','sequence','reflex','mutual','majority','challenge')),
  scope               text not null default 'team' check (scope in ('team','participant')),
  special             text check (special in ('final','tiebreak')),
  category            text not null default 'general',
  difficulty          text not null default 'media',
  prompt              text not null,
  options             jsonb not null default '[]'::jsonb,
  media               jsonb not null default '{}'::jsonb,
  time_limit_s        integer not null default 25 check (time_limit_s between 3 and 600),
  points_base         integer not null default 1000,
  status              text not null default 'preview' check (status in ('preview','active','closed','revealed')),
  opened_at           timestamptz,
  closes_at           timestamptz,
  paused_at           timestamptz,
  paused_ms           integer not null default 0,
  removed_options     jsonb not null default '[]'::jsonb,
  modifiers           jsonb not null default '[]'::jsonb,
  answer_count        integer not null default 0,
  answered_team_ids   uuid[] not null default '{}',
  reveal              jsonb,
  created_at          timestamptz not null default now(),
  unique (room_id, position)
);
create index if not exists game_questions_room_idx on public.game_questions(room_id, position);

-- La clave de respuesta vive aparte y solo el presentador de la sala puede leerla.
create table if not exists public.game_question_keys (
  game_question_id  uuid primary key references public.game_questions(id) on delete cascade,
  room_id           uuid not null references public.game_rooms(id) on delete cascade,
  answer            jsonb not null
);

alter table public.game_rooms
  drop constraint if exists game_rooms_current_gq_fk;
alter table public.game_rooms
  add constraint game_rooms_current_gq_fk foreign key (current_game_question_id)
  references public.game_questions(id) on delete set null;
alter table public.game_rooms
  drop constraint if exists game_rooms_current_round_fk;
alter table public.game_rooms
  add constraint game_rooms_current_round_fk foreign key (current_round_id)
  references public.game_rounds(id) on delete set null;

-- ---------------------------------------------------------------------
-- Respuestas
-- ---------------------------------------------------------------------
create table if not exists public.submissions (
  id                uuid primary key default gen_random_uuid(),
  game_question_id  uuid not null references public.game_questions(id) on delete cascade,
  room_id           uuid not null references public.game_rooms(id) on delete cascade,
  team_id           uuid not null references public.teams(id) on delete cascade,
  participant_id    uuid not null references public.participants(id) on delete cascade,
  team_scope        boolean not null default true,
  answer            jsonb not null,
  submitted_at      timestamptz not null default now(),
  elapsed_ms        integer not null default 0,
  revision          integer not null default 0,
  is_correct        boolean,
  points            integer,
  unique (game_question_id, participant_id)
);
-- Una sola respuesta por equipo cuando la pregunta es de equipo.
create unique index if not exists submissions_team_once on public.submissions(game_question_id, team_id) where team_scope;
create index if not exists submissions_room_idx on public.submissions(room_id);

-- ---------------------------------------------------------------------
-- Auditoría de puntos
-- ---------------------------------------------------------------------
create table if not exists public.score_events (
  id                uuid primary key default gen_random_uuid(),
  room_id           uuid not null references public.game_rooms(id) on delete cascade,
  team_id           uuid not null references public.teams(id) on delete cascade,
  game_question_id  uuid references public.game_questions(id) on delete set null,
  delta             integer not null,
  reason            text not null,
  meta              jsonb not null default '{}'::jsonb,
  created_by        uuid,
  idempotency_key   text unique,
  created_at        timestamptz not null default now()
);
create index if not exists score_events_room_idx on public.score_events(room_id, created_at);

-- ---------------------------------------------------------------------
-- Comodines
-- ---------------------------------------------------------------------
create table if not exists public.powerups (
  id            text primary key,
  name          text not null,
  description   text not null,
  default_uses  integer not null default 1
);

create table if not exists public.team_powerups (
  team_id     uuid not null references public.teams(id) on delete cascade,
  room_id     uuid not null references public.game_rooms(id) on delete cascade,
  powerup_id  text not null references public.powerups(id),
  uses_left   integer not null default 1 check (uses_left >= 0),
  primary key (team_id, powerup_id)
);
create index if not exists team_powerups_room_idx on public.team_powerups(room_id);

create table if not exists public.powerup_uses (
  id                uuid primary key default gen_random_uuid(),
  room_id           uuid not null references public.game_rooms(id) on delete cascade,
  team_id           uuid not null references public.teams(id) on delete cascade,
  game_question_id  uuid not null references public.game_questions(id) on delete cascade,
  powerup_id        text not null references public.powerups(id),
  meta              jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now(),
  unique (team_id, game_question_id, powerup_id)
);

-- ---------------------------------------------------------------------
-- Apuestas finales
-- ---------------------------------------------------------------------
create table if not exists public.final_bets (
  room_id       uuid not null references public.game_rooms(id) on delete cascade,
  team_id       uuid not null references public.teams(id) on delete cascade,
  amount        integer not null check (amount >= 0),
  placed_by     uuid references public.participants(id) on delete set null,
  locked_at     timestamptz not null default now(),
  revealed      boolean not null default false,
  result_delta  integer,
  primary key (room_id, team_id)
);

-- ---------------------------------------------------------------------
-- Bitácora, reconocimientos y música
-- ---------------------------------------------------------------------
create table if not exists public.game_events (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.game_rooms(id) on delete cascade,
  type        text not null,
  payload     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists game_events_room_idx on public.game_events(room_id, created_at desc);

create table if not exists public.achievements (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references public.game_rooms(id) on delete cascade,
  team_id      uuid not null references public.teams(id) on delete cascade,
  award_key    text not null,
  title        text not null,
  description  text not null default '',
  created_at   timestamptz not null default now(),
  unique (room_id, award_key)
);

create table if not exists public.music_settings (
  room_id         uuid primary key references public.game_rooms(id) on delete cascade,
  track           text,
  intensity       integer not null default 1 check (intensity between 0 and 3),
  master_volume   real not null default 0.8 check (master_volume between 0 and 1),
  music_volume    real not null default 0.7 check (music_volume between 0 and 1),
  sfx_volume      real not null default 0.9 check (sfx_volume between 0 and 1),
  muted           boolean not null default false,
  cue             jsonb,
  updated_at      timestamptz not null default now()
);
