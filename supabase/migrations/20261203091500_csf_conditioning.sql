-- Condition is computed once from official, committed week data. No practice rep
-- or client-submitted rating can modify career development or a frozen roster.
begin;
create table public.csf_training_ledger (
 season_id uuid not null,week int not null,team_id uuid not null,source text not null check(source in('game','bye','forfeit')),
 periods jsonb not null,condition jsonb not null,
 primary key(season_id,week,team_id),foreign key(season_id,week) references public.csf_weeks(season_id,week),
 foreign key(season_id,team_id) references public.csf_entries(season_id,team_id)
);
alter table public.csf_training_ledger enable row level security;
revoke all on public.csf_training_ledger from public,anon,authenticated;

create function public.csf_public_depth_chart(lineup jsonb,condition jsonb) returns jsonb language sql immutable as $$
 select coalesce(jsonb_agg(jsonb_build_object('position',p->>'position','name',p->>'name','number',p->'number',
  'role',p->>'role','depth',p->'depth','available',not coalesce((condition->(p->>'id')->>'unavailable')::boolean,false),
  'strength',k.key) order by (p->>'number')::int),'[]') from jsonb_array_elements(lineup) p
 cross join lateral (select key from jsonb_each_text(p->'ratings') order by value::int desc,key limit 1) k
 where (p->>'depth')::int<=2 and (p->>'active')::boolean
$$;
create function public.csf_publish_opening_rosters() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if new.status='active' and old.status='enrollment' then
  update csf_entries e set public_depth=csf_public_depth_chart(f.roster,e.condition) from csf_franchises f where f.id=e.team_id and e.season_id=new.id;
 end if;return new;
end $$;
create trigger csf_opening_rosters after update of status on public.csf_seasons for each row execute function public.csf_publish_opening_rosters();

create function public.csf_train_week() returns trigger language plpgsql set search_path=public,pg_temp as $$
declare e record;p jsonb;old_card jsonb;slot_id text;athlete text;side text;src text;periods jsonb;unit_key text;
exposures int;recover int;xp int;stamina int;tired boolean;states jsonb;card jsonb;lineup jsonb;injured boolean;
begin
 for e in select en.team_id,en.condition,fr.roster,f.id fixture_id,f.stage,f.summary,f.forfeit,
 f.home_id,j.snapshot,j.checkpoint from csf_entries en join csf_franchises fr on fr.id=en.team_id
 left join csf_fixtures f on f.season_id=en.season_id and f.week=new.week and en.team_id in (f.home_id,f.away_id)
 left join csf_jobs j on j.fixture_id=f.id where en.season_id=new.season_id loop
  -- Eliminated playoff teams have no competitive workload, practice update or bye credit.
  if e.fixture_id is null and not exists(select 1 from csf_fixtures where season_id=new.season_id and week=new.week and stage='regular') then continue;end if;
  src:=case when e.fixture_id is null then 'bye' when e.forfeit then 'forfeit' else 'game' end;
  side:=case when e.team_id=e.home_id then 'home' else 'away' end;
  periods:=case when src='game' then coalesce(e.snapshot->side->'plan'->'practice','{"offense":2,"defense":2,"special":1,"recovery":1}'::jsonb)
   else '{"offense":0,"defense":0,"special":0,"recovery":6}'::jsonb end;
  recover:=(periods->>'recovery')::int;states:='{}';
  lineup:=case when src='game' then coalesce(e.snapshot->side->'roster',e.roster) else e.roster end;
  if jsonb_array_length(lineup)=0 then lineup:=csf_founding_roster(e.team_id);end if;
  for p in select value from jsonb_array_elements(lineup) loop
   slot_id:=p->>'id';athlete:=coalesce(p->>'athleteId',slot_id);
   old_card:=coalesce(e.condition->slot_id,'{}');card:=coalesce(e.summary->'players'->athlete,'{}');
   -- Workload counts official scrimmage and kicking-unit snaps, with one actor per snap.
   exposures:=greatest(0,coalesce((card->>'snaps')::int,0));
   injured:=src='game' and coalesce((e.checkpoint->'injuries'->>athlete)::int,0)>0;
   unit_key:=case when p->>'position' in('DL','LB','DB') then 'defense' when p->>'position' in('K','P','LS') then 'special' else 'offense' end;
   xp:=coalesce((old_card->>'practiceXP')::int,0)+case when src='game' and (p->>'active')::boolean then coalesce((periods->>unit_key)::int,0) else 0 end;
   stamina:=greatest(55,least(100,coalesce((old_card->>'stamina')::int,100) + 6+4*recover-ceil(exposures/3.0)::int));
   states:=states||jsonb_build_object(slot_id,jsonb_build_object('week',new.week,'stamina',stamina,'workload',exposures,'development',least(3,xp/12),
     'practiceXP',xp,'unavailable',injured,'source',src));
  end loop;
  insert into csf_training_ledger values(new.season_id,new.week,e.team_id,src,periods,states);
  update csf_entries set condition=states,public_depth=csf_public_depth_chart(lineup,states) where season_id=new.season_id and team_id=e.team_id;
 end loop;return new;
end $$;
-- Run ahead of the waiver cutoff so an incoming signing starts fresh.
create trigger csf_condition_after_week after insert on public.csf_weeks for each row execute function public.csf_train_week();
revoke all on function public.csf_public_depth_chart(jsonb,jsonb),public.csf_publish_opening_rosters(),public.csf_train_week() from public,anon,authenticated;
commit;
