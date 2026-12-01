-- Call Sheet Football, competition protocol 1. Installation is an owner opt-in.
begin;

insert into public.platform_assets
(name,slug,category,short_description,full_description,icon_name,placement_area,requires_configuration,is_premium,default_configuration_json,sort_order)
values ('Call Sheet Football','call-sheet-football','games','Coach your own football franchise.',
  'Build a playbook, prepare for your club opponents and follow every snap of a server-officiated season.','Trophy','games',false,false,'{}',72)
on conflict(slug) do update set name=excluded.name,category=excluded.category,short_description=excluded.short_description,
 full_description=excluded.full_description,icon_name=excluded.icon_name,placement_area=excluded.placement_area,updated_at=now();

create table public.csf_seasons (
 id uuid primary key default gen_random_uuid(), club_id uuid not null references public.clubs(id),
 number integer not null, name text not null check (length(name) between 1 and 64),
 status text not null default 'enrollment' check (status in ('enrollment','active','archived')),
 week integer not null default 0, regular_weeks integer not null default 0,
 deadline_hours integer not null default 0 check(deadline_hours=0 or deadline_hours between 24 and 168),
 due_at timestamptz, draw_seed uuid not null default gen_random_uuid(), champion_id uuid,
 rules_version smallint not null default 1, created_at timestamptz not null default now(), archived_at timestamptz,
 unique(club_id,number)
);
create unique index csf_one_current_season on public.csf_seasons(club_id) where status <> 'archived';
create table public.csf_franchises (
 id uuid primary key default gen_random_uuid(), club_id uuid not null references public.clubs(id),
 owner_id uuid references public.profiles(id), identity jsonb not null,
 book jsonb not null default '{}', book_revision integer not null default 0,
 roster jsonb not null default '[]', roster_revision integer not null default 0,
 unique(club_id,owner_id)
);
create table public.csf_entries (
 season_id uuid not null references public.csf_seasons(id), team_id uuid not null references public.csf_franchises(id),
 coach_id uuid references public.profiles(id), cpu boolean not null default false, identity jsonb not null,
 draw_no text not null, condition jsonb not null default '{}',public_depth jsonb not null default '[]',archived_desk jsonb, caretaker boolean not null default false, seed_rank integer, last_plan jsonb not null default '{}',
 primary key(season_id,team_id), unique(season_id,coach_id),check(cpu=(coach_id is null))
);
create unique index csf_one_cpu on public.csf_entries(season_id) where cpu;
create unique index csf_entry_abbr on public.csf_entries(season_id,upper(identity->>'abbr'));
create table public.csf_fixtures (
 id uuid primary key default gen_random_uuid(),season_id uuid not null references public.csf_seasons(id),
 week integer not null check(week>0), stage text not null check(stage in ('regular','semifinal','final','decider')),
 home_id uuid not null,away_id uuid not null, status text not null default 'scheduled' check(status in ('scheduled','queued','final')),
 home_score integer check(home_score>=0),away_score integer check(away_score>=0), forfeit boolean not null default false,
 winner_id uuid,summary jsonb,final_at timestamptz,wind smallint not null default ((get_byte(decode(md5(gen_random_uuid()::text),'hex'),0)%25)-12) check(wind between -12 and 12),
 foreign key(season_id,home_id) references public.csf_entries(season_id,team_id),
 foreign key(season_id,away_id) references public.csf_entries(season_id,team_id),check(home_id<>away_id),
 check(winner_id is null or winner_id in(home_id,away_id)),unique(season_id,week,home_id),unique(season_id,week,away_id)
);
create index csf_week_fixtures on public.csf_fixtures(season_id,week,status);
create table public.csf_plans (
 fixture_id uuid not null references public.csf_fixtures(id),team_id uuid not null references public.csf_franchises(id),
 revision integer not null default 0,locked boolean not null default false,data jsonb not null default '{}',
 frozen jsonb,primary key(fixture_id,team_id)
);
create table public.csf_jobs (
 fixture_id uuid primary key references public.csf_fixtures(id),seed text not null,
 snapshot jsonb not null, lease uuid,leased_until timestamptz,checkpoint jsonb,next_chunk integer not null default 0
);
create table public.csf_reports (
 fixture_id uuid not null references public.csf_fixtures(id),team_id uuid not null references public.csf_franchises(id),
 data jsonb not null,primary key(fixture_id,team_id)
);
create table public.csf_weeks (
 season_id uuid not null references public.csf_seasons(id),week integer not null,
 digest jsonb not null,settled_at timestamptz not null default now(),primary key(season_id,week)
);
create table public.csf_bye_reports (
 season_id uuid not null,week integer not null,team_id uuid not null,data jsonb not null,
 primary key(season_id,week,team_id),foreign key(season_id,week) references public.csf_weeks(season_id,week),
 foreign key(season_id,team_id) references public.csf_entries(season_id,team_id)
);
create table public.csf_audit (
 id bigint generated always as identity primary key,season_id uuid not null references public.csf_seasons(id),
 actor uuid references public.profiles(id),team_id uuid references public.csf_franchises(id),
 action text not null,reason text not null,at timestamptz not null default now()
);
create index csf_season_audit on public.csf_audit(season_id,id desc);
create table public.csf_bookmarks (
 viewer uuid not null references public.profiles(id),fixture_id uuid not null references public.csf_fixtures(id),
 sequence integer not null check(sequence>=0),spoiler_safe boolean not null,primary key(viewer,fixture_id)
);

create function public.csf_installed(p_club uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.clubs c join public.club_installed_assets i on i.club_id=c.id
 join public.platform_assets a on a.id=i.asset_id where c.id=p_club and c.status='active' and a.slug='call-sheet-football'
 and a.is_active and i.enabled and i.visible_to_members)
$$;
create function public.csf_can_access(p_club uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select auth.uid() is not null and coalesce(p_club=public.current_user_club_id(),false) and public.csf_installed(p_club)
 and public.dh_visible_club(p_club) and exists(select 1 from club_members where club_id=p_club and user_id=auth.uid())
$$;

-- Circle-method pairings. A null team is the bye. The preseason draw is fixed at enrollment.
create function public.csf_schedule(p_season uuid) returns table(w integer,h uuid,a uuid)
language plpgsql stable set search_path=public,pg_temp as $$
declare teams uuid[];n int;m int;r int;i int;leg int;left_id uuid;right_id uuid;
begin
 select array_agg(team_id order by draw_no,team_id) into teams from csf_entries where season_id=p_season;
 n:=coalesce(cardinality(teams),0);if n<2 then return;end if;
 if n=2 then for r in 1..6 loop w:=r;h:=teams[1+(r+1)%2];a:=teams[1+r%2];return next;end loop;return;end if;
 if n%2=1 then teams:=array_append(teams,null::uuid);end if;m:=cardinality(teams);
 for r in 1..(m-1) loop
  for i in 1..(m/2) loop
   left_id:=teams[i];right_id:=teams[m+1-i];
   if left_id is null or right_id is null then continue;end if;
   if (i=1 and r%2=0) or (i>1 and i%2=0) then h:=right_id;a:=left_id;else h:=left_id;a:=right_id;end if;
   w:=r;return next;
   if n<=8 then w:=r+m-1;left_id:=h;h:=a;a:=left_id;return next;end if;
  end loop;
  teams:=array[teams[1],teams[m]] || teams[2:m-1];
 end loop;
end $$;

-- Base statistics do not use privately open fixtures when called with the settled-week cutoff.
create function public.csf_record_cards(p_season uuid,p_before integer)
returns table(t uuid,wins int,losses int,ties int,pf int,pa int,pts numeric,diff int,sos numeric,draw text)
language sql stable set search_path=public,pg_temp as $$
 with games as (
 select home_id t,away_id opp,winner_id winner,coalesce(home_score,0) points,coalesce(away_score,0) against from csf_fixtures
 where season_id=p_season and stage='regular' and status='final' and week<=p_before
 union all select away_id,home_id,winner_id,coalesce(away_score,0),coalesce(home_score,0) from csf_fixtures
 where season_id=p_season and stage='regular' and status='final' and week<=p_before
 ), records as (
 select e.team_id t,e.draw_no draw,count(*) filter(where g.winner=e.team_id)::int wins,
 count(*) filter(where g.winner<>e.team_id)::int losses,count(g.opp) filter(where g.winner is null)::int ties,
 coalesce(sum(points),0)::int pf,coalesce(sum(against),0)::int pa,
 coalesce(sum(greatest(-14,least(14,points-against)))filter(where g.opp is not null),0)::int diff
 from csf_entries e left join games g on g.t=e.team_id where e.season_id=p_season group by e.team_id,e.draw_no
 ), pct as(select *,coalesce((wins+0.5*ties)/nullif(wins+ties+losses,0),0) pts from records)
 select p.t,p.wins,p.losses,p.ties,p.pf,p.pa,p.pts,p.diff,coalesce((select avg(q.pts) from games g join pct q on q.t=g.opp where g.t=p.t),0),p.draw from pct p
$$;

-- Reapply the comparable mini-table to every smaller tied group before trying the next criterion.
create function public.csf_break_tie(p_season uuid,p_before int,p_ids uuid[],cards jsonb,p_reason text)
returns table(t uuid,reason text) language plpgsql stable set search_path=public,pg_temp as $$
declare metric jsonb;bucket record;criterion int;policy text;
begin
 if cardinality(p_ids)=1 then t:=p_ids[1];reason:=p_reason;return next;return;end if;
 for criterion in 1..3 loop
  if criterion=1 then
   policy:='Head-to-head mini-table';
   with pairs as (select ai.team,bi.team rival,count(f.id) played,
    coalesce(sum(case when f.winner_id=ai.team then 1 when f.id is not null and f.winner_id is null then 0.5 else 0 end),0) earned
    from unnest(p_ids) ai(team) cross join unnest(p_ids) bi(team) left join csf_fixtures f on f.season_id=p_season and f.status='final'
    and f.stage='regular' and f.week<=p_before and ((f.home_id=ai.team and f.away_id=bi.team) or (f.home_id=bi.team and f.away_id=ai.team))
    where ai.team<>bi.team group by ai.team,bi.team),
    scores as(select team,sum(earned)/nullif(sum(played),0) val from pairs group by team having (select min(played)>0 and min(played)=max(played) from pairs))
   select jsonb_object_agg(team,val) into metric from scores;
  else
   policy:=case when criterion=2 then 'Capped point differential' else 'Opponent win percentage' end;
   select jsonb_object_agg(u.id,cards->u.id::text->(case when criterion=2 then 'diff' else 'sos' end)) into metric from unnest(p_ids) u(id);
  end if;
  if metric is null or (select count(distinct value) from jsonb_each(metric))<=1 then continue;end if;
  for bucket in select array_agg(key::uuid order by key) ids from jsonb_each_text(metric) group by value::numeric order by value::numeric desc loop
   return query select x.t,x.reason from csf_break_tie(p_season,p_before,bucket.ids,cards,policy) x;
  end loop;return;
 end loop;
 return query select id,'Preseason draw'::text from unnest(p_ids) u(id) order by cards->id::text->>'draw',id;
end $$;

create function public.csf_rankings(p_season uuid,p_before integer default 2147483647)
returns table(team_id uuid,wins int,losses int,ties int,pf int,pa int,rank int,pts numeric,diff int,sos numeric,draw text,seed_reason text)
language sql stable set search_path=public,pg_temp as $$
 with records as materialized(select * from csf_record_cards(p_season,p_before)),
 cards as(select jsonb_object_agg(t,jsonb_build_object('diff',diff,'sos',sos,'draw',draw)) data from records),
 groups as(select pts,array_agg(t order by t) ids from records group by pts),
 ranked as(select orderings.t,orderings.reason,(row_number() over(order by g.pts desc,orderings.n))::int seed from groups g
 cross join cards c cross join lateral csf_break_tie(p_season,p_before,g.ids,c.data,'Win percentage') with ordinality orderings(t,reason,n))
 select r.t,r.wins,r.losses,r.ties,r.pf,r.pa,k.seed,r.pts,r.diff,r.sos,r.draw,k.reason from ranked k join records r on r.t=k.t order by k.seed
$$;
create function public.csf_integer(j jsonb,lo int,hi int) returns boolean language sql immutable as $$
 select coalesce(jsonb_typeof(j)='number' and case when (j#>>'{}')~'^-?[0-9]{1,7}$' then (j#>>'{}')::int between lo and hi else false end,false)
$$;
create function public.csf_valid_roster(j jsonb,team uuid,previous jsonb,founding boolean) returns boolean
language plpgsql immutable set search_path=public,pg_temp as $$
declare p jsonb;b jsonb;idx int;offst int;pos text;cap int;mins int;profile int[];v int;k int;
cost int;budget int;baseline int;present int;active_count int:=0;
begin
 if jsonb_typeof(j)<>'array' or jsonb_array_length(j)<>53 then return false;end if;
 for pos,offst,cap,mins,profile in select * from (values
 ('QB',0,3,2,array[70,64,83,82]),('RB',3,4,2,array[77,85,71,76]),('WR',7,6,4,array[63,86,84,69]),
 ('TE',13,3,2,array[81,69,77,72]),('OL',16,9,6,array[86,57,83,74]),('DL',25,9,5,array[85,69,78,69]),
 ('LB',34,6,3,array[78,77,70,82]),('DB',40,10,6,array[61,86,77,80]),('K',50,1,1,array[83,59,86,72]),
 ('P',51,1,1,array[85,59,82,72]),('LS',52,1,1,array[73,61,85,76])) x loop
  present:=0;
  for idx in offst..offst+cap-1 loop
   select value into p from jsonb_array_elements(j) where value->>'id'=team::text||'-'||idx;
   if p is null or (p->>'position') is distinct from pos or not csf_integer(p->'number',0,99) or not csf_integer(p->'depth',1,cap)
    or jsonb_typeof(p->'active') is distinct from 'boolean' or jsonb_typeof(p->'name') is distinct from 'string'
    or length(trim(p->>'name')) not between 1 and 48 or jsonb_typeof(p->'role') is distinct from 'string'
    or length(p->>'role')>40 or jsonb_typeof(p->'archetype') is distinct from 'string' or length(p->>'archetype')>40 then return false;end if;
   if p ? 'bio' and not coalesce(jsonb_typeof(p->'bio')='object' and csf_integer(p->'bio'->'heightIn',62,84)
    and csf_integer(p->'bio'->'weightLb',145,390) and p->'bio'->>'skin' in ('umber','bronze','sand','clay','olive')
    and p->'bio'->>'gear' in ('standard','visor','sleeves'),false) then return false;end if;
   select value into b from jsonb_array_elements(previous) where value->>'id'=p->>'id';
   cost:=0;budget:=0;
   for k in 1..4 loop
    if not csf_integer(p->'ratings'->((array['power','speed','technique','vision'])[k]),45,95) then return false;end if;
    v:=(p->'ratings'->>((array['power','speed','technique','vision'])[k]))::int;
    baseline:=profile[k]-least(8,((idx-offst)/2)*2);
    if not founding and v<>coalesce((b->'ratings'->>((array['power','speed','technique','vision'])[k]))::int,baseline) then return false;end if;
    budget:=budget+baseline+greatest(0,baseline-70)+2*greatest(0,baseline-80);
    cost:=cost+v+greatest(0,v-70)+2*greatest(0,v-80);
   end loop;
   if cost>budget then return false;end if;
   if (p->>'active')::boolean then present:=present+1;end if;
  end loop;
  if present<mins then return false;end if;active_count:=active_count+present;
 end loop;
 return active_count=48 and (select count(distinct value->>'number')=53 and count(distinct (value->>'position',value->>'depth'))=53 from jsonb_array_elements(j));
end $$;

create function public.csf_identity(j jsonb) returns jsonb language plpgsql immutable as $$
declare clean jsonb:=jsonb_build_object('name',trim(j->>'name'),'city',trim(j->>'city'),'abbr',upper(trim(j->>'abbr')),
 'color',j->>'color','awayColor',j->>'awayColor','crest',coalesce(j->>'crest','shield'),'stadium',trim(j->>'stadium'),
 'crestFrame',coalesce(j->>'crestFrame','shield'),'crestPattern',coalesce(j->>'crestPattern','solid'),'helmetStripe',coalesce(j->>'helmetStripe','single'),'numberStyle',coalesce(j->>'numberStyle','block'),'fieldMark',coalesce(j->>'fieldMark','initials'));
begin
 if not coalesce(length(clean->>'name') between 1 and 32 and length(clean->>'city') between 1 and 32 and length(clean->>'stadium') between 1 and 60
 and clean->>'abbr' ~ '^[A-Z0-9]{2,4}$' and clean->>'color' ~ '^#[0-9a-fA-F]{6}$' and clean->>'awayColor' ~ '^#[0-9a-fA-F]{6}$'
 and clean->>'crest' in ('shield','bolt','star','wing','mountain','anchor') and clean->>'crestFrame' in ('shield','round','diamond')
 and clean->>'crestPattern' in ('solid','stripe','chevron') and clean->>'helmetStripe' in ('single','double','none') and clean->>'numberStyle' in ('block','outline','slab') and clean->>'fieldMark' in ('initials','stripes','chevrons'),false)
 then raise exception 'Check the franchise name, abbreviation, stadium, colors and crest.';end if;return clean;
end $$;

-- Frozen on each individual lock, so a later playbook, kit or depth-chart edit cannot affect an opponent.
create function public.csf_freeze(p_fixture uuid,p_team uuid) returns void language plpgsql set search_path=public,pg_temp as $$
declare fx csf_fixtures%rowtype;snapshot_json jsonb;vseed text;
begin
 select * into strict fx from csf_fixtures where id=p_fixture;
 if fx.status<>'scheduled' then return;end if;
 update csf_plans p set frozen=e.identity||jsonb_build_object('id',e.team_id,'rosterSeed',e.team_id,'roster',f.roster,
 'book',f.book,'plan',p.data,'condition',e.condition,'bookRevision',f.book_revision,'rosterRevision',f.roster_revision,'planRevision',p.revision)
 from csf_entries e join csf_franchises f on f.id=e.team_id where p.fixture_id=fx.id and p.team_id=p_team and p.locked
 and p.frozen is null and e.season_id=fx.season_id and e.team_id=p.team_id;
 if (select count(*) from csf_plans where fixture_id=fx.id and locked and frozen is not null)<>2 then return;end if;
 vseed:=gen_random_uuid()::text;
 select jsonb_build_object('id',fx.id,'seed',vseed,'home',h.frozen,'away',a.frozen,'postseason',fx.stage<>'regular','wind',fx.wind,'rulesVersion',1)
 into snapshot_json from csf_plans h join csf_plans a on a.fixture_id=h.fixture_id where h.fixture_id=fx.id and h.team_id=fx.home_id and a.team_id=fx.away_id;
 insert into csf_jobs(fixture_id,seed,snapshot) values(fx.id,vseed,snapshot_json) on conflict do nothing;
 update csf_fixtures set status='queued' where id=fx.id and status='scheduled';
end $$;

create function public.csf_open_week(p_season uuid,p_week int) returns void language plpgsql set search_path=public,pg_temp as $$
declare item record;
begin
 update csf_seasons set week=p_week,due_at=case when deadline_hours>0 then now()+make_interval(hours=>deadline_hours) end
 where id=p_season;
 for item in select f.id,e.team_id,e.cpu,e.caretaker,e.last_plan from csf_fixtures f join csf_entries e on e.season_id=f.season_id
 and e.team_id in(f.home_id,f.away_id) where f.season_id=p_season and f.week=p_week order by f.id,e.team_id loop
  insert into csf_plans(fixture_id,team_id,data,locked) values(item.id,item.team_id,item.last_plan,item.cpu or item.caretaker)
  on conflict do nothing;
  if item.cpu or item.caretaker then perform csf_freeze(item.id,item.team_id);end if;
 end loop;
end $$;

create function public.csf_digest(p_season uuid,p_week integer) returns jsonb language sql stable set search_path=public,pg_temp as $$
 select jsonb_build_object('stage',min(stage),'standings',(select jsonb_agg(jsonb_build_object('teamId',r.team_id,'rank',r.rank,'wins',r.wins,'losses',r.losses,'ties',r.ties,
 'pf',r.pf,'pa',r.pa,'cappedDifferential',r.diff,'opponentsWinPct',r.sos,'preseasonDraw',r.draw,'seedReason',r.seed_reason) order by r.rank) from csf_rankings(p_season,p_week) r),
 'games',jsonb_agg(jsonb_build_object('fixtureId',id,'homeId',home_id,'awayId',away_id,'homeScore',home_score,
 'awayScore',away_score,'winnerId',winner_id,'forfeit',forfeit) order by id)) from csf_fixtures where season_id=p_season and week=p_week and status='final'
$$;
create function public.csf_rebuild_digest(p_season uuid,p_week integer) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
 update csf_weeks set digest=csf_digest(p_season,p_week) where season_id=p_season and week=p_week;
 return found;
end $$;

create function public.csf_settle(p_season uuid) returns void language plpgsql set search_path=public,pg_temp as $$
declare s csf_seasons%rowtype;champ uuid;n int;ranked uuid[];stand jsonb;stage_name text;resume_week int;
begin
 select * into strict s from csf_seasons where id=p_season for update;
 if s.status<>'active' or exists(select 1 from csf_fixtures where season_id=s.id and week=s.week and status<>'final') then return;end if;
 if not exists(select 1 from csf_fixtures where season_id=s.id and week=s.week) then return;end if;
 select array_agg(r.team_id order by r.rank),count(*) into ranked,n from csf_rankings(s.id,s.week) r;
 select min(stage) into stage_name from csf_fixtures where season_id=s.id and week=s.week;
 insert into csf_weeks(season_id,week,digest) values(s.id,s.week,csf_digest(s.id,s.week))
 on conflict do nothing;if not found then return;end if;
 if stage_name='regular' then
 insert into csf_bye_reports(season_id,week,team_id,data)
 select s.id,s.week,e.team_id,jsonb_build_object('kind','bye','title','Bye week','practice','Recovery','recoveryPeriods',6)
 from csf_entries e where e.season_id=s.id and not exists(select 1 from csf_fixtures f where f.season_id=s.id and f.week=s.week and e.team_id in(f.home_id,f.away_id));
 end if;
 if s.week<s.regular_weeks then perform csf_open_week(s.id,s.week+1);return;end if;
 if s.week=s.regular_weeks then
  update csf_entries e set seed_rank=r.rank from csf_rankings(s.id) r where e.season_id=s.id and e.team_id=r.team_id;
  if n=2 and (select count(distinct pts) from csf_rankings(s.id))=2 then champ:=ranked[1];
  elsif n<=5 then
   insert into csf_fixtures(season_id,week,stage,home_id,away_id) values(s.id,s.week+1,case when n=2 then 'decider' else 'final' end,ranked[1],ranked[2]);
  else insert into csf_fixtures(season_id,week,stage,home_id,away_id) values(s.id,s.week+1,'semifinal',ranked[1],ranked[4]),(s.id,s.week+1,'semifinal',ranked[2],ranked[3]);
  end if;
 elsif stage_name='semifinal' then
  select array_agg(e.team_id order by e.seed_rank) into ranked from csf_fixtures f join csf_entries e on e.team_id=f.winner_id and e.season_id=f.season_id
  where f.season_id=s.id and f.week=s.week;
  insert into csf_fixtures(season_id,week,stage,home_id,away_id) values(s.id,s.week+1,'final',ranked[1],ranked[2]);
 else select winner_id into strict champ from csf_fixtures where season_id=s.id and week=s.week;
 end if;
 if champ is not null then
 update csf_entries e set archived_desk=jsonb_build_object('book',jsonb_build_object('revision',f.book_revision,'data',f.book),
  'roster',jsonb_build_object('revision',f.roster_revision,'data',f.roster)) from csf_franchises f where f.id=e.team_id and e.season_id=s.id;
 update csf_seasons set champion_id=champ,status='archived',due_at=null,archived_at=now() where id=s.id;
 else perform csf_open_week(s.id,s.week+1);end if;
end $$;

create function public.csf_finalize(p_fixture uuid,p_home_score int,p_away_score int,p_summary jsonb,p_home_report jsonb,p_away_report jsonb)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare s csf_seasons%rowtype;f csf_fixtures%rowtype;
begin
 select se.* into strict s from csf_seasons se join csf_fixtures fx on fx.season_id=se.id where fx.id=p_fixture for update of se;
 select * into strict f from csf_fixtures where id=p_fixture for update;
 if f.status='final' then return;end if;
 if not csf_installed(s.club_id) or f.status<>'queued' or s.status<>'active' or f.week<>s.week then raise exception 'Fixture is not ready for settlement.';end if;
 if least(p_home_score,p_away_score)<0 or p_home_score is null or p_away_score is null or (f.stage<>'regular' and p_home_score=p_away_score)
 then raise exception 'Invalid final score.';end if;
 update csf_fixtures set status='final',home_score=p_home_score,away_score=p_away_score,final_at=now(),summary=p_summary,
 winner_id=case when p_home_score>p_away_score then home_id when p_away_score>p_home_score then away_id end where id=f.id;
 insert into csf_reports values(f.id,f.home_id,coalesce(p_home_report,'{}')),(f.id,f.away_id,coalesce(p_away_report,'{}'));
 perform csf_settle(s.id);
end $$;

create function public.csf_tick() returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare s record;side record;n int:=0;
begin
 for s in select se.* from csf_seasons se where status='active' and due_at<=now() and csf_installed(club_id) and exists (
  select 1 from csf_fixtures f join csf_plans p on p.fixture_id=f.id where f.season_id=se.id and f.week=se.week and f.status='scheduled' and not p.locked)
 order by due_at limit 32 for update skip locked loop
  for side in select p.fixture_id,p.team_id from csf_plans p join csf_fixtures f on f.id=p.fixture_id where f.season_id=s.id and f.week=s.week
   and f.status='scheduled' and not p.locked loop
   update csf_plans p set locked=true,revision=revision+1,data=e.last_plan from csf_entries e where e.season_id=s.id and e.team_id=side.team_id
    and p.fixture_id=side.fixture_id and p.team_id=side.team_id;
   perform csf_freeze(side.fixture_id,side.team_id);
   insert into csf_audit(season_id,team_id,action,reason) values(s.id,side.team_id,'deadline','Published deadline reached. Last approved plan or balanced defaults submitted.');
   n:=n+1;
  end loop;
 end loop;return n;
end $$;

create function public.csf_concepts() returns table(id text,unit text,kind text,family text) language sql immutable as $$
 values ('inside-zone','offense','run','inside zone'),('outside-zone','offense','run','outside zone'),('pull-power','offense','run','power'),('counter','offense','run','counter'),
 ('duo','offense','run','duo'),('draw','offense','run','draw'),('stretch','offense','run','pin pull'),('trap','offense','run','trap'),
 ('quick-outs','offense','pass','quick'),('stick','offense','pass','quick'),('mesh','offense','pass','crossing'),('flood','offense','pass','boot'),
 ('verticals','offense','pass','vertical'),('screen','offense','pass','screen'),('levels','offense','pass','intermediate'),('post-wheel','offense','pass','play action'),
 ('one-robber','defense','coverage','robber'),('press-one','defense','coverage','press'),('spy-one','defense','coverage','spy'),('two-cloud','defense','coverage','cloud'),
 ('tampa','defense','coverage','tampa'),('two-trap','defense','coverage','trap'),('three-sky','defense','coverage','sky'),('three-buzz','defense','coverage','buzz'),
 ('sim-pressure','defense','coverage','simulated pressure'),('quarters','defense','coverage','quarters'),('palms','defense','coverage','palms'),('bear','defense','coverage','bear')
$$;
create function public.csf_valid_play(p jsonb) returns boolean language plpgsql immutable set search_path=public,pg_temp as $$
declare offense boolean:=p->>'unit'='offense'; pass boolean:=p->>'kind'='pass';a jsonb;s text;t text;
 routes text[]:=array['flat','out','slant','cross','seam','go','curl','corner','screen'];reads int[]:='{}'; blockers int:=0;rush int:=0;
begin
 if not coalesce(p->>'id'~'^[A-Za-z0-9_-]{1,72}$' and jsonb_typeof(p->'name')='string' and length(trim(p->>'name')) between 1 and 48
 and jsonb_typeof(p->'favorite')='boolean' and csf_integer(p->'revision',1,1000000) and p->>'direction' in ('-1','1')
 and p->>'shell' in ('man','cover2','cover3','quarters') and p ? 'motion' and
 exists(select 1 from csf_concepts() c where c.id=p->>'templateId' and c.unit=p->>'unit' and c.kind=p->>'kind' and c.family=p->>'family')
 and ((offense and p->>'formation' in ('Shotgun','Under center','Pistol','Heavy I','Spread')) or
 (not offense and p->>'formation' in ('Base 4-3','Nickel','Dime','Goal line'))) and jsonb_typeof(p->'assignments')='array'
 and jsonb_array_length(p->'assignments')=11,false) then return false;end if;
 if (select count(distinct value->>'slot')<>11 or count(distinct (value->>'x',value->>'y'))<>11 from jsonb_array_elements(p->'assignments')) then return false;end if;
 for a in select value from jsonb_array_elements(p->'assignments') loop
  s:=a->>'slot';t:=a->>'task';
  if s is null or t is null or not csf_integer(a->'x',-26,26) or not csf_integer(a->'y',case when offense then -10 else 1 end,case when offense then 0 else 20 end)
  or not csf_integer(a->'depth',-6,32) or not csf_integer(a->'breakX',-26,26) or abs((a->>'x')::int+(a->>'breakX')::int)>26 or not csf_integer(a->'read',0,5) then return false;end if;
  if offense then
   if not (case when s='C' then t='snap' when s='QB' then t=case when pass then 'drop' else 'handoff' end
    when s in('LT','LG','RG','RT') then (pass and t='protect') or (not pass and t in ('block','pull'))
    when s in('X','Z','S','Y','B') then (pass and (t=any(routes) or (s in('Y','B') and t='protect'))) or
    (not pass and ((s='B' and t='carry') or (s<>'B' and t in('block','lead')))) else false end) then return false;end if;
   if s in('C','LT','LG','RG','RT') and (a->>'y')::int<>0 then return false;end if;
   if t in('protect','snap') then blockers:=blockers+1;end if;
   if t=any(routes) then reads:=array_append(reads,(a->>'read')::int);elsif (a->>'read')::int<>0 then return false;end if;
  else
   if s not in ('LE','T','N','RE','M','W','A','CB1','CB2','FS','SS') or (a->>'read')::int<>0 or
    t not in('rush','contain','spy','hook','deep half','deep third','quarter','man','flat','fit') then return false;end if;
   if t='rush' then rush:=rush+1;end if;
  end if;
 end loop;
 if pass and (not csf_integer(p->'protection',5,7) or (p->>'protection')::int<>blockers) then return false;end if;
 if not offense and (not csf_integer(p->'pressure',3,7) or (p->>'pressure')::int<>rush) then return false;end if;
 if offense and (select count(*) from jsonb_array_elements(p->'assignments') where value->>'y'='0')<7 then return false;end if;
 if offense and exists(select 1 from jsonb_array_elements(p->'assignments') as align(item) where align.item->>'slot' in ('QB','B') and (align.item->>'y')::int>=0) then return false;end if;
 if offense and exists(select 1 from (select (align.item->>'x')::int*(p->>'direction')::int x,
 lag((align.item->>'x')::int*(p->>'direction')::int) over(order by array_position(array['LT','LG','C','RG','RT'],align.item->>'slot')) previous
 from jsonb_array_elements(p->'assignments') as align(item) where align.item->>'slot' in ('LT','LG','C','RG','RT')) line where previous>=x) then return false;end if;
 if offense and exists(select 1 from jsonb_array_elements(p->'assignments') as align(item) where align.item->>'task'=any(routes) and align.item->>'y'='0'
 and (align.item->>'x')::int not in ((select min((b->>'x')::int) from jsonb_array_elements(p->'assignments') b where b->>'y'='0'),
 (select max((b->>'x')::int) from jsonb_array_elements(p->'assignments') b where b->>'y'='0'))) then return false;end if;
 if exists(select 1 from unnest(reads) n group by n having count(*)>1 or n<1 or n>cardinality(reads)) then return false;end if;
 if p->>'motion' is not null and (not offense or p->>'motion' not in ('X','Z','S','Y','B') or
  exists(select 1 from jsonb_array_elements(p->'assignments') where value->>'slot'=p->>'motion' and (value->>'y'='0' or value->>'task'='protect'))) then return false;end if;
 return true;
end $$;
create function public.csf_valid_book(j jsonb) returns boolean language sql immutable set search_path=public,pg_temp as $$
 select coalesce(j->'version'='1'::jsonb and jsonb_typeof(j->'plays')='array' and jsonb_array_length(j->'plays') between 3 and 64
 and (select bool_and(csf_valid_play(value)) and count(distinct value->>'id')=count(*) and count(distinct value->>'kind')=3 from jsonb_array_elements(j->'plays')),false)
$$;
create function public.csf_available_calls(book jsonb) returns table(id text,unit text) language sql immutable set search_path=public,pg_temp as $$
 select c.id,c.unit from csf_concepts() c where book='{}' union all select value->>'id',value->>'unit' from jsonb_array_elements(book->'plays')
$$;
create function public.csf_valid_plan(j jsonb,book jsonb) returns boolean language plpgsql immutable set search_path=public,pg_temp as $$
declare k text;total int:=0;
begin
 if j='{}' then return true;end if;
 if j->'version' is distinct from '1'::jsonb or jsonb_typeof(j->'rules') is distinct from 'array' or jsonb_typeof(j->'openingScript') is distinct from 'array'
 or jsonb_typeof(j->'practice') is distinct from 'object' or not csf_integer(j->'fieldGoalRange',30,65) or not coalesce(j->>'puntDirection' in('left','middle','right'),false) then return false;end if;
 foreach k in array array['runRate','pressureRate','tempo','aggression','returnRisk'] loop if not csf_integer(j->k,0,100) then return false;end if;end loop;
 foreach k in array array['offense','defense','special','recovery'] loop
 if not csf_integer(j->'practice'->k,0,6) then return false;end if;total:=total+(j->'practice'->>k)::int;end loop;
 if total<>6 or jsonb_array_length(j->'openingScript')>8 or jsonb_array_length(j->'rules')>10 then return false;end if;
 return not exists(select 1 from jsonb_array_elements_text(j->'openingScript') i where not exists(select 1 from csf_available_calls(book) c where c.unit='offense' and c.id=i.value))
 and not exists(select 1 from jsonb_array_elements(j->'rules') r where not exists(select 1 from csf_available_calls(book) c where c.unit=r.value->>'unit' and c.id=r.value->>'playId')
 or not coalesce(r.value->>'situation' in ('short','thirdMedium','thirdLong','redZone','goalLine','backedUp','fourMinute','twoMinute','trailingHalf','goalToGo','scrambleAdjustment','spreadLook'),false)
 or (r.value->>'situation' in ('scrambleAdjustment','spreadLook') and r.value->>'unit'<>'defense'))
 and not exists(select 1 from jsonb_array_elements(j->'rules') r group by r.value->>'unit' having count(*)>5);
end $$;

create function public.csf_absent(p_season uuid,p_team uuid) returns boolean language sql stable set search_path=public,pg_temp as $$
 select exists(select 1 from csf_entries e join csf_seasons s on s.id=e.season_id where s.id=p_season and e.team_id=p_team and not e.cpu and
 (s.due_at<=now() or not exists(select 1 from club_members cm where cm.club_id=s.club_id and cm.user_id=e.coach_id)))
$$;
create function public.csf_action(p_club uuid,p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid();manager boolean;s csf_seasons%rowtype;f csf_fixtures%rowtype;e csf_entries%rowtype;
fr csf_franchises%rowtype;p csf_plans%rowtype;target uuid;new_coach uuid;desired jsonb:=p_data->'data';identity_json jsonb;
reason text:=trim(p_data->>'reason');sid uuid;num int;rev int;is_cpu boolean:=p_action='cpu';seqno int;
begin
 if not csf_can_access(p_club) then raise exception 'Call Sheet Football is unavailable in this club.' using errcode='42501';end if;
 perform 1 from club_members where club_id=p_club and user_id=u for share;
 if not found then raise exception 'Club membership required.' using errcode='42501';end if;
 perform 1 from club_installed_assets i join platform_assets a on i.asset_id=a.id where i.club_id=p_club and a.slug='call-sheet-football' and i.enabled and i.visible_to_members and a.is_active for share of i,a;
 if not found then raise exception 'Call Sheet Football is paused.';end if;
 if jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>320000 then raise exception 'Invalid or oversized request.';end if;
 manager:=is_club_manager(u,p_club);
 if p_action='createSeason' then
  if not manager then raise exception 'League commissioner required.' using errcode='42501';end if;
  perform 1 from clubs where id=p_club for update;
  if exists(select 1 from csf_seasons where club_id=p_club and status<>'archived') then raise exception 'A season is already open.';end if;
  select coalesce(max(number),0)+1 into num from csf_seasons where club_id=p_club;
  insert into csf_seasons(club_id,number,name,deadline_hours) values(p_club,num,coalesce(nullif(trim(p_data->>'name'),''),'Season '||num),coalesce((p_data->>'deadlineHours')::int,0)) returning id into sid;
  return jsonb_build_object('seasonId',sid);
 end if;
 if p_data ? 'fixtureId' then
  select se.* into s from csf_seasons se join csf_fixtures fx on fx.season_id=se.id where fx.id=(p_data->>'fixtureId')::uuid and se.club_id=p_club for update of se;
  if not found then raise exception 'Fixture unavailable.';end if;
  select * into strict f from csf_fixtures where id=(p_data->>'fixtureId')::uuid for update;
 else select * into s from csf_seasons where id=(p_data->>'seasonId')::uuid and club_id=p_club for update;
  if not found then raise exception 'Season unavailable.';end if;
 end if;
 select * into e from csf_entries where season_id=s.id and coach_id=u;
 if e.team_id is not null then select * into strict fr from csf_franchises where id=e.team_id;end if;
 if p_action='saveDesk' then
  if e.team_id is null or s.status='archived' or (p_data ? 'seasonId' and (p_data->>'seasonId')::uuid<>s.id) then raise exception 'Current coach required.';end if;
  if p_data ? 'book' then perform csf_action(p_club,'saveBook',jsonb_build_object('seasonId',s.id,'revision',p_data->'bookRevision','data',p_data->'book'));end if;
  if p_data ? 'roster' then perform csf_action(p_club,'saveRoster',jsonb_build_object('seasonId',s.id,'revision',p_data->'rosterRevision','data',p_data->'roster'));end if;
  if p_data ? 'plan' then perform csf_action(p_club,'savePlan',jsonb_build_object('fixtureId',f.id,'revision',p_data->'planRevision','data',p_data->'plan'));end if;
 elsif p_action in ('join','cpu') then
  if s.status<>'enrollment' then raise exception 'Enrollment has closed.';end if;
  if is_cpu and not manager then raise exception 'League commissioner required.' using errcode='42501';end if;
  if (select count(*) from csf_entries where season_id=s.id)>=32 then raise exception 'All 32 seats are filled.';end if;
  if not is_cpu then select * into fr from csf_franchises where club_id=p_club and owner_id=u;end if;
  if not is_cpu and e.team_id is not null then return jsonb_build_object('teamId',e.team_id);end if;
  if not is_cpu and fr.id is not null and not(p_data ? 'name') then identity_json:=fr.identity;else identity_json:=csf_identity(p_data);end if;
  if is_cpu or fr.id is null then
   insert into csf_franchises(club_id,owner_id,identity) values(p_club,case when not is_cpu then u end,identity_json) returning id into target;
  else target:=fr.id;update csf_franchises set identity=identity_json where id=target;end if;
  insert into csf_entries(season_id,team_id,coach_id,cpu,identity,draw_no) values(s.id,target,case when not is_cpu then u end,is_cpu,identity_json,md5(s.draw_seed::text||target::text));
  return jsonb_build_object('teamId',target);
 elsif p_action in ('leaveEnrollment','removeCpu') then
  if s.status<>'enrollment' then raise exception 'Published team seats are fixed for the season.';end if;
  if p_action='leaveEnrollment' then
   delete from csf_entries where season_id=s.id and coach_id=u;
  else
   if not manager then raise exception 'League commissioner required.' using errcode='42501';end if;
   delete from csf_entries where season_id=s.id and cpu returning team_id into target;
   delete from csf_franchises where id=target and owner_id is null and not exists(select 1 from csf_entries where team_id=target);
  end if;
 elsif p_action='start' then
  if not manager then raise exception 'League commissioner required.' using errcode='42501';end if;
  if s.status='active' then return jsonb_build_object('seasonId',s.id);end if;
  if s.status<>'enrollment' or (select count(*) from csf_entries where season_id=s.id)<2 or
    not exists(select 1 from csf_entries en join club_members cm on cm.club_id=s.club_id and cm.user_id=en.coach_id where en.season_id=s.id and not en.cpu)
   then raise exception 'Enroll two teams, including at least one club coach.';end if;
  if exists(select 1 from csf_entries en where en.season_id=s.id and not en.cpu and not exists(select 1 from club_members cm where cm.club_id=s.club_id and cm.user_id=en.coach_id))
   then raise exception 'Assign a replacement to each departed coach before kickoff.';end if;
  insert into csf_fixtures(season_id,week,stage,home_id,away_id) select s.id,w,'regular',h,a from csf_schedule(s.id);
  update csf_seasons set status='active',regular_weeks=(select max(week) from csf_fixtures where season_id=s.id) where id=s.id;
  perform csf_open_week(s.id,1);
 elsif p_action in ('saveRoster','saveBook') then
  if e.team_id is null or s.status='archived' then raise exception 'Current coach required.' using errcode='42501';end if;
  if not csf_integer(p_data->'revision',0,9999999) then raise exception 'Refresh the revision before saving.';end if;
  rev:=(p_data->>'revision')::int;
  if p_action='saveRoster' then
   if desired=fr.roster then return jsonb_build_object('revision',fr.roster_revision);end if;
   if rev<>fr.roster_revision then raise exception 'Roster changed on another device. Reload the roster.';end if;
   if not csf_valid_roster(desired,e.team_id,fr.roster,s.status='enrollment') then raise exception 'Check the active list, unique numbers, depth chart and founding talent budget.';end if;
   update csf_franchises set roster=desired,roster_revision=rev+1 where id=e.team_id;
  else
   if desired=fr.book then return jsonb_build_object('revision',fr.book_revision);end if;
   if rev<>fr.book_revision then raise exception 'Playbook changed on another device. Reload the book.';end if;
   if not csf_valid_book(desired) then raise exception 'One or more calls has an illegal formation, assignment or progression.';end if;
   update csf_franchises set book=desired,book_revision=rev+1 where id=e.team_id;
   update csf_entries set last_plan='{}' where season_id=s.id and team_id=e.team_id and not csf_valid_plan(last_plan,desired);
  end if;
  return jsonb_build_object('revision',rev+1);
 elsif p_action in ('savePlan','lock','reopen') then
  if e.team_id is null or f.id is null or e.team_id not in(f.home_id,f.away_id) then raise exception 'Only a participating coach can change this plan.' using errcode='42501';end if;
  select * into p from csf_plans where fixture_id=f.id and team_id=e.team_id;
  if p_action='lock' and p.locked and p.data=coalesce(desired,p.data) then return jsonb_build_object('revision',p.revision,'locked',true);end if;
  if s.status<>'active' or f.week<>s.week or f.status<>'scheduled' or p.fixture_id is null or s.due_at<=now() then raise exception 'The planning window has closed.';end if;
  if p_action='reopen' then
   update csf_plans set locked=false,frozen=null,revision=revision+1 where fixture_id=f.id and team_id=e.team_id and locked;
  else
   if p.locked then raise exception 'Reopen this sheet before editing.';end if;
   if p_action='savePlan' and p.data=desired then return jsonb_build_object('revision',p.revision);end if;
   if not csf_integer(p_data->'revision',0,9999999) or (p_data->>'revision')::int<>p.revision then raise exception 'The call sheet changed on another device. Reload before saving.';end if;
   desired:=coalesce(desired,p.data);
   if not csf_valid_plan(desired,fr.book) then raise exception 'Check your calls, situations, tendencies and six practice periods.';end if;
   update csf_plans set data=desired,revision=revision+1,locked=p_action='lock' where fixture_id=f.id and team_id=e.team_id;
   if p_action='lock' then
    update csf_entries set last_plan=desired where team_id=e.team_id and season_id=s.id;
    perform csf_freeze(f.id,e.team_id);
   end if;
  end if;
 elsif p_action='delegate' then
  target:=(p_data->>'teamId')::uuid;new_coach:=(p_data->>'userId')::uuid;
  if not manager or s.status='archived' or not exists(select 1 from csf_entries en where en.season_id=s.id and en.team_id=target and not en.cpu and
   not exists(select 1 from club_members cm where cm.club_id=p_club and cm.user_id=en.coach_id)) then raise exception 'Only a departed coach can be replaced.';end if;
  if not exists(select 1 from club_members cm where club_id=p_club and user_id=new_coach and dh_visible_member(new_coach)) or exists(select 1 from csf_entries where season_id=s.id and coach_id=new_coach)
   then raise exception 'Replacement must be an available club member.';end if;
  if coalesce(length(reason),0) not between 3 and 240 then raise exception 'Enter a reason (3–240 characters).';end if;
  update csf_entries set coach_id=new_coach,caretaker=false where season_id=s.id and team_id=target;
  insert into csf_audit(season_id,actor,team_id,action,reason) values(s.id,u,target,p_action,reason);
 elsif p_action in('caretaker','forfeit') then
  target:=(p_data->>'teamId')::uuid;
  if not manager or coalesce(length(reason),0) not between 3 and 240 or f.id is null or target is null or target not in (f.home_id,f.away_id)
   or s.status<>'active' or s.week<>f.week or f.status<>'scheduled' or not csf_absent(s.id,target)
   or exists(select 1 from csf_plans where fixture_id=f.id and team_id=target and locked)
   or (p_action='forfeit' and not exists(select 1 from csf_plans where fixture_id=f.id and team_id<>target and locked)) then raise exception 'This side is ineligible under the published absence policy.';end if;
  insert into csf_audit(season_id,actor,team_id,action,reason) values(s.id,u,target,p_action,reason);
  if p_action='caretaker' then
   update csf_plans sheet set data=en.last_plan,locked=true,revision=revision+1 from csf_entries en where en.season_id=s.id and en.team_id=target and sheet.fixture_id=f.id and sheet.team_id=target;
   if not exists(select 1 from csf_entries en join club_members cm on cm.club_id=p_club and cm.user_id=en.coach_id where en.season_id=s.id and en.team_id=target)
    then update csf_entries set caretaker=true where season_id=s.id and team_id=target;end if;
   perform csf_freeze(f.id,target);
  else
   update csf_fixtures set status='final',forfeit=true,winner_id=case when home_id=target then away_id else home_id end,final_at=now(),
    summary=jsonb_build_object('forfeit',true,'reason',reason) where id=f.id;
   insert into csf_reports values(f.id,f.home_id,jsonb_build_object('kind','forfeit','reason',reason)),(f.id,f.away_id,jsonb_build_object('kind','forfeit','reason',reason));
   perform csf_settle(s.id);
  end if;
 elsif p_action='bookmark' then
  if f.id is null or f.status not in('final','queued') or ((f.status<>'final' or not exists(select 1 from csf_weeks where season_id=s.id and week=f.week)) and (e.team_id is null or e.team_id not in(f.home_id,f.away_id)))
  then raise exception 'Film is unavailable.';end if;
  if not csf_integer(p_data->'sequence',0,25000) or jsonb_typeof(p_data->'spoilerSafe') is distinct from 'boolean' then raise exception 'Invalid bookmark.';end if;
  seqno:=(p_data->>'sequence')::int;
  insert into csf_bookmarks values(u,f.id,seqno,(p_data->>'spoilerSafe')::boolean)
   on conflict(viewer,fixture_id) do update set sequence=excluded.sequence,spoiler_safe=excluded.spoiler_safe;
 else raise exception 'Unknown league action.';
 end if;
 return jsonb_build_object('seasonId',s.id,'fixtureId',f.id);
end $$;

create function public.csf_state(p_club uuid,p_season uuid default null) returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare s csf_seasons%rowtype;mine csf_entries%rowtype;fr csf_franchises%rowtype;u uuid:=auth.uid();manager boolean;
seasons_json jsonb;team_json jsonb;fixture_json jsonb;plan_json jsonb;rank_json jsonb;returning_team jsonb;season_json jsonb;open_weeks int;
begin
 if not csf_can_access(p_club) then raise exception 'Call Sheet Football is unavailable in this club.' using errcode='42501';end if;
 manager:=is_club_manager(u,p_club);
 select * into s from csf_seasons where club_id=p_club and (p_season is null or id=p_season) order by number desc limit 1;
 if p_season is not null and s.id is null then raise exception 'Season unavailable.';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'number',number,'status',status,'championId',champion_id) order by number desc),'[]')
 into seasons_json from csf_seasons where club_id=p_club;
 select identity||jsonb_build_object('id',id,'ownerId',owner_id,'cpu',false) into returning_team from csf_franchises where club_id=p_club and owner_id=u;
 select * into mine from csf_entries where season_id=s.id and coach_id=u;
 select * into fr from csf_franchises where id=mine.team_id;
 select coalesce(jsonb_agg(en.identity||jsonb_build_object('id',team_id,'cpu',cpu,'ownerId',coach_id,'caretaker',caretaker,'seed',seed_rank,
 'publicDepth',en.public_depth,'departed',not cpu and not exists(select 1 from club_members where club_id=p_club and user_id=en.coach_id)) order by draw_no),'[]')
 into team_json from csf_entries en where season_id=s.id;
 if s.status='enrollment' then
  select coalesce(jsonb_agg(jsonb_build_object('id',null,'week',w,'stage','regular','status','preview','homeId',h,'awayId',a,
  'homeReady',false,'awayReady',false,'homeScore',null,'awayScore',null,'forfeit',false) order by w,h),'[]'),coalesce(max(w),0)
  into fixture_json,open_weeks from csf_schedule(s.id);
 else
  select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'week',f.week,'stage',stage,'status',f.status,'homeId',home_id,'awayId',away_id,
  'homeReady',coalesce(hp.locked,false),'awayReady',coalesce(ap.locked,false),'wind',f.wind,
  'homeScore',case when v.reveal then home_score end,'awayScore',case when v.reveal then away_score end,
  'winnerId',case when v.reveal then winner_id end,'forfeit',forfeit and coalesce(v.reveal,false),'summary',case when v.reveal then f.summary - 'players' end,
  'progress',case when f.status='queued' and mine.team_id in(f.home_id,f.away_id) and j.next_chunk>0 then jsonb_build_object('quarter',(j.checkpoint->>'period')::int,'drives',j.next_chunk) end,
  'job',case when manager and j.fixture_id is not null and f.status='queued' then jsonb_build_object('quarter',j.checkpoint->'period','chunks',j.next_chunk,'failures',coalesce((to_jsonb(j)->>'failures')::int,0),'retryAt',to_jsonb(j)->>'ready_at','leaseUntil',j.leased_until) end,
  'canCaretakeHome',c.can_home,'canCaretakeAway',c.can_away,'canForfeitHome',c.can_home and coalesce(ap.locked,false),'canForfeitAway',c.can_away and coalesce(hp.locked,false)) order by f.week,home_id),'[]') into fixture_json
  from csf_fixtures f left join csf_jobs j on j.fixture_id=f.id left join csf_plans hp on hp.fixture_id=f.id and hp.team_id=f.home_id left join csf_plans ap on ap.fixture_id=f.id and ap.team_id=f.away_id
  cross join lateral(select f.status='final' and (mine.team_id in(f.home_id,f.away_id) or exists(select 1 from csf_weeks w where w.season_id=s.id and w.week=f.week)) reveal)v
  cross join lateral(select manager and f.status='scheduled' and f.week=s.week and not coalesce(hp.locked,false) and csf_absent(s.id,f.home_id) can_home,
  manager and f.status='scheduled' and f.week=s.week and not coalesce(ap.locked,false) and csf_absent(s.id,f.away_id) can_away)c
  where f.season_id=s.id;
 end if;
 if s.id is not null then season_json:=jsonb_build_object('id',s.id,'name',s.name,'number',s.number,'status',s.status,'week',s.week,
 'regularWeeks',coalesce(open_weeks,s.regular_weeks),'championId',s.champion_id,'deadlineHours',s.deadline_hours,'dueAt',s.due_at,'drawSeed',s.draw_seed);end if;
 select jsonb_build_object('fixtureId',p.fixture_id,'revision',p.revision,'data',p.data,'locked',p.locked)
 into plan_json from csf_plans p join csf_fixtures f on f.id=p.fixture_id where p.team_id=mine.team_id and f.season_id=s.id and f.week=s.week;
 select coalesce(jsonb_agg(jsonb_build_object('teamId',team_id,'rank',r.rank,'wins',wins,'losses',losses,'ties',ties,'pf',pf,'pa',pa,
 'cappedDifferential',diff,'opponentsWinPct',sos,'preseasonDraw',draw,'seedReason',seed_reason) order by r.rank),'[]') into rank_json from
 csf_rankings(s.id,coalesce((select max(week) from csf_weeks where season_id=s.id),0)) r;
 return jsonb_build_object('manager',manager,'season',season_json,'seasons',seasons_json,'teams',team_json,'fixtures',fixture_json,'myTeamId',mine.team_id,
 'returningTeam',returning_team,'condition',coalesce(mine.condition,'{}'),'standings',rank_json,'plan',plan_json,
 'book',case when s.status='archived' then mine.archived_desk->'book' when mine.team_id is not null then jsonb_build_object('revision',fr.book_revision,'data',fr.book) end,
 'roster',case when s.status='archived' then mine.archived_desk->'roster' when mine.team_id is not null then jsonb_build_object('revision',fr.roster_revision,'data',fr.roster) end,
 'reports',coalesce((select jsonb_agg(d order by wk desc) from (
 select f.week wk,jsonb_build_object('fixtureId',r.fixture_id,'teamId',r.team_id,'week',f.week,'data',r.data) d from csf_reports r
 join csf_fixtures f on f.id=r.fixture_id where f.season_id=s.id and r.team_id=mine.team_id union all
 select week,jsonb_build_object('fixtureId',null,'teamId',team_id,'week',week,'data',data) from csf_bye_reports where season_id=s.id and team_id=mine.team_id) rr),'[]'),
 'digests',coalesce((select jsonb_agg(jsonb_build_object('week',week,'data',digest) order by week desc) from csf_weeks where season_id=s.id),'[]'),
 'audit',coalesce((select jsonb_agg(jsonb_build_object('at',at,'action',action,'teamId',team_id,'reason',reason) order by id desc) from
 (select * from csf_audit where season_id=s.id order by id desc limit 100) recent),'[]'),
 'bookmarks',coalesce((select jsonb_agg(jsonb_build_object('fixtureId',fixture_id,'sequence',sequence,'spoilerSafe',spoiler_safe)) from
 csf_bookmarks b join csf_fixtures f on f.id=b.fixture_id where viewer=u and f.season_id=s.id),'[]'),
 'eligibleCoaches',case when manager then coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'name',p.display_name) order by p.display_name)
 from club_members m join profiles p on p.id=m.user_id where m.club_id=p_club and dh_visible_member(m.user_id)
 and not exists(select 1 from csf_entries en where en.season_id=s.id and en.coach_id=m.user_id)),'[]') else '[]'::jsonb end);
end $$;

do $$declare t record;begin
 for t in select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and left(c.relname,4)='csf_' loop
 execute format('alter table public.%I enable row level security',t.relname);
 execute format('revoke all on table public.%I from public,anon,authenticated',t.relname);
 end loop;
 for t in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and left(p.proname,4)='csf_' loop
 execute format('revoke all on function %s from public,anon,authenticated',t.sig);
 end loop;
end $$;
grant execute on function public.csf_state(uuid,uuid),public.csf_action(uuid,text,jsonb) to authenticated;
grant execute on function public.csf_rebuild_digest(uuid,integer),public.csf_tick(),public.csf_finalize(uuid,integer,integer,jsonb,jsonb,jsonb) to service_role;
commit;
