-- Each receipt is a committed, service-validated order with a unique request
-- key. Read the member column rather than any name or ID in the order body.
begin;

create index vacancy_feat_receipts_by_member on public.vacancy_action_receipts(member_id,club_id);
create index landfall_feat_receipts_by_member on public.landfall_receipts(member_id,club_id);

-- A franchise can change hands between weeks, even after a plan was locked.
-- Record who froze the sheet. Never expose this in a public roster or mutate
-- the simulation's frozen inputs. Reopening a plan removes the attribution.
create table public.dh_feat_coaching (
  fixture_id uuid not null,
  team_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  locked_at timestamptz,
  primary key(fixture_id,team_id),
  foreign key(fixture_id,team_id) references public.csf_plans(fixture_id,team_id) on delete cascade
);
alter table public.dh_feat_coaching enable row level security;
revoke all on table public.dh_feat_coaching from public,anon,authenticated;
create index dh_feat_coaching_by_user on public.dh_feat_coaching(user_id);

create function public.dh_feat_freeze_coach() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.frozen is null then
    delete from public.dh_feat_coaching where fixture_id=new.fixture_id and team_id=new.team_id;
  elsif tg_op='INSERT' or old.frozen is null then
    insert into public.dh_feat_coaching(fixture_id,team_id,user_id,locked_at)
    select new.fixture_id,new.team_id,e.coach_id,clock_timestamp()
    from public.csf_fixtures f join public.csf_seasons s on s.id=f.season_id
    join public.csf_entries e on e.season_id=s.id and e.team_id=new.team_id
    where f.id=new.fixture_id and new.team_id in (f.home_id,f.away_id)
      and f.status='scheduled' and new.locked and not e.cpu and not e.caretaker
      and e.coach_id=auth.uid() and public.dh_feat_public_source(e.coach_id,s.club_id)
    on conflict do nothing;
  end if;
  return new;
end $$;
create trigger dh_feat_freeze_coach after insert or update of frozen on public.csf_plans
for each row execute function public.dh_feat_freeze_coach();

-- Legacy locks have no timestamp or actor. Include only human season entries
-- with a single unambiguous coach and no automatic lock or caretaker history.
-- The old audit entries have no fixture IDs so fail closed for that team-season.
insert into public.dh_feat_coaching(fixture_id,team_id,user_id)
select p.fixture_id,p.team_id,e.coach_id
from public.csf_plans p join public.csf_fixtures f on f.id=p.fixture_id
join public.csf_seasons s on s.id=f.season_id
join public.csf_entries e on e.season_id=s.id and e.team_id=p.team_id
where p.locked and p.frozen is not null and not e.cpu and not e.caretaker
  and p.team_id in(f.home_id,f.away_id) and public.dh_feat_public_source(e.coach_id,s.club_id)
  and not exists (select from public.csf_audit a where a.season_id=e.season_id and a.team_id=e.team_id
    and a.action in ('delegate','deadline','caretaker'))
on conflict do nothing;

-- This allow-list is shared by dirty triggers, account days, and scoring.
-- Signups can be withdrawn. Edits, likes, queue requests, votes, and reopening
-- screens aren't evidence of completed play.
create function public.dh_feat_world_action(source_table text,a jsonb)
returns text language sql immutable set search_path='' as $$
  select case source_table
    when 'vacancy_action_receipts' then case
      when a->>'type'='upgrade' then 'growth'
      when a->>'type' in ('desk','patch') then 'puzzle'
      when a->>'type'='hub' and a->>'verb'='give' then 'crate'
      when a->>'type'='raid' and a->>'verb'='solve' then 'route'
      when a->>'type'='home' and a->>'op' in ('build','hearth') then 'home'
      when a->>'type'='staff' and a->>'op'='train' then 'trade'
    end
    when 'landfall_receipts' then case
      when a->>'k' in ('build','project') and a->>'n' ~ '^[1-6]$' then 'business'
      when a->>'k'='reserve' and a->>'n' ~ '^[1-3]$' then 'reserve'
      when a->>'k'='office' and a->>'i' ~ '^[0-9]{1,5}$' then 'office'
    end
  end
$$;

-- No raw player or club data is exposed. Only the two aggregate wrappers
-- below are used by the server-side evaluator. Keep undated receipts out of
-- the UTC day count without losing their permanent achievement progress.
create function public.dh_feat_world_activity(p_user uuid)
returns table(kind text,detail text,played_at timestamptz,points integer,won boolean,playoff boolean)
language sql stable security definer set search_path='' as $$
  with sources as (
    select v.club_id,public.dh_feat_world_action('vacancy_action_receipts',v.action) kind,
           v.action->>'op' detail,v.accepted_at played_at,
           null::integer points,null::boolean won,null::boolean playoff
    from public.vacancy_action_receipts v where v.member_id=p_user
    union all
    select l.club_id,public.dh_feat_world_action('landfall_receipts',l.action),
           case when l.action->>'k'='office' then l.action->>'i' else l.action->>'n' end,l.created_at,null,null,null
    from public.landfall_receipts l where l.member_id=p_user
    union all
    select s.club_id,'game',null,c.locked_at,
           case when c.team_id=f.home_id then f.home_score else f.away_score end,
           f.winner_id=c.team_id,f.stage in ('semifinal','final','decider')
    from public.dh_feat_coaching c join public.csf_fixtures f on f.id=c.fixture_id
    join public.csf_seasons s on s.id=f.season_id
    where c.user_id=p_user and f.status='final' and not f.forfeit
      and f.final_at is not null and f.home_score is not null and f.away_score is not null
      and c.team_id in(f.home_id,f.away_id)
  ), allowed as materialized (
    select club_id from (select distinct club_id from sources) c
    where public.dh_feat_public_source(p_user,c.club_id)
  )
  select r.kind,r.detail,r.played_at,r.points,r.won,r.playoff
  from sources r join allowed using(club_id) where r.kind is not null
$$;

create function public.dh_feat_world_metrics(p_user uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'vacancy_growth',count(*) filter(where kind='growth'),
    'vacancy_puzzles',count(*) filter(where kind='puzzle'),
    'vacancy_crates',count(*) filter(where kind='crate'),
    'vacancy_routes',count(*) filter(where kind='route'),
    'vacancy_lamp_row',count(distinct detail) filter(where kind='home'),
    'vacancy_apprentices',count(*) filter(where kind='trade'),
    'landfall_builds',count(*) filter(where kind='business'),
    'landfall_industries',count(distinct detail) filter(where kind='business'),
    'landfall_reserves',coalesce(sum(detail::integer) filter(where kind='reserve'),0),
    -- Landfall 8 uses 240 columns and 6 x 4 regions of 40 x 42 parcels.
    -- An office order selects one parcel in the region, not the region ID.
    'landfall_offices',count(distinct (detail::integer%240/40 + 6*(detail::integer/240/42)))
      filter(where kind='office'),
    'call_sheet_games',count(*) filter(where kind='game'),
    'call_sheet_wins',count(*) filter(where won),
    'call_sheet_score',coalesce(max(points),0),
    'call_sheet_playoffs',count(*) filter(where won and playoff)
  ) from public.dh_feat_world_activity(p_user)
$$;

create function public.dh_feat_world_days(p_user uuid)
returns setof date language sql stable security definer set search_path='' as $$
  select distinct (played_at at time zone 'UTC')::date
  from public.dh_feat_world_activity(p_user) where played_at is not null
$$;

create function public.dh_feat_world_receipt_changed() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if public.dh_feat_world_action(tg_table_name,new.action) is not null
     and public.dh_feat_public_source(new.member_id,new.club_id) then
    perform public.dh_feat_flag_member(new.member_id);
  end if;
  return new;
end $$;
create trigger dh_feat_vacancy_changed after insert on public.vacancy_action_receipts
for each row execute function public.dh_feat_world_receipt_changed();
create trigger dh_feat_landfall_changed after insert on public.landfall_receipts
for each row execute function public.dh_feat_world_receipt_changed();

create function public.dh_feat_coached_game_final() returns trigger
language plpgsql security definer set search_path='' as $$
declare coach uuid;
begin
  for coach in
    select c.user_id from public.dh_feat_coaching c join public.csf_seasons s on s.id=new.season_id
    where c.fixture_id=new.id and public.dh_feat_public_source(c.user_id,s.club_id)
    order by c.user_id
  loop
    perform public.dh_feat_flag_member(coach);
  end loop;
  return new;
end $$;
create trigger dh_feat_football_changed after update of status on public.csf_fixtures
for each row when (old.status is distinct from 'final' and new.status='final' and not new.forfeit)
execute function public.dh_feat_coached_game_final();

revoke all on function public.dh_feat_freeze_coach(),
  public.dh_feat_world_action(text,jsonb),public.dh_feat_world_activity(uuid),
  public.dh_feat_world_metrics(uuid),public.dh_feat_world_days(uuid),
  public.dh_feat_world_receipt_changed(),public.dh_feat_coached_game_final()
from public,anon,authenticated;
commit;
