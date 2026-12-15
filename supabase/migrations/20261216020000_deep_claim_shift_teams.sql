-- Deep Claim / The Night Shift. Staffing is a private layer under the locked
-- command adapter. Templates are preferences, never job reservations or grants.
begin;

create table public.dc_shift_flags (
  singleton boolean primary key default true check (singleton),
  purchases boolean not null default false,
  automation boolean not null default false,
  office4 boolean not null default false,
  art boolean not null default true
);
insert into public.dc_shift_flags default values;

create table public.dc_teams (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.dc_companies(id),
  name text not null check (char_length(name) between 1 and 24 and name=btrim(name) and name ~ '^[A-Za-z0-9][A-Za-z0-9 .''-]*$'),
  badge text not null check (badge in ('pick','lamp','cart','gear','crystal','rail')),
  worker_ids uuid[] not null check (array_ndims(worker_ids)=1 and cardinality(worker_ids) between 1 and 3 and array_position(worker_ids,null) is null),
  mode text check (mode in ('explore','extract','survey','infrastructure')),
  version integer not null default 1 check (version>0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id,id)
);
create unique index dc_team_names on public.dc_teams(company_id,lower(name));

-- The fourth position is deliberately separate. Legacy dc_candidates keeps
-- both its 0..2 check and exact daily roster, and dc_hire cannot bypass the
-- specialist eligibility and purchase controls.
create unique index dc_shift_company_worker on public.dc_workers(company_id,id);
create table public.dc_shift_offers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.dc_companies(id),
  operating_day date not null,
  profile jsonb not null check (jsonb_typeof(profile)='object'),
  hired_worker_id uuid unique,
  hired_at timestamptz,
  foreign key (company_id,hired_worker_id) references public.dc_workers(company_id,id),
  check (hired_worker_id is null or hired_worker_id=id),
  check ((hired_worker_id is null)=(hired_at is null)),
  unique (company_id,operating_day)
);
alter table public.dc_shift_flags enable row level security;
alter table public.dc_teams enable row level security;
alter table public.dc_shift_offers enable row level security;
revoke all on public.dc_shift_flags,public.dc_teams,public.dc_shift_offers from public,anon,authenticated;
grant all on public.dc_shift_flags,public.dc_teams,public.dc_shift_offers to service_role;

-- Collection zeroes each resource key. A naturally empty exploration is
-- auto-closed with {}. Do not mistake it or a field report for a first haul.
create index dc_shift_haul_unlock on public.dc_expeditions(company_id)
  where mode in ('extract','explore') and status='collected' and cargo<>'{}'::jsonb;
create function public.dc_teams_unlocked(c uuid) returns boolean
language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
  select exists(select 1 from public.dc_expeditions where company_id=c
    and mode in ('extract','explore') and status='collected' and cargo<>'{}'::jsonb)
$$;

create function public.dc_shift_team_guard() returns trigger
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
  perform 1 from public.dc_companies where id=new.company_id for update;
  if tg_op='INSERT' and (select count(*) from public.dc_teams where company_id=new.company_id)>=6 then
    raise exception 'All six team tags are in use. Edit or remove one first.';
  end if;
  if tg_op='UPDATE' and (new.id<>old.id or new.company_id<>old.company_id or new.version<>old.version+1) then
    raise exception 'Invalid crew update.';
  end if;
  if (select count(*) from public.dc_workers where company_id=new.company_id and id=any(new.worker_ids))<>cardinality(new.worker_ids) then
    raise exception 'Choose distinct workers from this camp.';
  end if;
  return new;
end $$;
create trigger dc_shift_team_guard before insert or update on public.dc_teams
  for each row execute function public.dc_shift_team_guard();

-- Monday through Sunday in the company's operating calendar. The duplicate
-- role days are deliberate. These use the existing seven stats and traits.
create function public.dc_shift_role(d date) returns text
language sql immutable strict set search_path=pg_catalog,pg_temp as $$
  select (array['miner','hauler','surveyor','engineer','miner','hauler','surveyor'])[extract(isodow from d)::integer]
$$;
create function public.dc_shift_offer_profile(c uuid,d date) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public,pg_temp as $$
declare
  role_key text:=public.dc_shift_role(d);
  first_name text; surname text; fee integer; pay integer; skills integer[]; traits text[];
  surnames text[]:=array['Holt','Rowan','Mercer','Wren','Vale','Cinder','Stone','Ashford','Finch','Ember','Brass','Reed','Flint','Brooks',
                         'Pike','Voss','Marsh','Hale','Hayes','Crow','Banks','Cairn','Hill','Moss','Gale','North','Bell','Ford'];
  display_name text; attempt integer:=0;
begin
  select v.given,v.family,v.cost,v.wage,v.stats,v.traits
    into strict first_name,surname,fee,pay,skills,traits
    from (values
      ('miner',   'Jo',  'Mercer',105,3,array[81,31,44,33,56,62,39],array['sure_swing','heavy_boots']),
      ('hauler',  'Wynn','Pike',  100,2,array[46,42,52,86,62,58,42],array['pack_mule','deliberate']),
      ('surveyor','Elin','Reed',  120,3,array[32,87,48,52,70,55,63],array['ore_eye','short_stride']),
      ('engineer','Dev', 'Holt',  125,4,array[42,49,88,39,77,75,60],array['pack_mule','deliberate'])
    ) v(role_key,given,family,cost,wage,stats,traits) where v.role_key=public.dc_shift_role(d);
  display_name:=first_name||' '||surname;
  while exists(select 1 from public.dc_workers where company_id=c and name=display_name) loop
    attempt:=attempt+1;
    display_name:=first_name||' '||surnames[1+((extract(doy from d)::integer+attempt)%cardinality(surnames))];
    if attempt>cardinality(surnames) then display_name:=first_name||' '||surname||' '||attempt; end if;
  end loop;
  return jsonb_build_object('name',display_name,'specialty',role_key,'traits',traits,'hire_cost',fee,'wage',pay,
    'stats',jsonb_build_object('mining',skills[1],'geology',skills[2],'engineering',skills[3],'logistics',skills[4],
      'safety',skills[5],'endurance',skills[6],'leadership',skills[7]));
end $$;
create function public.dc_shift_rotate_offer() returns trigger
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
  if new.quarters_level>=2 then
    insert into public.dc_shift_offers(company_id,operating_day,profile)
      values(new.id,new.energy_day,public.dc_shift_offer_profile(new.id,new.energy_day))
      on conflict(company_id,operating_day) do nothing;
  end if;
  return new;
end $$;
create trigger dc_shift_offer_rollover after insert or update of quarters_level,energy_day on public.dc_companies
  for each row execute function public.dc_shift_rotate_offer();
insert into public.dc_shift_offers(company_id,operating_day,profile)
  select id,energy_day,public.dc_shift_offer_profile(id,energy_day) from public.dc_companies where quarters_level>=2;

-- Existing dc_upgrade sees a capped level III. Only the guarded purchase below
-- opens IV. A paid IV stays visible even while new purchases are paused.
alter table public.dc_companies drop constraint dc_companies_office_level_check;
alter table public.dc_companies add constraint dc_companies_office_level_check check (office_level between 1 and 4);
alter function public.dc_buildings_v7(public.dc_companies) rename to dc_buildings_v7_before_office4;
create function public.dc_buildings_v7(p_company public.dc_companies) returns jsonb
language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
  select jsonb_agg(case when p_company.office_level=4 and value->>'key'='mine_office'
    then value||jsonb_build_object('max_level',4,'upgrade_cost',null) else value end order by ord)
  from jsonb_array_elements(public.dc_buildings_v7_before_office4(p_company)) with ordinality as b(value,ord)
$$;

create function public.dc_shift_staff(c uuid,at_time timestamptz) returns jsonb
language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
  select jsonb_build_object(
    'teams',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'badge',t.badge,
       'worker_ids',t.worker_ids,'mode',t.mode,'version',t.version) order by t.created_at,t.id)
       from public.dc_teams t where t.company_id=c),'[]'::jsonb),
    'unlocked',public.dc_teams_unlocked(c),
    'specialist',case when camp.quarters_level>=2 and at_time<camp.energy_reset_at then
      (select o.profile||jsonb_build_object('id',o.id,'operating_day',o.operating_day,'hired',o.hired_at is not null)
       from public.dc_shift_offers o where o.company_id=c and o.operating_day=camp.energy_day) end,
    'next_specialist',public.dc_shift_role(camp.energy_day+1),
    'office4',exists(select 1 from public.dc_shift_flags where office4))
  from public.dc_companies camp where camp.id=c
$$;

-- The owner-authorized adapter holds the company lock and checks the request
-- receipt and revision. It advances that revision once for the entire command.
create function public.dc_shift_staff_action(c uuid,op text,payload jsonb,at_time timestamptz) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare
  camp public.dc_companies%rowtype;
  flags public.dc_shift_flags%rowtype;
  tag public.dc_teams%rowtype;
  team_id uuid;
  selected uuid[];
  members jsonb;
  member_id uuid;
  selection text;
  team_name text;
  profile_row jsonb;
  offers jsonb[]:='{}';
  cost integer:=0;
  single_hire boolean:=false;
  i integer;
begin
  if jsonb_typeof(payload) is distinct from 'object' or at_time is null or op is null
     or op not in ('save_team','delete_team','hire_team','upgrade_office') then
    raise exception 'Invalid staffing request.';
  end if;
  select * into strict camp from public.dc_companies where id=c for update;
  if op in ('hire_team','upgrade_office') then
    select * into flags from public.dc_shift_flags where singleton for share;
    if flags.purchases is not true then raise exception 'New staffing purchases are paused.'; end if;
  end if;
  if op='upgrade_office' then
    if payload<>'{}'::jsonb then raise exception 'Invalid office request.'; end if;
    if flags.office4 is not true then raise exception 'Office IV purchases are paused.'; end if;
    if camp.office_level<>3 or camp.quarters_level<>3 then raise exception 'Office III and Quarters III required.'; end if;
    if not exists(select 1 from public.dc_research_orders where company_id=c and research_key='workforce_2' and completed_at<=at_time) then
      raise exception 'Complete Long Shift Training first.';
    end if;
    if camp.cash<3602 then raise exception 'Office IV costs 3,600 cr plus a 2 cr reserve.'; end if;
    update public.dc_companies set cash=cash-3600,office_level=4 where id=c;
    insert into public.dc_logs(company_id,kind,title,created_at) values(c,'upgraded','Mine Office IV opened. Four crews can work at once.',at_time);
    return jsonb_build_object('office_level',4,'cost',3600);
  end if;

  if op in ('delete_team','save_team') and (op='delete_team' or payload->>'id' is not null) then
    select * into tag from public.dc_teams where company_id=c and id::text=payload->>'id' for update;
    if not found then raise exception 'Team unavailable. Refresh the crew board.'; end if;
    if payload?'version' and payload->'version' is distinct from to_jsonb(tag.version) then raise exception 'Team changed. Review the latest roster.'; end if;
    team_id:=tag.id;
  end if;
  if op='delete_team' then
    if payload-array['id','version']<>'{}'::jsonb then raise exception 'Invalid team request.'; end if;
    delete from public.dc_teams where company_id=c and id=team_id;
    return jsonb_build_object('team_id',team_id,'version',tag.version);
  end if;

  selection:=case op when 'hire_team' then 'candidate_ids' else 'worker_ids' end;
  members:=payload->selection;
  if jsonb_typeof(members) is distinct from 'array' or jsonb_array_length(members) not between 1 and 3 then
    raise exception 'Choose one to three people.';
  end if;
  if exists(select 1 from jsonb_array_elements_text(members) as e(value)
     where value is null or value!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
    raise exception 'Invalid roster identity.';
  end if;
  selected:=array(select value::uuid from jsonb_array_elements_text(members) with ordinality as e(value,n) order by n);
  if (select count(distinct value) from unnest(selected) value)<>cardinality(selected) then raise exception 'Choose different people.'; end if;
  single_hire:=op='hire_team' and cardinality(selected)=1;
  if not public.dc_teams_unlocked(c) then raise exception 'Collect your first haul before naming a crew.'; end if;
  if single_hire then
    if payload-selection<>'{}'::jsonb then raise exception 'Choose two or three applicants to form a team.'; end if;
  else
    if payload-array[selection,'name','badge','mode','id','version']<>'{}'::jsonb
       or (op='hire_team' and (payload?'id' or payload?'version')) or (team_id is null and payload?'version') then raise exception 'Invalid team request.'; end if;
    team_name:=btrim(payload->>'name');
    if jsonb_typeof(payload->'name') is distinct from 'string' or char_length(team_name) not between 1 and 24
       or team_name!~'^[A-Za-z0-9][A-Za-z0-9 .''-]*$' then raise exception 'Use a short crew name starting with a letter or number.'; end if;
    if coalesce(payload->>'badge','') not in ('pick','lamp','cart','gear','crystal','rail')
       or payload->>'mode' not in ('explore','extract','survey','infrastructure') then raise exception 'Invalid badge or operation.'; end if;
    if exists(select 1 from public.dc_teams where company_id=c and id is distinct from team_id and lower(name)=lower(team_name)) then
      raise exception 'That crew name is taken.';
    end if;
    if team_id is null and (select count(*) from public.dc_teams where company_id=c)>=6 then raise exception 'Remove one of the six saved crews first.'; end if;
  end if;

  if op='hire_team' then
    if at_time>=camp.energy_reset_at or (at_time at time zone camp.timezone)::date<>camp.energy_day then
      raise exception 'The applicant board has changed. Review today''s offers.';
    end if;
    -- Reprice and validate every UUID before writing even the first worker.
    foreach member_id in array selected loop
      profile_row:=null;
      if not single_hire then
        select x.profile into profile_row from public.dc_candidates x where x.id=member_id and x.company_id=c
          and x.operating_day=camp.energy_day and x.hired_worker_id is null for update;
      end if;
      if profile_row is null and camp.quarters_level>=2 then
        select x.profile into profile_row from public.dc_shift_offers x where x.id=member_id and x.company_id=c
          and x.operating_day=camp.energy_day and x.hired_worker_id is null for update;
      end if;
      if profile_row is null then raise exception 'An applicant is no longer available. Review today''s offers.'; end if;
      cost:=cost+(profile_row->>'hire_cost')::integer;
      offers:=array_append(offers,profile_row);
    end loop;
    if (select count(*) from public.dc_workers where company_id=c)+cardinality(selected)>3+3*camp.quarters_level then
      raise exception 'Not enough free beds for the whole crew.';
    end if;
    if camp.cash-cost<2 then raise exception 'Keep a 2 cr operating reserve after hiring.'; end if;
    for i in 1..cardinality(selected) loop
      member_id:=selected[i]; profile_row:=offers[i];
      insert into public.dc_workers(id,company_id,template_key,name,specialty,traits,stats,wage)
        values(member_id,c,'hire:'||member_id,profile_row->>'name',profile_row->>'specialty',
           array(select jsonb_array_elements_text(profile_row->'traits')),profile_row->'stats',(profile_row->>'wage')::integer);
      update public.dc_candidates set hired_worker_id=member_id,hired_at=at_time where company_id=c and id=member_id;
      if not found then
        update public.dc_shift_offers set hired_worker_id=member_id,hired_at=at_time where company_id=c and id=member_id;
      end if;
      insert into public.dc_logs(company_id,kind,title,created_at) values(c,'hired',(profile_row->>'name')||' joined the crew.',at_time);
    end loop;
    update public.dc_companies set cash=cash-cost where id=c;
  end if;
  if not single_hire then
    if team_id is null then
      insert into public.dc_teams(company_id,name,badge,worker_ids,mode,created_at,updated_at)
        values(c,team_name,payload->>'badge',selected,payload->>'mode',at_time,at_time) returning * into tag;
    else
      update public.dc_teams set name=team_name,badge=payload->>'badge',worker_ids=selected,mode=payload->>'mode',
        version=version+1,updated_at=at_time where id=team_id and company_id=c returning * into tag;
    end if;
  end if;
  if op='hire_team' then return jsonb_build_object('team_id',tag.id,'worker_ids',selected,'cost',cost); end if;
  return jsonb_build_object('team_id',tag.id,'version',tag.version);
end $$;

revoke execute on function public.dc_teams_unlocked(uuid),public.dc_shift_team_guard(),
  public.dc_shift_role(date),public.dc_shift_offer_profile(uuid,date),public.dc_shift_rotate_offer(),
  public.dc_buildings_v7(public.dc_companies),public.dc_buildings_v7_before_office4(public.dc_companies),
  public.dc_shift_staff(uuid,timestamptz),public.dc_shift_staff_action(uuid,text,jsonb,timestamptz)
  from public,anon,authenticated,service_role;
commit;
