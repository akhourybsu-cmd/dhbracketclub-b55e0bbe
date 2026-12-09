-- Pick'em uses the current scheduled kickoff. Existing RLS policies and the
-- featured tiebreaker call is_pick_unlocked; Crazy Chain has its own deadline.
begin;
create or replace function public.is_pick_unlocked(_game_id uuid)
returns boolean language sql stable security definer set search_path = public,pg_temp as $$
  select exists (
    select from public.nfl_games
    where id = _game_id and status = 'scheduled' and kickoff_at > statement_timestamp()
  )
$$;

create or replace function public.nfl_week_lock_at(_week_id uuid)
returns timestamptz language sql stable security definer set search_path = public,pg_temp as $$
  select coalesce(min(kickoff_at) filter (where public.is_pick_unlocked(id)), max(kickoff_at))
  from public.nfl_games where week_id = _week_id
$$;

create or replace function public.guard_nfl_pick_write()
returns trigger language plpgsql security definer set search_path = public,pg_temp as $$
declare game public.nfl_games%rowtype;
begin
  if coalesce(auth.role(),'')='service_role' then return new; end if;
  select * into game from public.nfl_games where id=new.game_id for share;
  if not coalesce(public.is_pick_unlocked(new.game_id),false) then raise exception 'Picks close when this game kicks off'; end if;
  if new.user_id is distinct from auth.uid() or new.club_id is distinct from public.current_user_club_id()
    or new.week_id is distinct from game.week_id or new.season_id is distinct from game.season_id
    or new.picked_team_id not in (game.home_team_id,game.away_team_id) then raise exception 'Invalid pick identity or matchup'; end if;
  if tg_op='UPDATE' and (new.id is distinct from old.id or new.user_id is distinct from old.user_id
    or new.club_id is distinct from old.club_id or new.game_id is distinct from old.game_id
    or new.week_id is distinct from old.week_id or new.season_id is distinct from old.season_id)
    then raise exception 'Pick identity cannot change'; end if;
  new.is_correct:=null; new.points_awarded:=0;
  return new;
end $$;

comment on column public.nfl_games.chain_lock_at is 'Historical frozen deadline. Weekly Pickem now uses kickoff_at; Crazy Chain uses crazy_chain_lock_at.';
revoke all on function public.is_pick_unlocked(uuid), public.nfl_week_lock_at(uuid) from public,anon;
grant execute on function public.is_pick_unlocked(uuid), public.nfl_week_lock_at(uuid) to authenticated,service_role;
notify pgrst,'reload schema';
commit;
