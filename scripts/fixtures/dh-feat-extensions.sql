-- Empty sources for the integrated DH Feats fixture. The per-game database
-- tests run the full game protocols, including real permissions and receipts.
alter table public.clubs add column if not exists status text default 'active';
create table if not exists public.platform_assets (
  id uuid primary key default gen_random_uuid(), slug text unique, is_active boolean default true
);

-- Shared worlds and league
create table public.vacancy_action_receipts (
  club_id uuid, member_id uuid, request_id uuid, action jsonb,
  accepted_at timestamptz default clock_timestamp(), primary key(club_id,member_id,request_id)
);
create table public.landfall_receipts (
  club_id uuid, member_id uuid, request_id uuid, action jsonb,
  created_at timestamptz default now(), primary key(club_id,member_id,request_id)
);
create table public.csf_seasons (id uuid primary key default gen_random_uuid(), club_id uuid);
create table public.csf_entries (
  season_id uuid, team_id uuid, coach_id uuid,
  cpu boolean default false, caretaker boolean default false, primary key(season_id,team_id)
);
create table public.csf_fixtures (
  id uuid primary key default gen_random_uuid(), season_id uuid, stage text,
  home_id uuid, away_id uuid, home_score integer, away_score integer,
  status text default 'scheduled', forfeit boolean default false, final_at timestamptz, winner_id uuid
);
create table public.csf_plans (
  fixture_id uuid, team_id uuid, locked boolean default false, frozen jsonb, primary key(fixture_id,team_id)
);
create table public.csf_audit (season_id uuid, team_id uuid, action text);

-- Ranked arcade and Vaultbound
create table public.arcade_rulesets (
  game_key text, ruleset_version text, tick_rate integer, primary key(game_key,ruleset_version)
);
create table public.arcade_daily_courses (id uuid primary key default gen_random_uuid(), course_date date);
create table public.arcade_run_sessions (
  id uuid primary key default gen_random_uuid(), user_id uuid, club_id uuid,
  game_key text, ruleset_version text, challenge_id uuid, status text default 'started',
  started_at timestamptz default now(), verified_at timestamptz
);
create table public.arcade_scores (
  id uuid primary key default gen_random_uuid(), run_id uuid unique,
  user_id uuid, club_id uuid, game_key text, ruleset_version text, challenge_id uuid,
  score bigint, wave integer, kills integer, aces integer, simulation_ticks integer,
  summary jsonb, achieved_at timestamptz
);
create table public.lockbox_adventure_books (
  club_id uuid, member_id uuid, best smallint[] default '{}', daily_count integer default 0,
  primary key(club_id,member_id)
);

-- Club channels and Everlist
create table public.channels (
  id uuid primary key default gen_random_uuid(), club_id uuid,
  channel_type text default 'general', archived_at timestamptz
);
create table public.messages (
  id uuid primary key default gen_random_uuid(), channel_id uuid, user_id uuid, club_id uuid, content text
);
create table public.message_reactions (
  id uuid primary key default gen_random_uuid(), message_id uuid, user_id uuid, club_id uuid
);
create table public.media_lists_ratings (
  entry_id uuid primary key default gen_random_uuid(), club_id uuid, user_id uuid,
  category text, external_id text, review text default '', created_at timestamptz default now(),
  unique(club_id,user_id,category,external_id)
);
