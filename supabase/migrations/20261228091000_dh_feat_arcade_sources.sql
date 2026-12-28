-- Verified DH Pocket runs and Vaultbound Adventure books. This extends the
-- permanent account ledger. No game scores or club standings change here.
begin;

create index if not exists lockbox_adventure_feat_owner on public.lockbox_adventure_books(member_id);

-- A score is one server-verified attempt. Retries reuse run_id. Tide and course
-- dates are pinned at admission, while general engagement uses UTC settlement.
create or replace function public.dh_feat_arcade_runs(p_user uuid)
returns table(game text,score bigint,wave integer,kills integer,aces integer,
              seconds numeric,clear boolean,daily date,played date)
language sql stable security definer set search_path='' as $$
  -- Check public-source eligibility once per club, even for frequent players.
  with played_clubs as materialized (
    select distinct club_id from public.arcade_run_sessions where user_id=p_user and status='verified'
  )
  select s.game_key,s.score,s.wave,s.kills,s.aces,
    s.simulation_ticks::numeric/rules.tick_rate,s.summary->'clear'='true'::jsonb,
    coalesce(course.course_date,(r.started_at at time zone 'America/New_York')::date),
    (s.achieved_at at time zone 'UTC')::date
  from public.arcade_run_sessions r
  join public.arcade_scores s on s.run_id=r.id and s.user_id=r.user_id and s.club_id=r.club_id
    and s.game_key=r.game_key and s.ruleset_version=r.ruleset_version
    and s.challenge_id is not distinct from r.challenge_id
  join public.arcade_rulesets rules on rules.game_key=r.game_key and rules.ruleset_version=r.ruleset_version
  left join public.arcade_daily_courses course on course.id=r.challenge_id
  where r.user_id=p_user and r.status='verified' and r.verified_at is not null
    and r.game_key in ('chain-rattle','bellwake','riftwatch')
    and r.club_id in (select club_id from played_clubs where public.dh_feat_public_source(p_user,club_id))
$$;

create or replace function public.dh_feat_arcade_metrics(p_user uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  with arcade as (
    select jsonb_build_object(
      'riftwatch_kills',coalesce(sum(kills) filter(where game='riftwatch'),0),
      'riftwatch_wave',coalesce(max(wave) filter(where game='riftwatch'),0),
      'riftwatch_score',coalesce(max(score) filter(where game='riftwatch'),0),
      -- Remove fractional-tick division noise before truncating whole minutes.
      'bellwake_minutes',floor(round(coalesce(sum(seconds) filter(where game='bellwake'),0),6)/60),
      'bellwake_level',coalesce(max(wave) filter(where game='bellwake'),0),
      'bellwake_dawns',count(distinct daily) filter(where game='bellwake' and clear),
      'chain_rattle_baskets',coalesce(sum(score) filter(where game='chain-rattle'),0),
      'chain_rattle_aces',coalesce(sum(aces) filter(where game='chain-rattle'),0),
      'chain_rattle_days',count(distinct daily) filter(where game='chain-rattle' and score>0)
    ) as totals from public.dh_feat_arcade_runs(p_user)
  ), books as (
    select b.best,b.daily_count from public.lockbox_adventure_books b
    where b.member_id=p_user and public.dh_feat_public_source(p_user,b.club_id)
  ), campaign as (
    -- Edition one has the same sixty levels in every club. Count each level
    -- once at its best rating. Daily books only retain a count and last date.
    select level_no,max(stars) as best_stars
    from books cross join lateral unnest(best) with ordinality as levels(stars,level_no)
    group by level_no
  )
  select arcade.totals || jsonb_build_object(
    'vaultbound_levels',(select count(*) from campaign),
    'vaultbound_three_star',(select count(*) from campaign where best_stars=3),
    'vaultbound_daily',coalesce((select max(daily_count) from books),0)
  ) from arcade
$$;

-- Empty attempts are not a meaningful day of play. Vaultbound stores neither
-- historical timestamps nor a UTC daily date, so never infer days from saves.
create or replace function public.dh_feat_arcade_days(p_user uuid)
returns setof date language sql stable security definer set search_path='' as $$
  select distinct played from public.dh_feat_arcade_runs(p_user)
  where (game='riftwatch' and kills>0)
    or (game='bellwake' and (kills>0 or seconds>=60))
    or (game='chain-rattle' and score>0)
$$;

create or replace function public.dh_feat_arcade_changed()
returns trigger language plpgsql security definer set search_path='' as $$
declare owner_id uuid;
begin
  if tg_table_name='arcade_run_sessions' then
    owner_id:=new.user_id;
  else
    owner_id:=new.member_id;
  end if;
  if public.dh_feat_public_source(owner_id,new.club_id) then
    perform public.dh_feat_flag_member(owner_id);
  end if;
  return new;
end
$$;
revoke all on function public.dh_feat_arcade_runs(uuid),public.dh_feat_arcade_metrics(uuid),
  public.dh_feat_arcade_days(uuid),public.dh_feat_arcade_changed()
from public,anon,authenticated;

-- Each verifier inserts the score, then marks the session verified. The book
-- RPC inserts an empty book and updates it only after valid solutions.
drop trigger if exists dh_feat_arcade_settled on public.arcade_run_sessions;
create trigger dh_feat_arcade_settled after update of status on public.arcade_run_sessions
for each row when (new.status='verified' and old.status<>'verified'
  and new.game_key in ('riftwatch','bellwake','chain-rattle'))
execute function public.dh_feat_arcade_changed();

drop trigger if exists dh_feat_adventure_settled on public.lockbox_adventure_books;
create trigger dh_feat_adventure_settled after update of best,daily_count on public.lockbox_adventure_books
for each row when (new.best is distinct from old.best or new.daily_count is distinct from old.daily_count)
execute function public.dh_feat_arcade_changed();

commit;
