-- Club-visible template copies and season-scoped waiver ownership.
begin;
create function public.csf_founding_roster(team uuid) returns jsonb language plpgsql immutable set search_path=public,pg_temp as $$
declare ids text:=team::text;h bigint:=2166136261;i int:=0;j int;slot record;discount int;outfit jsonb:='[]';
firsts text[]:=array['Jules','Caleb','Arlo','Miles','Tariq','Eli','Nico','Isaiah','Rhys','Theo','Drew','Micah','Cyrus','Owen','Kian','Jalen','Andre','Emil','Reid','Jonah','Cole','Quinn','Levi'];lasts text[]:=array['Mercer','Dorsey','Nolan','Parker','Banks','Okafor','Bell','Hollis','Cruz','Lawson','Ellis','Rivers','Grant','Vega','Ward','Hale','Miller','Rowan','Pierce','Avery','Hayes','Stone','Brooks','Wells','Turner','West','Sato','Kim','Lane'];
begin
 for j in 1..length(ids) loop h:=((h # ascii(substr(ids,j,1))::bigint)*16777619) % 4294967296;end loop;
 for slot in select * from (values ('QB',3,array[70,64,83,82],array['Quarterback','Holder']),
 ('RB',4,array[77,85,71,76],array['Feature back','Third-down back','Fullback']),
 ('WR',6,array[63,86,84,69],array['Split end','Flanker','Slot','Returner','Gunner']),
 ('TE',3,array[81,69,77,72],array['Inline end','Move end']),
 ('OL',9,array[86,57,83,74],array['Left tackle','Left guard','Center','Right guard','Right tackle']),
 ('DL',9,array[85,69,78,69],array['Left edge','Nose tackle','Three-technique','Right edge']),
 ('LB',6,array[78,77,70,82],array['Mike','Will','Sam']),
 ('DB',10,array[61,86,77,80],array['Boundary corner','Field corner','Free safety','Strong safety','Nickel','Dime']),
 ('K',1,array[83,59,86,72],array['Placekicker']),
 ('P',1,array[85,59,82,72],array['Punter']),
 ('LS',1,array[73,61,85,76],array['Long snapper'])) slots(pos,n,base,roles) loop
  for j in 0..slot.n-1 loop
   discount:=least(8,(j/2)*2);
   outfit:=outfit||jsonb_build_array(jsonb_build_object('id',team::text||'-'||i,'position',slot.pos,'name',firsts[1+((h+i*7)%cardinality(firsts))::int]||' '||lasts[1+(((h>>12)+i*11)%cardinality(lasts))::int],
   'number',i+1,'depth',j+1,'active',i not in(2,12,24,33,49),'role',slot.roles[1+j%cardinality(slot.roles)],'archetype','Balanced','ratings',
   jsonb_build_object('power',slot.base[1]-discount,'speed',slot.base[2]-discount,'technique',slot.base[3]-discount,'vision',slot.base[4]-discount)));
   i:=i+1;
  end loop;
 end loop;return outfit;
end $$;

create table public.csf_templates (
 id uuid primary key default gen_random_uuid(),club_id uuid not null references public.clubs(id),
 team_id uuid not null references public.csf_franchises(id),name text not null check(length(name) between 1 and 48),
 play jsonb not null,created_at timestamptz not null default now(),unique(club_id,team_id,name)
);
create table public.csf_free_agents (
 id uuid primary key default gen_random_uuid(),season_id uuid not null references public.csf_seasons(id),
 name text not null,position text not null,number int not null,ratings jsonb not null,claimed_by uuid references public.csf_franchises(id),
 unique(season_id,position)
);
create table public.csf_claims (
 season_id uuid not null references public.csf_seasons(id),week integer not null,candidate_id uuid not null references public.csf_free_agents(id),
 team_id uuid not null,slot_id text not null,status text not null check(status in('pending','signed','outbid')),created_at timestamptz not null default now(),
 primary key(season_id,week,team_id),foreign key(season_id,team_id) references public.csf_entries(season_id,team_id)
);
create function public.csf_stock_agents() returns trigger language plpgsql set search_path=public,pg_temp as $$
declare x record; r jsonb:=csf_founding_roster(new.id);
begin
 -- Specialists are drawn from the same reserve rate card as each franchise.
 for x in select distinct on (p->>'position') p from jsonb_array_elements(r) p order by p->>'position',(p->>'depth')::int desc loop
 insert into csf_free_agents(season_id,name,position,number,ratings) values(new.id,x.p->>'name',x.p->>'position',(x.p->>'number')::int,x.p->'ratings');
 end loop;return new;
end $$;
create trigger csf_stock_agents after insert on public.csf_seasons for each row execute function public.csf_stock_agents();

-- Default rows are deterministic and explicit, so transferring a waived player never depends on a browser-generated lineup.
create function public.csf_initial_roster() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin new.roster:=csf_founding_roster(new.id);return new;end $$;
create trigger csf_generate_team before insert on public.csf_franchises for each row execute function public.csf_initial_roster();

create function public.csf_preserve_athlete() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if new.roster=old.roster then return new;end if;
 if exists(select 1 from jsonb_array_elements(new.roster) p left join lateral (
  select c.candidate_id::text athlete from csf_claims c join csf_seasons s on s.id=c.season_id
  where c.team_id=new.id and c.slot_id=p->>'id' and c.status='signed' order by s.number desc,c.week desc limit 1) signed on true
  where p->>'athleteId' is distinct from signed.athlete) then raise exception 'A player identity may only change through an official waiver award.';end if;
 return new;
end $$;
create trigger csf_roster_identity before update of roster on public.csf_franchises for each row execute function public.csf_preserve_athlete();

-- All pending claims have the same cutoff. Reverse settled standings breaks competing claims.
-- This trigger runs in the week settlement transaction before any new fixtures can lock.
create function public.csf_waiver_cutoff() returns trigger language plpgsql set search_path=public,pg_temp as $$
declare c record;lineup jsonb;updated jsonb;
begin
 for c in select distinct on (a.id) a.*,q.team_id,q.slot_id from csf_free_agents a join csf_claims q on q.candidate_id=a.id
 join csf_rankings(new.season_id,new.week) r on r.team_id=q.team_id where a.season_id=new.season_id and q.week=new.week
 and q.status='pending' and a.claimed_by is null order by a.id,r.rank desc,q.team_id loop
  update csf_claims set status=case when team_id=c.team_id then 'signed' else 'outbid' end where candidate_id=c.id and week=new.week and status='pending';
  update csf_free_agents set claimed_by=c.team_id where id=c.id;
  update csf_entries set condition=condition-c.slot_id where season_id=new.season_id and team_id=c.team_id;
  select roster into strict lineup from csf_franchises where id=c.team_id for update;
  if jsonb_array_length(lineup)=0 then lineup:=csf_founding_roster(c.team_id);end if;
  select jsonb_agg(case when p->>'id'=c.slot_id then p||jsonb_build_object('athleteId',c.id,'name',c.name,'ratings',c.ratings,'archetype','Waiver signing') else p end order by n)
   into updated from jsonb_array_elements(lineup) with ordinality as x(p,n);
  update csf_franchises set roster=updated,roster_revision=roster_revision+1 where id=c.team_id;
  insert into csf_audit(season_id,team_id,action,reason) values(new.season_id,c.team_id,'signed',c.name||' signed from waivers at the Week '||new.week||' cutoff.');
 end loop;
 return new;
end $$;
create trigger csf_resolve_waivers after insert on public.csf_weeks for each row execute function public.csf_waiver_cutoff();

create function public.csf_personnel(p_club uuid,p_season uuid) returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare team uuid;
begin
 if not csf_can_access(p_club) or not exists(select 1 from csf_seasons where id=p_season and club_id=p_club) then raise exception 'Season unavailable.';end if;
 select team_id into team from csf_entries where season_id=p_season and coach_id=auth.uid();
 return jsonb_build_object('allowance',case when team is null or exists(select 1 from csf_claims where season_id=p_season and team_id=team and status='signed') then 0 else 1 end,
 'templates',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'play',play,'teamId',team_id) order by created_at desc)
 from(select * from csf_templates where club_id=p_club order by created_at desc limit 100)t),'[]'),
 'freeAgents',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'position',position,'number',number,'ratings',ratings,'claimedBy',claimed_by,'available',claimed_by is null) order by position) from csf_free_agents where season_id=p_season),'[]'),
 'claims',coalesce((select jsonb_agg(jsonb_build_object('candidateId',candidate_id,'slotId',slot_id,'status',status,'week',week) order by week desc) from csf_claims where season_id=p_season and team_id=team),'[]'));
end $$;

create function public.csf_personnel_action(p_club uuid,p_season uuid,p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare s csf_seasons%rowtype;team csf_franchises%rowtype;agent csf_free_agents%rowtype;lineup jsonb;play jsonb;title text;tpl uuid;
begin
 if not csf_can_access(p_club) then raise exception 'League unavailable.';end if;
 select * into strict s from csf_seasons where id=p_season and club_id=p_club for update;
 select f.* into strict team from csf_franchises f join csf_entries e on e.team_id=f.id where e.season_id=s.id and e.coach_id=auth.uid();
 if s.status='archived' then raise exception 'This season has been archived.';end if;
 if p_action='publish' then
  title:=trim(p_data->>'name');
  select p into play from jsonb_array_elements(team.book->'plays') p where p->>'id'=p_data->>'playId';
  if play is null or coalesce(length(title),0) not between 1 and 48 then raise exception 'Save the play and give its public copy a name first.';end if;
  if (select count(*) from csf_templates where team_id=team.id)>=10 and not exists(select 1 from csf_templates where club_id=p_club and team_id=team.id and name=title) then raise exception 'This franchise already has ten shared templates.';end if;
  -- Explicit projection prevents unpublished annotations and private metadata from riding along in a template.
  play:= (select jsonb_object_agg(key,value) from jsonb_each(play) where key in ('unit','kind','family','formation','protection','pressure','shell','direction','templateId','motion'))
  || jsonb_build_object('assignments',(select jsonb_agg((select jsonb_object_agg(key,value) from jsonb_each(a) where key in
  ('slot','task','x','y','depth','breakX','read')) order by ord) from jsonb_array_elements(play->'assignments') with ordinality as x(a,ord))) || jsonb_build_object('id','shared-'||replace(gen_random_uuid()::text,'-',''),'name',title,'favorite',false,'revision',1);
  insert into csf_templates(club_id,team_id,name,play) values(p_club,team.id,title,play)
  on conflict(club_id,team_id,name) do update set play=excluded.play,created_at=now() returning id into tpl;
  return jsonb_build_object('templateId',tpl);
 end if;
 if s.status<>'active' or s.week>=s.regular_weeks then raise exception 'Waivers close before the final regular-season week.';end if;
 select * into strict agent from csf_free_agents where season_id=s.id and id=(p_data->>'candidateId')::uuid;
 if p_action='withdraw' then delete from csf_claims where season_id=s.id and week=s.week and team_id=team.id and candidate_id=agent.id and status='pending';
 elsif p_action='claim' then
  if agent.claimed_by is not null or exists(select 1 from csf_claims where season_id=s.id and team_id=team.id and status='signed') then raise exception 'This player or your season signing allowance is unavailable.';end if;
  lineup:=team.roster;if jsonb_array_length(lineup)=0 then lineup:=csf_founding_roster(team.id);end if;
  if not exists(select 1 from jsonb_array_elements(lineup) p where p->>'id'=p_data->>'slotId' and p->>'position'=agent.position) then raise exception 'Choose a player at the same position to release.';end if;
  insert into csf_claims(season_id,week,team_id,candidate_id,slot_id,status) values(s.id,s.week,team.id,agent.id,p_data->>'slotId','pending')
  on conflict(season_id,week,team_id) do update set candidate_id=excluded.candidate_id,slot_id=excluded.slot_id where csf_claims.status='pending';
 else raise exception 'Unknown personnel action.';end if;
 return jsonb_build_object('seasonId',s.id);
end $$;
alter table public.csf_free_agents enable row level security;alter table public.csf_claims enable row level security;alter table public.csf_templates enable row level security;
revoke all on public.csf_free_agents,public.csf_claims,public.csf_templates from public,anon,authenticated;
revoke all on function public.csf_personnel(uuid,uuid),public.csf_personnel_action(uuid,uuid,text,jsonb),public.csf_stock_agents(),public.csf_initial_roster(),public.csf_preserve_athlete(),public.csf_waiver_cutoff(),public.csf_founding_roster(uuid) from public,anon,authenticated;
grant execute on function public.csf_personnel(uuid,uuid),public.csf_personnel_action(uuid,uuid,text,jsonb) to authenticated;
commit;
