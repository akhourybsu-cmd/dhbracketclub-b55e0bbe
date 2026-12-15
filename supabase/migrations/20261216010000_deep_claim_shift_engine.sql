-- The Night Shift, step 1. Private primitives for a locked company.
-- No member RPC accepts a time. Only the owner-facing command layer may
-- choose an effective instant, through its captured database cutoff.
begin;

-- Extract the installed v7 executor, including its actual route, yield, wear,
-- incident, reservation and discovery rules. Fail closed if a release changed
-- the expected call graph. Keep the manual request path on this same executor.
do $extract$
declare
 body text;
 declarations text;
 work text;
begin
 select prosrc into strict body from pg_proc
 where oid='public.dc_dispatch_v7_impl(uuid[],text,integer,integer,integer,boolean,text,integer,uuid)'::regprocedure;
 declarations:=split_part(body,chr(10)||'begin'||chr(10),1);
 declarations:=public.dc_replace_required_v3(declarations,'company uuid:=public.dc_lock_v1();','');
 declarations:=public.dc_replace_required_v3(declarations,'moment timestamptz:=clock_timestamp();','');
 declarations:=public.dc_replace_required_v3(declarations,
   $s$payload jsonb:=jsonb_build_object('worker_ids',p_worker_ids,'mode',p_mode,'x',p_target_x,'y',p_target_y,'minutes',p_duration_minutes,'tutorial',p_tutorial,'infrastructure_key',p_infrastructure_key,'expected_revision',p_expected_revision);$s$,'');
 work:=substring(body from nullif(strpos(body,'quote:=public.dc_preview_operation_v7('),0));
 work:=left(work,nullif(strpos(work,'perform public.dc_store_receipt_v1('),0)-1);
 if work is null or work !~ 'perform public.dc_freeze_equipment_v7'
    or work !~ 'perform public.dc_setup_field_operation_v3'
    or work !~ 'insert into public.dc_milestones'
    or work !~ 'update public.dc_companies set cash='
    or (declarations||work) ~ '(dc_lock_|dc_reconcile|clock_timestamp|dc_snapshot|p_request_id|p_expected_revision)' then
   raise exception 'Deep Claim v7 dispatch changed. Review the historical executor before enabling shifts.';
 end if;
 work:=public.dc_replace_required_v3(work,'insert into public.dc_logs(company_id,kind,title) values(company,',
   'insert into public.dc_logs(company_id,created_at,kind,title) values(company,moment,');
 execute format($ddl$
   create function public.dc_shift_freeze_v7(
    company uuid,p_worker_ids uuid[],p_mode text,p_target_x integer,p_target_y integer,
    p_duration_minutes integer,p_tutorial boolean,p_infrastructure_key text,moment timestamptz
   ) returns uuid language plpgsql security definer set search_path=public,pg_temp as %L
 $ddl$,declarations||$start$
begin
 select * into strict c from public.dc_companies where id=company;
 $start$||work||' return job; end');
end $extract$;

-- Original RPC signature, authorization, retry payload, revision and response.
create or replace function public.dc_dispatch_v7_impl(
 p_worker_ids uuid[],p_mode text,p_target_x integer,p_target_y integer,p_duration_minutes integer,
 p_tutorial boolean,p_infrastructure_key text,p_expected_revision integer,p_request_id uuid
) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 company uuid:=public.dc_lock_v1();
 moment timestamptz:=clock_timestamp();
 payload jsonb:=jsonb_build_object('worker_ids',p_worker_ids,'mode',p_mode,'x',p_target_x,'y',p_target_y,
   'minutes',p_duration_minutes,'tutorial',p_tutorial,'infrastructure_key',p_infrastructure_key,'expected_revision',p_expected_revision);
begin
 if public.dc_receipt_v1(company,p_request_id,'dispatch_operation',payload) then
   return public.dc_snapshot_v1(company,moment);
 end if;
 if not exists(select 1 from public.dc_companies where id=company and revision=p_expected_revision) then
   raise exception 'Company changed on another device. Refresh to continue.' using errcode='40001';
 end if;
 perform public.dc_shift_freeze_v7(company,p_worker_ids,p_mode,p_target_x,p_target_y,p_duration_minutes,p_tutorial,p_infrastructure_key,moment);
 perform public.dc_store_receipt_v1(company,p_request_id,'dispatch_operation',payload);
 return public.dc_snapshot_v1(company,clock_timestamp());
end $$;

-- The caller validates the signed roster, limits and fee. A child receipt
-- binds the exact historical start to a real job, across retransmissions.
-- Admission accounting and the receipt timestamp still use arrival time.
create function public.dc_shift_dispatch(c uuid,workers uuid[],x integer,y integer,minutes integer,at_time timestamptz,child uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare
 issued uuid;
 request_payload jsonb:=jsonb_build_object('worker_ids',workers,'x',x,'y',y,'minutes',minutes,'epoch',extract(epoch from at_time));
begin
 if at_time is null or not isfinite(at_time) or at_time>clock_timestamp() then raise exception 'Invalid shift instant';end if;
 if not exists(select 1 from public.dc_companies where id=c and user_id=auth.uid()) then
   raise exception 'Company unavailable' using errcode='42501';
 end if;
 select (r.payload->>'job_id')::uuid into issued from public.dc_requests r
 where r.request_id=child and r.company_id=c and r.operation='shift_dispatch';
 -- Only the enclosing, signed command is an arrival. Past child starts
 -- must still settle when the returning player hits the request throttle.
 if exists(select 1 from public.dc_requests where request_id=child) then
   if issued is null or not exists(select 1 from public.dc_requests r
    join public.dc_companies a on a.id=c and a.club_id=r.club_id and a.user_id=r.user_id
    where r.request_id=child and r.company_id=c and r.operation='shift_dispatch'
      and r.payload=request_payload||jsonb_build_object('job_id',issued))
   then raise exception 'Request identity already used';end if;
   if not exists(select 1 from public.dc_expeditions where company_id=c and id=issued) then
     raise exception 'Shift receipt does not match a departure';
   end if;
   return issued;
 end if;
 issued:=public.dc_shift_freeze_v7(c,workers,'extract',x,y,minutes,false,null,at_time);
 perform public.dc_store_receipt_v1(c,child,'shift_dispatch',request_payload||jsonb_build_object('job_id',issued));
 return issued;
end $$;

-- One transfer path for ordinary collection and explicitly authorized
-- storage. Only a direct, reviewed dc_collect_production call can take gear.
-- The signed headroom limit applies to dispatch, never to physical storage.
create function public.dc_shift_store_one(c uuid,job uuid,at_time timestamptz,production boolean,manual_gear boolean)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 batch public.dc_production_jobs%rowtype;
 haul public.dc_expeditions%rowtype;
 remaining jsonb;
 moved jsonb:='{}';
 space integer;
 delivered integer:=0;
 qty integer;
 r text;
 finished boolean;
 owned integer;
 definition jsonb;
begin
 if at_time is null or not isfinite(at_time) or at_time>clock_timestamp() then raise exception 'Invalid storage instant';end if;
 if production then
   select * into batch from public.dc_production_jobs where company_id=c and id=job for update;
   if not found then raise exception 'Production job unavailable' using errcode='42501';end if;
   if batch.status='collected' then return moved;end if;
   if batch.status<>'ready' or batch.completes_at>at_time then raise exception 'Production has not finished yet';end if;
   if not manual_gear and jsonb_array_length(batch.equipment_outputs)>0 then return moved;end if;
   remaining:=batch.outputs;
 else
   select * into haul from public.dc_expeditions where company_id=c and id=job for update;
   if not found then raise exception 'Expedition unavailable' using errcode='42501';end if;
   if haul.status='collected' then return moved;end if;
   if haul.status<>'ready' or haul.completes_at>at_time then raise exception 'The crew has not returned yet';end if;
   remaining:=haul.cargo;
 end if;
 select 120*(2^(warehouse_level-1))::integer-
   coalesce((select sum(quantity) from public.dc_inventory where company_id=c),0)
 into strict space from public.dc_companies where id=c;
 foreach r in array public.dc_resources_v1() loop
   qty:=least(greatest(0,space),coalesce((remaining->>r)::integer,0));
   if qty<=0 then continue;end if;
   update public.dc_inventory set quantity=quantity+qty where company_id=c and resource_key=r;
   if not found then raise exception 'Missing inventory row for %',r;end if;
   space:=space-qty;
   delivered:=delivered+qty;
   moved:=moved||jsonb_build_object(r,qty);
   remaining:=jsonb_set(remaining,array[r],to_jsonb((remaining->>r)::integer-qty));
 end loop;
 if production and manual_gear and not batch.equipment_collected then
   select count(*) into owned from public.dc_equipment where company_id=c and retired_at is null;
   if owned+jsonb_array_length(batch.equipment_outputs)>48 then
     raise exception 'Equipment storage is full. Retire unassigned gear before collecting.';
   end if;
   definition:=batch.equipment_snapshot;
   insert into public.dc_equipment(company_id,definition_key,definition_version,definition_snapshot,slot,durability,max_durability,production_job_id)
    select c,definition->>'key',1,definition,definition->>'slot',(definition->>'max_durability')::integer,
       (definition->>'max_durability')::integer,job from jsonb_array_elements(batch.equipment_outputs);
   delivered:=delivered+jsonb_array_length(batch.equipment_outputs);
 end if;
 if delivered=0 then return moved;end if;
 finished:=not exists(select 1 from jsonb_each(remaining) e where (e.value::text)::integer>0);
 if production then
   update public.dc_production_jobs set outputs=remaining,equipment_collected=true,
     status=case when finished then 'collected' else 'ready' end,collected_at=case when finished then at_time end
     where id=job and company_id=c;
 else
   update public.dc_expeditions set cargo=remaining,
     status=case when finished then 'collected' else 'ready' end,collected_at=case when finished then at_time end
     where id=job and company_id=c;
 end if;
 update public.dc_companies set revision=revision+1 where id=c;
 insert into public.dc_logs(company_id,kind,title,created_at) values(c,
   case when production then 'production_collected' else 'collected' end,
   case when production then 'Finished production outputs moved into company stock.' else delivered||' units moved into the warehouse.' end,
   at_time);
 return moved;
end $$;

create function public.dc_shift_store(c uuid,job uuid,at_time timestamptz)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 is_batch boolean:=exists(select 1 from public.dc_production_jobs where id=job and company_id=c);
begin
 if is_batch and exists(select 1 from public.dc_expeditions where id=job and company_id=c) then
   raise exception 'Ambiguous storage identity';
 end if;
 return public.dc_shift_store_one(c,job,at_time,is_batch,false);
end $$;

create or replace function public.dc_collect(p_job_id uuid,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare company uuid:=public.dc_lock_v1();payload jsonb:=jsonb_build_object('job_id',p_job_id);
begin
 if not public.dc_receipt_v1(company,p_request_id,'collect',payload) then
   perform public.dc_shift_store_one(company,p_job_id,clock_timestamp(),false,false);
   perform public.dc_store_receipt_v1(company,p_request_id,'collect',payload);
 end if;
 return public.dc_snapshot_v1(company,clock_timestamp());
end $$;

create or replace function public.dc_collect_production(p_job_id uuid,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare company uuid:=public.dc_lock_v1();payload jsonb:=jsonb_build_object('job_id',p_job_id);
begin
 if not public.dc_receipt_v1(company,p_request_id,'collect_production',payload) then
   perform public.dc_shift_store_one(company,p_job_id,clock_timestamp(),true,true);
   perform public.dc_store_receipt_v1(company,p_request_id,'collect_production',payload);
 end if;
 return public.dc_snapshot_v1(company,clock_timestamp());
end $$;

-- Count each incoming load once even if its first work milestones already
-- reduced the deposit. V1/2/3/7 cap extraction by capacity and known stock
-- at departure and round the frozen public maximum UP from that quota.
-- Exploration uses only the public carrying limit, never its hidden route
-- or actual cargo. A missing historical quote conservatively blocks a new
-- start (481 exceeds the largest warehouse). Equipment has separate slots.
create function public.dc_shift_incoming(c uuid)
returns integer language sql stable security definer set search_path=public,pg_temp as $$
 select (
   coalesce((select sum(case
     when e.tutorial then 22
     when e.mode='extract' then least(
       coalesce((p.content#>>'{quote,cargo_capacity}')::integer,481),
       case when e.config_version in(1,2,3,7) then (p.content#>>'{quote,estimated_yield,max}')::integer end,
       t.initial_amount)
     else coalesce((p.content#>>'{quote,cargo_capacity}')::integer,481)
   end)
   from public.dc_expeditions e
   left join public.dc_plans p on p.job_id=e.id
   left join public.dc_tiles t on e.mode='extract' and t.company_id=c and t.x=e.target_x and t.y=e.target_y
   where e.company_id=c and e.status='active' and e.mode in ('extract','explore')),0)
   + coalesce((select sum(value::integer) from public.dc_production_jobs j
      cross join lateral jsonb_each_text(j.outputs)
      where j.company_id=c and j.status='active'),0)
 )::integer
$$;

-- Paid work and its completion triggers run in the original v7 order.
-- On the composed DH database skip ONLY the inbox wrapper until the outer
-- command invokes the original dc_reconcile_v1 once at its actual cutoff.
-- The chronological executor must never deliver a burst of historic alerts.
create function public.dc_shift_settle(c uuid,at_time timestamptz)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if at_time is null or not isfinite(at_time) or at_time>clock_timestamp() then raise exception 'Invalid shift instant';end if;
 perform public.dc_reconcile_v7_fields(c,at_time);
 if to_regprocedure('public.dc_reconcile_v1_phase5_core_base(uuid,timestamptz)') is not null then
   perform public.dc_reconcile_v1_phase5_core_base(c,at_time);
 else
   -- The isolated gameplay fixture omits the optional DH Feats adapter.
   perform public.dc_reconcile_v1_pre_v7(c,at_time);
 end if;
end $$;

revoke all on function public.dc_shift_freeze_v7(uuid,uuid[],text,integer,integer,integer,boolean,text,timestamptz),
 public.dc_shift_dispatch(uuid,uuid[],integer,integer,integer,timestamptz,uuid),
 public.dc_shift_store_one(uuid,uuid,timestamptz,boolean,boolean),
 public.dc_shift_store(uuid,uuid,timestamptz),
 public.dc_shift_incoming(uuid),
 public.dc_shift_settle(uuid,timestamptz)
 from public,anon,authenticated,service_role;
commit;
