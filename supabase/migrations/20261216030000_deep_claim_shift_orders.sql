-- Night Shift. All writes below use the existing authenticated company row lock.
-- The economic timestamp belongs to the paid event. applied_at always belongs to this sync.
begin;
create table public.dc_managers (
 company_id uuid primary key references public.dc_companies(id),
 level integer not null default 0 check(level between 0 and 2),
 cursor bigint not null default 0 check(cursor>=0)
);
create table public.dc_shift_orders (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.dc_companies(id),
 policy jsonb not null check(policy->>'version'='1'), gear jsonb not null,
 started_at timestamptz not null, ends_at timestamptz not null check(ends_at>started_at and ends_at<=started_at+interval '6 hours'),
 status text not null check(status in ('working','wrapping','complete','stopped','held','expired')),
 reason text, spent int not null default 0 check(spent>=0 and spent<=(policy->>'max_spend')::int),
 stored jsonb not null default '{}', held int[] not null default '{}', store_enabled boolean not null,
 unique(company_id,id)
);
create unique index dc_shift_live on public.dc_shift_orders(company_id) where status in ('working','wrapping');
create index dc_shift_history on public.dc_shift_orders(company_id,started_at desc,id);
create table public.dc_shift_legs (
 company_id uuid not null, order_id uuid not null, crew int not null check(crew between 1 and 2),
 ordinal int not null check(ordinal between 1 and 3), job_id uuid not null unique references public.dc_expeditions(id),
 fee integer not null check(fee = case when ordinal=1 then 0 else 2 end),
 primary key(order_id,crew,ordinal),foreign key(company_id,order_id) references public.dc_shift_orders(company_id,id)
);
create table public.dc_shift_events (
 seq bigint generated always as identity primary key,company_id uuid not null references public.dc_companies(id),
 order_id uuid, job_id uuid,kind text not null,at timestamptz not null,applied_at timestamptz not null default clock_timestamp(),
 detail jsonb not null, foreign key(company_id,order_id) references public.dc_shift_orders(company_id,id)
);
create index dc_shift_recent on public.dc_shift_events(company_id,seq desc);
create unique index dc_shift_job_once on public.dc_shift_events(job_id,kind) where kind in ('start','return');
create table public.dc_shift_grants (
 company_id uuid not null references public.dc_companies(id), job_id uuid primary key,
 order_id uuid, foreign key(company_id,order_id) references public.dc_shift_orders(company_id,id)
);
create unique index dc_shift_manual_grant on public.dc_shift_grants(company_id) where order_id is null;

do $$ declare t text; begin
 foreach t in array array['dc_managers','dc_shift_orders','dc_shift_legs','dc_shift_events','dc_shift_grants'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on table public.%I from public,anon,authenticated',t);
 end loop;
end $$;

-- Terminal revocation survives a later reinstall, restored membership or flag change.
-- Do not erase paid work or give an administrator a way to read the order.
create function public.dc_shift_revoke() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare club uuid; member uuid; target_asset uuid;
begin
 case tg_table_name
 when 'club_members' then
   if tg_op='UPDATE' and new.user_id=old.user_id and new.club_id=old.club_id then return null; end if;
   club:=old.club_id;member:=old.user_id;
 when 'club_installed_assets' then
   if not exists(select 1 from public.platform_assets where id=old.asset_id and slug='deep-claim') then return null;end if;
   if tg_op='UPDATE' and new.asset_id=old.asset_id and new.club_id=old.club_id and new.enabled and new.visible_to_members then return null; end if;
   club:=old.club_id;
 when 'clubs' then
   if new.status='active' then return null;end if;club:=old.id;
 when 'platform_assets' then
   if old.slug<>'deep-claim' or (new.slug='deep-claim' and new.is_active) then return null; end if;
 when 'dc_shift_flags' then
   if tg_op='UPDATE' and (new.automation or not old.automation) then return null;end if;
 when 'dh_private_accounts' then member:=new.user_id;
 end case;
 delete from public.dc_shift_grants g using public.dc_companies c
  where g.company_id=c.id and (club is null or c.club_id=club) and (member is null or c.user_id=member);
 update public.dc_shift_orders o set status='stopped',reason='authority_revoked',store_enabled=false
 from public.dc_companies c where o.company_id=c.id and (club is null or c.club_id=club) and (member is null or c.user_id=member)
 and o.status in ('working','wrapping');
 return null;
end $$;
create trigger dc_shift_membership after delete or update of user_id,club_id on public.club_members for each row execute function public.dc_shift_revoke();
create trigger dc_shift_assets after delete or update of asset_id,club_id,enabled,visible_to_members on public.club_installed_assets for each row execute function public.dc_shift_revoke();
create trigger dc_shift_status after update of status on public.clubs for each row execute function public.dc_shift_revoke();
create trigger dc_shift_platform after update of slug,is_active on public.platform_assets for each row execute function public.dc_shift_revoke();
create trigger dc_shift_automation after delete or update of automation on public.dc_shift_flags for each row execute function public.dc_shift_revoke();
create trigger dc_shift_private after insert on public.dh_private_accounts for each row execute function public.dc_shift_revoke();

create function public.dc_shift_event(c uuid,o uuid,j uuid,action text,t timestamptz,info jsonb default '{}') returns void
 language sql security definer set search_path=public,pg_temp as $$
 insert into public.dc_shift_events(company_id,order_id,job_id,kind,at,detail) values(c,o,j,action,t,info)
$$;
create function public.dc_shift_free(c uuid) returns integer language sql stable security definer set search_path=public,pg_temp as $$
 select 120*(2^(warehouse_level-1))::integer-coalesce((select sum(quantity) from public.dc_inventory where company_id=c),0)::integer
 from public.dc_companies where id=c
$$;
create function public.dc_shift_units(goods jsonb) returns integer language sql immutable as $$
 select coalesce(sum(value::integer),0)::integer from jsonb_each_text(goods)
$$;
create function public.dc_shift_ready(c uuid) returns table(job_id uuid,due timestamptz,goods jsonb) language sql stable security definer set search_path=public,pg_temp as $$
 select id,completes_at,cargo from public.dc_expeditions where company_id=c and status='ready'
 union all select id,completes_at,outputs from public.dc_production_jobs where company_id=c and status='ready' and equipment_outputs='[]'
$$;
create function public.dc_shift_qualified(c uuid) returns integer language sql stable security definer set search_path=public,pg_temp as $$
 select count(*)::integer from public.dc_shift_orders o where company_id=c and status='complete'
 and (select count(*) from public.dc_shift_legs l where l.order_id=o.id)>=2
$$;
create function public.dc_shift_requirements(c uuid) returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare lvl int:=coalesce((select level from public.dc_managers where company_id=c),0);
 office int:=(select office_level from public.dc_companies where id=c); needed text[]:='{}'; paid int;
begin
 if lvl=0 then
  if office<2 then needed:=array_append(needed,'Upgrade the Mine Office to level 2'); end if;
  select count(*) into paid from (select 1 from public.dc_expeditions where company_id=c and status<>'active' and mode in ('explore','extract') limit 3) s;
  if paid<3 then needed:=array_append(needed,format('Complete 3 mining shifts (%s/3)',paid));end if;
  if not public.dc_teams_unlocked(c) then needed:=array_append(needed,'Collect your first haul'); end if;
 elsif lvl=1 then
  if office<3 then needed:=array_append(needed,'Upgrade the Mine Office to level 3');end if;
  if not exists(select 1 from public.dc_research_orders where company_id=c and research_key='workforce_1' and completed_at is not null)
    then needed:=array_append(needed,'Finish Crew Coordination');end if;
  if public.dc_shift_qualified(c)<3 then needed:=array_append(needed,'Finish 3 orders with at least 2 returns each');end if;
 end if;
 return to_jsonb(needed);
end $$;
-- A single eligibility check for immediate and deferred starts. Do not forward
-- internal quote keys (including the exact extraction quantity or survey plan).
create function public.dc_shift_row(c uuid, item jsonb, t timestamptz, fee int default 0) returns jsonb
 language plpgsql security definer set search_path=public,pg_temp as $$
declare px int:=(item->>'x')::int; py int:=(item->>'y')::int; mins int:=(item->>'minutes')::int;
 ids uuid[]:=array(select v::uuid from jsonb_array_elements_text(item->'worker_ids') v);
 team uuid:=(item->>'team_id')::uuid; q jsonb; reason text; stock int; travel int;
begin
 if cardinality(ids) not between 1 and 3 or (select count(distinct v) from unnest(ids) v)<>cardinality(ids) or
   (select count(*) from public.dc_workers where company_id=c and id=any(ids))<>cardinality(ids) then
  raise exception 'Choose up to three different employees from your company.';
 end if;
 if team is not null and fee=0 and not exists(select 1 from public.dc_teams where company_id=c and id=team and worker_ids=ids)
 then raise exception 'That team changed. Review its members again.'; end if;
 if mins is null or mins not in (20,60,180) or px is null or py is null then raise exception 'Choose a shift and a known site.'; end if;
 select remaining into stock from public.dc_tiles where company_id=c and x=px and y=py;
 if coalesce(stock,0)<=0 then reason:='Choose a known deposit with ore left.';
 else
  begin
   q:=public.dc_preview_operation_v7(c,ids,'extract',px,py,mins,false,null,t);
   if not (q->>'allowed')::boolean then reason:=coalesce(q->'reasons'->>0,'Review the worksite.');end if;
   select sum((v->>'duration_seconds')::int) into travel from jsonb_array_elements(q->'stages') v where v->>'key' in ('travel','return');
  exception when raise_exception then reason:=sqlerrm;
  end;
 end if;
 return jsonb_build_object('x',px,'y',py,'minutes',mins,'team_id',team,'worker_ids',ids,'allowed',reason is null,'reason',reason,
 'wages',coalesce((q->>'wages')::int,0),'fee',fee,'energy',coalesce((q->>'energy_per_worker')::int,0),'duration_seconds',mins*60,
 'space',least(coalesce(stock,0),coalesce((q->>'cargo_capacity')::int,0),coalesce((q->'estimated_yield'->>'max')::int,0)),
 'risk_bps',coalesce((q->'conditions'->>'incident_chance_percent')::int,0)*100,
 'estimated_yield',coalesce(q->'estimated_yield','{"min":0,"max":0}'::jsonb),'travel_seconds',coalesce(travel,0));
end $$;

create function public.dc_shift_gear(c uuid, crew jsonb) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(jsonb_agg(jsonb_build_array(worker_id,id) order by worker_id,id),'[]') from public.dc_equipment
 where company_id=c and retired_at is null and worker_id in(select v::uuid from jsonb_array_elements_text(crew->'worker_ids') v)
$$;
create function public.dc_shift_policy(c uuid,p jsonb) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare r jsonb; spots jsonb:=p->'sites'; ids uuid[]:='{}'; people uuid[]; z jsonb; j uuid;
begin
 if (select automation from public.dc_shift_flags) is not true or
    exists(select 1 from public.dc_shift_orders where company_id=c and status in ('working','wrapping')) then raise exception 'Manager unavailable or already on duty.';end if;
 if jsonb_typeof(p) is distinct from 'object' or not (p ?& array['version','mode','crews','sites','priority','allow_other_materials','max_elapsed_minutes','max_spend','cash_floor','energy_floor','storage_headroom','max_delay_risk_bps','store_order_cargo','store_extra_job_ids']) or
    (p-array['version','mode','crews','sites','priority','quotas','allow_other_materials','max_elapsed_minutes','max_spend','cash_floor','energy_floor','gear_floor','min_margin','storage_headroom','max_delay_risk_bps','store_order_cargo','store_extra_job_ids'])<>'{}'
    or jsonb_typeof(p->'crews')<>'array' or jsonb_typeof(spots)<>'array' or jsonb_typeof(p->'priority')<>'array' or
    jsonb_typeof(p->'allow_other_materials')<>'boolean' or jsonb_typeof(p->'store_order_cargo')<>'boolean' or
    jsonb_typeof(p->'store_extra_job_ids')<>'array' or jsonb_typeof(coalesce(p->'quotas','{}'))<>'object'
    or exists(select 1 from jsonb_each(p) where value='null') then raise exception 'Invalid shift instructions.'; end if;
 if p->'version'<>'1' or p->>'mode' not in ('list','available') or jsonb_array_length(p->'crews') not between 1 and coalesce((select level from public.dc_managers where company_id=c),0)
   or jsonb_array_length(spots) not between 1 and 12 or jsonb_array_length(p->'priority') not between 1 and 12
   or (p->>'max_elapsed_minutes')::int not between 20 and 360 or (p->>'cash_floor')::int not between 2 and 100000000
   or (p->>'max_spend')::int not between 1 and 1000000 or (p->>'energy_floor')::int not between 0 and 5
   or coalesce((p->>'gear_floor')::int,0) not between 0 and 1000 or (p->>'storage_headroom')::int not between 0 and 480
   or coalesce((p->>'min_margin')::int,0) not between 0 and 99999
   or (p->>'max_delay_risk_bps')::int not between 0 and 10000
   or exists(select 1 from jsonb_each(p) where key in ('max_elapsed_minutes','max_spend','energy_floor','cash_floor','gear_floor','min_margin','storage_headroom','max_delay_risk_bps') and (jsonb_typeof(value)<>'number' or value::text!~'^[0-9]+$'))
   then raise exception 'Review shift limits and manager level.';end if;
 for r in select value from jsonb_array_elements(p->'crews') loop
  people:=array(select v::uuid from jsonb_array_elements_text(r->'worker_ids') v);
  if (r-array['worker_ids','team_id','starts','minutes'])<>'{}' or jsonb_typeof(r->'starts') is distinct from 'number'
   or (r->>'starts')::int not between 1 and 3 or jsonb_typeof(r->'minutes') is distinct from 'array'
   or jsonb_array_length(r->'minutes') not between 1 and 3 or exists(select 1 from jsonb_array_elements(r->'minutes') v where v not in ('20','60','180'))
   or r->'worker_ids'<>to_jsonb(people) or r->>'team_id'<>((r->>'team_id')::uuid)::text
   or (select count(distinct value) from jsonb_array_elements(r->'minutes'))<>jsonb_array_length(r->'minutes')
   or people && ids or not exists(select 1 from public.dc_teams where company_id=c and id=(r->>'team_id')::uuid and worker_ids=people)
    then raise exception 'Choose separate saved crews and valid shift lengths.'; end if;
  ids:=ids||people;
 end loop;
 if (select count(distinct value) from jsonb_array_elements(spots))<>jsonb_array_length(spots) then raise exception 'Remove duplicate sites.';end if;
 for z in select value from jsonb_array_elements(spots) loop
  if jsonb_array_length(z)<>2 or jsonb_typeof(z->0)<>'number' or jsonb_typeof(z->1)<>'number' or not exists(
   select 1 from public.dc_tiles a where company_id=c and x=(z->>0)::int and y=(z->>1)::int and remaining>0
    and ((p->>'allow_other_materials')::boolean or p->'priority' ? material) and jsonb_array_length(public.dc_route_v1(c,x,y))>0
    and not exists(select 1 from public.dc_reservations b where b.company_id=c and b.x=a.x and b.y=a.y))
   then raise exception 'Approve only open, connected deposits on the revealed map.'; end if;
 end loop;
 if exists(select 1 from jsonb_each(coalesce(p->'quotas','{}')) where not(p->'priority' ? key) or jsonb_typeof(value)<>'number' or (value::text)::int not between 1 and 100000)
  or exists(select 1 from jsonb_array_elements_text(p->'priority') mat where mat is null or mat not in ('stone','clay','coal','copper_ore','tin_ore','iron_ore','quartz','silver_ore','amethyst','gold_ore','nickel_ore','sulfur'))
  or (select count(distinct mat) from jsonb_array_elements_text(p->'priority') mat)<>jsonb_array_length(p->'priority')
  then raise exception 'Review material priorities and quotas.'; end if;
 if jsonb_array_length(p->'store_extra_job_ids')>7 or
    (select count(distinct value) from jsonb_array_elements_text(p->'store_extra_job_ids') where value=(value::uuid)::text)<>jsonb_array_length(p->'store_extra_job_ids')
 then raise exception 'Review additional storage permissions.';end if;
 for j in select value::uuid from jsonb_array_elements_text(p->'store_extra_job_ids') loop
  if exists(select 1 from public.dc_shift_grants where job_id=j) or not (exists(select 1 from public.dc_expeditions e where company_id=c and id=j and mode in ('extract','explore') and status='active' and not tutorial
    and not exists(select 1 from public.dc_shift_legs where job_id=j)) or exists(select 1 from public.dc_production_jobs where company_id=c and id=j and status='active' and equipment_outputs='[]'))
   then raise exception 'Only unassigned incoming material loads may be approved.'; end if;
 end loop;
end $$;

-- Called for each lane at review and at its actual return. Only approved
-- coordinates participate. Priority ties use the published upper estimate.
create function public.dc_shift_choose(c uuid,p jsonb,lane int,t timestamptz,deadline timestamptz,
 used int, paid int, goods jsonb, consumed int, reserved jsonb, room int, extra int, gear jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r jsonb:=p->'crews'->(lane-1); people uuid[]:=array(select v::uuid from jsonb_array_elements_text(r->'worker_ids') v);
 z jsonb; mat text; mins int; candidate jsonb; best jsonb; required_energy int; quota int; priority int; rate int; fee int:=case when used>0 then 2 else 0 end;
 why text; fail text; bestkey int[]; score int[]; floor_cash int:=(p->>'cash_floor')::int; n int; cash int;
begin
 select a.cash into cash from public.dc_companies a where id=c;
 if t>=deadline then return jsonb_build_object('blocked','window_closed'); end if;
 if exists(select 1 from public.dc_expeditions where company_id=c and status='ready') then return jsonb_build_object('blocked','ready_manual_haul');end if;
 if exists(select 1 from public.dc_production_jobs where company_id=c and status='ready') then return jsonb_build_object('blocked','ready_production');end if;
 if (select count(*) from public.dc_discoveries where company_id=c and status='pending')>=24 then return jsonb_build_object('blocked','find_review');end if;
 if not exists(select 1 from public.dc_teams where company_id=c and id=(r->>'team_id')::uuid and worker_ids=people)
    or public.dc_shift_gear(c,r)<>gear or exists(select 1 from public.dc_workers where company_id=c and id=any(people) and assigned_job_id is not null)
 then return jsonb_build_object('blocked','crew_changed');end if;
 for z in select value from jsonb_array_elements(p->'sites') loop
  select material into mat from public.dc_tiles where company_id=c and x=(z->>0)::int and y=(z->>1)::int and remaining>0;
  if p->>'mode'='list' and used>0 and exists(
    select 1 from public.dc_shift_orders a join public.dc_shift_legs l on l.order_id=a.id
      join public.dc_expeditions e on e.id=l.job_id
    where a.company_id=c and a.status='working' and e.target_x=(z->>0)::int and e.target_y=(z->>1)::int
  ) then continue; end if;
  if mat is null then fail:='exhausted';continue;end if;
  if exists(select 1 from jsonb_array_elements(reserved) where value=z) then
   if p->>'mode'='list' and used>0 then return jsonb_build_object('blocked','site_busy');end if;
   fail:='site_busy';continue;
  end if;
  quota:=coalesce((p->'quotas'->>mat)::int,1000000)-coalesce((goods->>mat)::integer,0);
  if quota<=0 then fail:='goal_met';continue;end if;
  select coalesce(min(ord),100) into priority from jsonb_array_elements_text(p->'priority') with ordinality a(material,ord) where a.material=mat;
  if priority=100 and not (p->>'allow_other_materials')::boolean then continue; end if;
  for mins in select distinct value::int from jsonb_array_elements_text(r->'minutes') order by 1 loop
   required_energy:=case mins when 20 then 1 when 60 then 2 else 3 end;
   candidate:=public.dc_shift_row(c,jsonb_build_object('worker_ids',people,'x',z->0,'y',z->1,'minutes',mins),t,fee);
   n:=(candidate->>'wages')::int+fee;
   why:=case
    when t+make_interval(mins=>mins)>deadline then 'window_closed'
    when consumed+required_energy>6 or exists(select 1 from public.dc_workers where company_id=c and id=any(people) and energy < (p->>'energy_floor')::int+required_energy) then 'energy_floor'
    when exists(select 1 from public.dc_equipment where company_id=c and worker_id=any(people) and retired_at is null and greatest(0,durability-2*required_energy)<coalesce((p->>'gear_floor')::int,0)) then 'gear_floor'
    when paid+extra+n>(p->>'max_spend')::int then 'spend_cap'
    when cash-extra-n<floor_cash then 'cash_floor'
    when (candidate->>'risk_bps')::int>(p->>'max_delay_risk_bps')::int then 'risk_limit'
    when (candidate->>'space')::int+(p->>'storage_headroom')::int>room then 'storage_full'
    when not (candidate->>'allowed')::boolean then 'no_eligible_site'
    -- Only use the public low estimate. Unsold cargo never funds another departure.
    when p ? 'min_margin' and (candidate->'estimated_yield'->>'min')::int * coalesce(public.dc_price_v1(mat),0) - n < (p->>'min_margin')::int then 'min_margin'
    end;
   if why is not null then fail:=why;continue;end if;
   rate:=least(quota,(candidate->'estimated_yield'->>'max')::int)*(6/required_energy);
   score:=array[priority,-rate,mins,n,(candidate->>'risk_bps')::int,(z->>1)::int,(z->>0)::int];
   if bestkey is null or score<bestkey then bestkey:=score;best:=candidate||jsonb_build_object('team_id',r->>'team_id','skipped',fail);end if;
  end loop;
  if p->>'mode'='list' then exit;end if;
 end loop;
 return coalesce(best,jsonb_build_object('blocked',coalesce(fail,'no_eligible_site')));
end $$;
-- Preview is derived from a single revision. Its digest covers the complete
-- request and financial result, excluding wall clock and secret data.
create function public.dc_shift_review(c uuid,action text,body jsonb,t timestamptz) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 account public.dc_companies%rowtype; pick jsonb; r jsonb; p jsonb:=body->'policy';
 tickets jsonb:='[]'; workers uuid[]:='{}'; ids uuid[]; seen jsonb:='[]'; coords jsonb;
 free int:=public.dc_shift_free(c); room int:=free; cost int:=0; size int:=0; lane int:=0; reasons text[]:='{}';
 candidate jsonb; outdata jsonb; pending record; k text; qty int; take jsonb; transfers jsonb:='[]'; why text; slots int;
begin
 select * into strict account from public.dc_companies where id=c;
 slots:=account.office_level-(select count(*) from public.dc_expeditions where company_id=c and status='active');
 if action='store_ready' then
  ids:=array(select v::uuid from jsonb_array_elements_text(body->'job_ids') v);
  if cardinality(ids) not between 1 and 7 or cardinality(ids)<>(select count(*) from public.dc_shift_ready(c) where job_id=any(ids))
   then raise exception 'Review the available loads. Equipment needs a separate collection.'; end if;
  for pending in select * from public.dc_shift_ready(c) where job_id=any(ids) order by due,job_id loop
   take:='{}';
   foreach k in array public.dc_resources_v1() loop
    qty:=least(free-size,coalesce((pending.goods->>k)::int,0));
    if qty>0 then take:=take||jsonb_build_object(k,qty);size:=size+qty;end if;
   end loop;
   transfers:=transfers||jsonb_build_array(jsonb_build_object('job_id',pending.job_id,'goods',take));
  end loop;
  if size=0 then reasons:=array_append(reasons,'Make room in Stores before collecting.');end if;
 elsif action='dispatch_batch' then
  if jsonb_typeof(body->'rows') is distinct from 'array' or jsonb_array_length(body->'rows') not between 2 and 4 then raise exception 'Choose two to four crews.';end if;
  if not public.dc_teams_unlocked(c) then raise exception 'Collect the first haul before splitting crews.';end if;
  for r in select value from jsonb_array_elements(body->'rows') loop
   lane:=lane+1; why:=null;
   if r-array['x','y','worker_ids','minutes','team_id']<>'{}' then raise exception 'Use a known deposit, workers and shift length.';end if;
   ids:=array(select v::uuid from jsonb_array_elements_text(r->'worker_ids') v);
   candidate:=public.dc_shift_row(c,r,t);
   coords:=jsonb_build_array((candidate->>'x')::int,(candidate->>'y')::int);
   cost:=cost+(candidate->>'wages')::int;
   size:=size+(candidate->>'space')::int;
   why:=case when ids && workers then 'A worker is already on this plan.'
      when exists(select 1 from jsonb_array_elements(seen) where value=coords) then 'Choose a separate deposit.'
      when lane>slots then 'No free office slot.'
      when account.cash<cost then 'Not enough credits to pay all crews.'
      else candidate->>'reason' end;
   if why is not null then reasons:=array_append(reasons,format('Crew %s · %s',lane,why));end if;
   tickets:=tickets||jsonb_build_array(candidate||jsonb_build_object('allowed',why is null,'reason',why));
   workers:=workers||ids;seen:=seen||jsonb_build_array(coords);
  end loop;
 elsif action='sign_order' then
  perform public.dc_shift_policy(c,p);
  room:=free-public.dc_shift_incoming(c);
  for r in select value from jsonb_array_elements(p->'crews') loop
   lane:=lane+1;
   candidate:=public.dc_shift_choose(c,p,lane,t,t+make_interval(mins=>(p->>'max_elapsed_minutes')::int),0,0,'{}',0,seen,room-size,cost,public.dc_shift_gear(c,r));
   if lane>slots then reasons:=array_append(reasons,'No free office slot.');
   elsif candidate ? 'blocked' then reasons:=array_append(reasons,candidate->>'blocked');
   else
    seen:=seen||jsonb_build_array(jsonb_build_array(candidate->'x',candidate->'y'));
    tickets:=tickets||jsonb_build_array(candidate);
    size:=size+(candidate->>'space')::int;cost:=cost+(candidate->>'wages')::int;
   end if;
  end loop;
 else raise exception 'Unknown shift review.'; end if;
 outdata:=jsonb_build_object('allowed',cardinality(reasons)=0,'reasons',reasons,'cost',cost,'space',size,'free',greatest(0,room),'rows',tickets,
    'revision',account.revision,'transfers',transfers);
 return outdata||jsonb_build_object('review_hash',encode(sha256(convert_to(jsonb_build_array(c,action,body,outdata)::text,'UTF8')),'hex'));
end $$;

create function public.dc_shift_launch(c uuid,o uuid,lane int,num int,r jsonb,t timestamptz,request_key uuid) returns uuid
 language plpgsql security definer set search_path=public,pg_temp as $$
declare j uuid;fee int:=(r->>'fee')::int;result public.dc_expeditions%rowtype;
begin
 j:=public.dc_shift_dispatch(c,array(select v::uuid from jsonb_array_elements_text(r->'worker_ids') v),
     (r->>'x')::int,(r->>'y')::int,(r->>'minutes')::int,t,md5('shift:'||request_key||':'||lane||':'||num)::uuid);
 select * into strict result from public.dc_expeditions where company_id=c and id=j;
 if result.wages<>(r->>'wages')::int then raise exception 'Quote changed during dispatch';end if;
 if o is not null then
  insert into public.dc_shift_legs values(c,o,lane,num,j,fee);
  if fee>0 then update public.dc_companies set cash=cash-fee where id=c;end if;
  update public.dc_shift_orders set spent=spent+result.wages+fee where id=o;
  if (select store_enabled from public.dc_shift_orders where id=o) then insert into public.dc_shift_grants values(c,j,o);end if;
 end if;
 perform public.dc_shift_event(c,o,j,'start',t,jsonb_build_object('crew',lane,'ordinal',num,'x',result.target_x,'y',result.target_y,
   'material',(select material from public.dc_tiles where company_id=c and x=result.target_x and y=result.target_y),
   'minutes',result.duration_minutes,'wages',result.wages,'fee',fee,'worker_ids',r->'worker_ids','team_id',r->'team_id','skipped',r->>'skipped','completes_at',result.completes_at));
 return j;
end $$;

create function public.dc_shift_transfer(c uuid,j uuid,o uuid,t timestamptz) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare moved jsonb; delta record;
begin
 moved:=public.dc_shift_store(c,j,t);
 if o is not null and exists(select 1 from public.dc_shift_legs where order_id=o and job_id=j) then
  for delta in select * from jsonb_each_text(moved) loop
   update public.dc_shift_orders set stored=stored||jsonb_build_object(delta.key,coalesce((stored->>delta.key)::int,0)+delta.value::int) where id=o;
  end loop;
 end if;
 perform public.dc_shift_event(c,o,j,'store',t,jsonb_build_object('goods',moved));
 return moved;
end $$;

-- All relevant jobs at one instant settle before permissions are consumed.
-- A return is the only occasion for a new launch. Internal settlement applies
-- the due day boundary, milestones, equipment, prior versions and research.
create function public.dc_shift_advance(c uuid,cutoff timestamptz) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare boundary timestamptz; previous_time timestamptz; steps int:=0; item record; o public.dc_shift_orders%rowtype;
 leg record; selection jsonb; why text; state text; lane int; remaining int; rev int;
begin
 perform 1 from public.dc_shift_flags for share;
 if not exists(select 1 from public.dc_shift_orders where company_id=c and status in ('working','wrapping'))
   and not exists(select 1 from public.dc_shift_grants where company_id=c) then return;end if;
 if cutoff is null or cutoff>clock_timestamp() then raise exception 'Invalid reconciliation cutoff';end if;
 loop
  select min(due) into boundary from (
   select e.completes_at due from public.dc_expeditions e where e.company_id=c and e.status='active'
   union all select completes_at from public.dc_production_jobs where company_id=c and status='active'
  ) times where due<=cutoff;
  exit when boundary is null;
  steps:=steps+1;
  if steps>16 or boundary<=previous_time then raise exception 'Shift timeline did not advance';end if;
  previous_time:=boundary;
  perform public.dc_shift_settle(c,boundary);
  for item in select g.job_id,g.order_id,paid.due from public.dc_shift_grants g join (
    select id,completes_at due from public.dc_expeditions where company_id=c and status<>'active'
    union all select id,completes_at from public.dc_production_jobs where company_id=c and status<>'active'
   ) paid on g.job_id=paid.id where g.company_id=c and paid.due<=boundary order by paid.due,paid.id loop
   if exists(select 1 from public.dc_shift_ready(c) where job_id=item.job_id) then
    perform public.dc_shift_transfer(c,item.job_id,item.order_id,boundary);
   end if;
   delete from public.dc_shift_grants where job_id=item.job_id;
  end loop;
  select * into o from public.dc_shift_orders where company_id=c and status in ('working','wrapping') for update;
  exit when not found and not exists(select 1 from public.dc_shift_grants where company_id=c);
  if o.id is null then continue;end if;
  for leg in select l.crew,l.ordinal,l.job_id,
    (select sum(j.energy_per_worker) from public.dc_shift_legs k join public.dc_expeditions j on j.id=k.job_id where k.order_id=o.id and k.crew=l.crew)::int used_energy
    from public.dc_shift_legs l join public.dc_expeditions e on e.id=l.job_id
    where l.order_id=o.id and e.completes_at=boundary and e.status<>'active' order by l.crew loop
   lane:=leg.crew;
   perform public.dc_shift_event(c,o.id,leg.job_id,'return',boundary,jsonb_build_object('crew',lane));
   if o.status<>'working' or lane=any(o.held) or leg.ordinal>=(o.policy->'crews'->(lane-1)->>'starts')::int then continue;end if;
   select * into o from public.dc_shift_orders where id=o.id;
   selection:=public.dc_shift_choose(c,o.policy,lane,boundary,o.ends_at,leg.ordinal,o.spent,o.stored,leg.used_energy,
     coalesce((select jsonb_agg(jsonb_build_array(e.target_x,e.target_y)) from public.dc_expeditions e
       where e.company_id=c and e.status='active' and e.mode='extract'),'[]'),public.dc_shift_free(c)-public.dc_shift_incoming(c),0,o.gear->(lane-1));
   why:=selection->>'blocked';
   if why is null then
    begin
     perform public.dc_shift_launch(c,o.id,lane,leg.ordinal+1,selection,boundary,o.id);
    exception when raise_exception then
     -- A valid stop must never keep an already funded crew underground.
     why:='review_required';
    end;
   end if;
   if why is not null then
    update public.dc_shift_orders set held=array_append(held,lane),reason=coalesce(reason,why) where id=o.id;
    perform public.dc_shift_event(c,o.id,leg.job_id,'hold',boundary,jsonb_build_object('crew',lane,'reason',why));
   end if;
  end loop;
  select * into o from public.dc_shift_orders where id=o.id;
  if not exists(select 1 from public.dc_shift_legs l join public.dc_expeditions e on e.id=l.job_id where l.order_id=o.id and e.status='active') then
   -- A signed material order or manual load may take longer than all
   -- managed starts. Keep its grant revocable until its own return.
   if exists(select 1 from public.dc_shift_grants where order_id=o.id) then
    update public.dc_shift_orders set status='wrapping' where id=o.id;
    continue;
   end if;
   state:=case when o.reason='owner_stop' then 'stopped' when o.reason='window_closed' then 'expired'
    when o.reason is not null and o.reason<>'goal_met' then 'held' else 'complete' end;
   update public.dc_shift_orders set status=state where id=o.id;
   delete from public.dc_shift_grants where order_id=o.id;
   perform public.dc_shift_event(c,o.id,null,'complete',boundary,jsonb_build_object('state',state));
   update public.dc_companies set revision=revision+1 where id=c;
   exit when not exists(select 1 from public.dc_shift_grants where company_id=c);
  end if;
 end loop;
end $$;

-- All nine existing migrations call through this name for private reads,
-- manual actions and owner syncs. Flush the composed inbox only once, at cutoff.
alter function public.dc_reconcile_v1(uuid,timestamptz) rename to dc_reconcile_before_shifts;
create function public.dc_reconcile_v1(p_company uuid,p_now timestamptz) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform public.dc_shift_advance(p_company,p_now);
 perform public.dc_reconcile_before_shifts(p_company,p_now);
end $$;

-- Manual dispatches have no order or manager event. Resolve the saved crew
-- against paid participants when the receipt is issued, never at return.
-- If the same people have several tags, prefer the matching job type, then
-- the oldest matching tag. Closing or editing a roster cannot transfer credit.
create table public.dc_shift_manual_tags(
 job_id uuid primary key references public.dc_expeditions(id),
 team_id uuid not null
);
alter table public.dc_shift_manual_tags enable row level security;
revoke all on public.dc_shift_manual_tags from public,anon,authenticated;
create function public.dc_shift_tag_manual() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 insert into public.dc_shift_manual_tags(job_id,team_id)
 select e.id,t.id from public.dc_workers w
 join public.dc_expeditions e on e.id=w.assigned_job_id and e.company_id=w.company_id
 join public.dc_teams t on t.company_id=w.company_id
 where w.company_id=new.company_id and w.id=(new.payload->'worker_ids'->>0)::uuid
 and not e.tutorial and e.status='active'
 and array(select unnest(t.worker_ids) order by 1)=
     array(select worker_id from public.dc_expedition_workers where job_id=e.id order by 1)
 order by (t.mode=e.mode) desc nulls last,t.created_at,t.id limit 1;
 return null;
end $$;
create trigger dc_shift_tag_departure after insert on public.dc_requests
 for each row when (new.operation='dispatch_operation') execute function public.dc_shift_tag_manual();

-- Freeze actual team successes at settlement. A later miner clearing the
-- same rock must not retroactively earn the previous crew's badge.
create table public.dc_shift_patches(
 company_id uuid not null references public.dc_companies(id),team_id uuid not null,
 job_id uuid not null references public.dc_expeditions(id), kind text not null check(kind in ('cleared','deep','installed')),
 primary key(company_id,team_id,kind)
);
alter table public.dc_shift_patches enable row level security;
revoke all on public.dc_shift_patches from public,anon,authenticated;
create function public.dc_shift_award() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare team uuid;
begin
 select (detail->>'team_id')::uuid into team from public.dc_shift_events where job_id=new.id and kind='start';
 if team is null then
   delete from public.dc_shift_manual_tags where job_id=new.id returning team_id into team;
 end if;
 if team is null then return null;end if;
 -- v7 installs the reserved project in this same transaction after updating
 -- the expedition. A failed installation rolls the patch back with the work.
 if new.mode='infrastructure' and exists(select 1 from public.dc_infrastructure where job_id=new.id and company_id=new.company_id)
 then insert into public.dc_shift_patches values(new.company_id,team,new.id,'installed') on conflict do nothing;end if;
 if new.target_y>=600 and new.mode in ('extract','explore') and new.cargo<>'{}'::jsonb then insert into public.dc_shift_patches values(new.company_id,team,new.id,'deep') on conflict do nothing;end if;
 if new.mode='extract' and exists(select 1 from public.dc_tiles where company_id=new.company_id and x=new.target_x and y=new.target_y and initial_amount>0 and remaining=0)
 then insert into public.dc_shift_patches values(new.company_id,team,new.id,'cleared') on conflict do nothing;end if;
 return null;
end $$;
create trigger dc_shift_patch after update of status on public.dc_expeditions for each row when (old.status='active' and new.status<>'active') execute function public.dc_shift_award();
create index dc_shift_chronology on public.dc_expeditions(company_id,started_at,id) include(completes_at);
create function public.dc_shift_stories(c uuid) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object(
 'overlap_at',(select started_at from (
   select started_at,max(completes_at) over(order by started_at,id rows between unbounded preceding and 1 preceding) prior
   from public.dc_expeditions where company_id=c and not tutorial
  ) chronology where prior>started_at order by started_at limit 1),
 'landing',(select jsonb_build_object('id',e.id,'x',target_x,'y',target_y,'at',completes_at,
   'worker_ids',(select jsonb_agg(worker_id order by worker_id) from public.dc_expedition_workers where job_id=e.id))
    from public.dc_expeditions e where company_id=c and target_y>=600 and status<>'active' order by completes_at,id limit 1),
 'journal',(select jsonb_build_object('id',id,'x',x,'y',y,'at',discovered_at,'status',status,'resolved_at',resolved_at)
   from public.dc_discoveries where company_id=c and kind='survey_journal' and status<>'planned' order by discovered_at,id limit 1),
 'patches',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'team_id',p.team_id,'x',target_x,'y',target_y,'at',e.completes_at,
   'worker_ids',(select jsonb_agg(worker_id order by worker_id) from public.dc_expedition_workers where job_id=e.id),'kind',p.kind) order by e.completes_at,e.id,p.kind)
   from public.dc_shift_patches p join public.dc_teams r on r.company_id=p.company_id and p.team_id=r.id
   join public.dc_expeditions e on e.id=p.job_id where p.company_id=c),'[]'))
$$;

alter function public.dc_snapshot_v1(uuid,timestamptz) rename to dc_snapshot_before_shifts;
create function public.dc_snapshot_v1(p_company uuid,p_now timestamptz) returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare core jsonb:=public.dc_snapshot_before_shifts(p_company,p_now); info jsonb; flags public.dc_shift_flags%rowtype;
begin
 if p_company is null then return core;end if;
 -- Old cached clients enforce an exact key set. Keep their original envelope
 -- until they need a new capability. A raised error rolls writes back too.
 if nullif(current_setting('request.headers',true),'') is not null and
    (current_setting('request.headers')::jsonb->>'x-client-info') is distinct from 'dh-deep-claim/night-v1' then
   if (core->'company'->>'crew_slots')::int>3 or
      exists(select 1 from public.dc_shift_orders where company_id=p_company and status in ('working','wrapping')) or
      exists(select 1 from public.dc_shift_grants where company_id=p_company)
   then raise exception 'Update Deep Claim to manage this shift. Reload DH Club to continue.';end if;
   return core;
 end if;
 select * into flags from public.dc_shift_flags;
 info:=public.dc_shift_staff(p_company,p_now)||jsonb_build_object('management_version',1,'revision',core->'revision',
   'purchases',coalesce(flags.purchases,false),'automation',coalesce(flags.automation,false),'art',coalesce(flags.art,false),
   'manager_level',coalesce((select level from public.dc_managers where company_id=p_company),0),
   'manager_requirements',public.dc_shift_requirements(p_company),'qualifying_orders',public.dc_shift_qualified(p_company),
   'stories',public.dc_shift_stories(p_company),
   'order',(select jsonb_build_object('id',o.id,'policy',o.policy,'status',o.status,'started_at',o.started_at,'ends_at',o.ends_at,
     'spent',o.spent,'stored',o.stored,'reason',o.reason,'store_enabled',o.store_enabled,
     'starts',(select jsonb_agg((select count(*) from public.dc_shift_legs l where l.order_id=o.id and l.crew=n) order by n)
       from generate_series(1,jsonb_array_length(o.policy->'crews')) n))
    from public.dc_shift_orders o where company_id=p_company order by started_at desc,id desc limit 1),
   'cursor',coalesce((select cursor from public.dc_managers where company_id=p_company),0),
   'events',coalesce((select jsonb_agg(to_jsonb(e)-'company_id' order by seq desc)
     from (select * from public.dc_shift_events where company_id=p_company order by seq desc limit 64) e),'[]'),
   'grants',coalesce((select jsonb_agg(job_id) from public.dc_shift_grants where company_id=p_company and order_id is null),'[]'));
 return core||jsonb_build_object('management',info);
end $$;

create function public.dc_shift_preview(p_action text,p_payload jsonb,p_company_id uuid) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare c uuid:=public.dc_lock_v1();
begin
 if p_company_id is distinct from c then raise exception 'Reopen the shift in its original club.' using errcode='42501';end if;
 if jsonb_typeof(p_payload) is distinct from 'object' or octet_length(p_payload::text)>16384 then raise exception 'Review a smaller plan.';end if;
 return public.dc_shift_review(c,p_action,p_payload,clock_timestamp());
end $$;
create function public.dc_shift_command(p_action text,p_payload jsonb,p_expected_revision integer,p_request_id uuid,p_company_id uuid) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare c uuid:=public.dc_lock_v1(); t timestamptz:=clock_timestamp(); action text:='night:'||p_action;
 receipt jsonb:=jsonb_build_object('intent',p_payload,'revision',p_expected_revision); state public.dc_companies%rowtype;
 q jsonb; r jsonb; p jsonb; o uuid; lane int:=0; j uuid; auth_storage boolean; target int; price int; m bigint;
begin
 if p_company_id is distinct from c then raise exception 'Reopen the shift in its original club.' using errcode='42501';end if;
 if p_action is null or length(p_action)>24 or jsonb_typeof(p_payload) is distinct from 'object' or octet_length(p_payload::text)>16384 then raise exception 'Invalid shift request.';end if;
 if public.dc_receipt_v1(c,p_request_id,action,receipt) then return public.dc_snapshot_v1(c,t);end if;
 select * into strict state from public.dc_companies where id=c;
 if p_expected_revision is distinct from state.revision and p_action not in ('ack_report','stop_order') then
  return jsonb_build_object('refresh',true,'reason','Work changed since review. Refresh and check your plan again.');
 end if;
 if p_action in ('save_team','delete_team','hire_team','upgrade_office') then
  perform public.dc_shift_staff_action(c,p_action,p_payload,t);
 elsif p_action in ('dispatch_batch','sign_order','store_ready') then
  q:=public.dc_shift_review(c,p_action,p_payload-'review_hash',t);
  if p_payload->>'review_hash' is distinct from q->>'review_hash' or not (q->>'allowed')::boolean then
    return jsonb_build_object('refresh',true,'reason',coalesce(q->'reasons'->>0,'The quote changed. Review the new totals.'));
  end if;
  if p_action='sign_order' then
   p:=jsonb_build_object('quotas','{}'::jsonb,'gear_floor',0)||(p_payload->'policy');
   insert into public.dc_shift_orders(company_id,policy,gear,started_at,ends_at,status,store_enabled)
   values(c,p,(select jsonb_agg(public.dc_shift_gear(c,crew) order by pos) from jsonb_array_elements(p->'crews') with ordinality k(crew,pos)),
     t,t+make_interval(mins=>(p->>'max_elapsed_minutes')::int),'working',(p->>'store_order_cargo')::boolean) returning id into o;
   insert into public.dc_shift_grants select c,v::uuid,o from jsonb_array_elements_text(p->'store_extra_job_ids') v;
   perform public.dc_shift_event(c,o,null,'sign',t);
  end if;
  for r in select value from jsonb_array_elements(q->'rows') loop
   lane:=lane+1;
   perform public.dc_shift_launch(c,o,lane,1,r,t,coalesce(o,p_request_id));
  end loop;
  for r in select value from jsonb_array_elements(q->'transfers') loop
   if r->'goods'<>'{}' and public.dc_shift_transfer(c,(r->>'job_id')::uuid,null,t)<>r->'goods' then raise exception 'Cargo changed during storage.';end if;
  end loop;
 elsif p_action='hire_manager' then
  target:=(p_payload->>'level')::int;
  if not exists(select 1 from public.dc_shift_flags where purchases and automation)
    or target is null or target not in (1,2) or target<>1+coalesce((select level from public.dc_managers where company_id=c),0)
    or public.dc_shift_requirements(c)<>'[]' then raise exception 'Review the manager requirements before hiring.';end if;
  price:=case target when 1 then 240 else 900 end;
  if state.cash<price+2 then raise exception 'Keep two credits in reserve after hiring.'; end if;
  update public.dc_companies set cash=cash-price where id=c;
  insert into public.dc_managers(company_id,level) values(c,target) on conflict(company_id) do update set level=target;
  perform public.dc_shift_event(c,null,null,'hire',t,jsonb_build_object('level',target,'price',price));
 elsif p_action='stop_order' then
  o:=(p_payload->>'order_id')::uuid;
  if jsonb_typeof(p_payload->'revoke_storage') is distinct from 'boolean' then raise exception 'Choose storage permissions.';end if;
  auth_storage:=not (p_payload->>'revoke_storage')::boolean;
  update public.dc_shift_orders set status='wrapping',store_enabled=store_enabled and auth_storage,reason='owner_stop'
   where company_id=c and id=o and status in ('working','wrapping');
  if found then
   if not auth_storage then
    delete from public.dc_shift_grants where order_id=o;
    if not exists(select 1 from public.dc_shift_legs l join public.dc_expeditions e on e.id=l.job_id where l.order_id=o and e.status='active')
    then update public.dc_shift_orders set status='stopped' where id=o;end if;
   end if;
   perform public.dc_shift_event(c,o,null,'stop',t,jsonb_build_object('revoke_storage',not auth_storage));
  end if;
 elsif p_action='store_haul' then
  j:=(p_payload->>'job_id')::uuid;
  if jsonb_typeof(p_payload->'enabled') is distinct from 'boolean' then raise exception 'Choose storage permissions.'; end if;
  if (p_payload->>'enabled')::boolean then
   if not exists(select 1 from public.dc_shift_flags where automation) or
    not exists(select 1 from public.dc_expeditions where company_id=c and id=j and status='active' and mode in ('explore','extract') and not tutorial)
    or exists(select 1 from public.dc_shift_legs where job_id=j) or exists(select 1 from public.dc_shift_grants where company_id=c and (job_id=j or order_id is null))
    then raise exception 'Choose one manual load without a storage instruction.';end if;
   insert into public.dc_shift_grants values(c,j,null);
   perform public.dc_shift_event(c,null,j,'grant',t);
  else
   delete from public.dc_shift_grants where company_id=c and job_id=j and order_id is null;
   if not found then raise exception 'Storage instruction no longer active.';end if;
   perform public.dc_shift_event(c,null,j,'revoke',t);
  end if;
 elsif p_action='ack_report' then
  m:=(p_payload->>'through')::bigint;
  if not exists(select 1 from public.dc_shift_events where company_id=c and seq=m) then raise exception 'Check the report before acknowledging it.';end if;
  insert into public.dc_managers(company_id,cursor) values(c,m) on conflict(company_id) do update set cursor=greatest(dc_managers.cursor,m);
 else raise exception 'Unknown shift command.';
 end if;
 update public.dc_companies set revision=revision+1 where id=c;
 perform public.dc_store_receipt_v1(c,p_request_id,action,receipt);
 return public.dc_snapshot_v1(c,t);
end $$;
do $$ declare f record;begin
 for f in select oid::regprocedure signature from pg_proc where pronamespace='public'::regnamespace
   and (left(proname,9)='dc_shift_' or proname in ('dc_snapshot_v1','dc_reconcile_v1','dc_snapshot_before_shifts','dc_reconcile_before_shifts')) loop
   execute format('revoke all on function %s from public,anon,authenticated',f.signature);
 end loop;
end $$;
grant execute on function public.dc_shift_preview(text,jsonb,uuid),public.dc_shift_command(text,jsonb,integer,uuid,uuid) to authenticated;
commit;
