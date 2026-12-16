-- Deploy v5 film readers and verify X-Call-Sheet-Engine: 5 before activation.
-- The season lock serializes the rules handoff with schedule, deadline and lock actions.
begin;
lock table public.csf_seasons in exclusive mode;
alter table public.csf_fixtures
  drop constraint csf_fixtures_rules_version_check,
  add constraint csf_fixtures_rules_version_check check (rules_version in (1, 2, 3, 4, 5)),
  alter column rules_version set default 5;
alter table public.csf_seasons alter column rules_version set default 5;

-- Leave both teams on the original rules as soon as either one commits.
-- Later weeks need not have plan rows yet.
update public.csf_fixtures f set rules_version = 5
from public.csf_seasons s
where s.id = f.season_id and s.status = 'active' and f.week >= s.week
  and f.status = 'scheduled'
  and not exists (select 1 from public.csf_plans p where p.fixture_id=f.id and (p.locked or p.frozen is not null))
  and not exists (select 1 from public.csf_jobs j where j.fixture_id=f.id)
  and not exists (select 1 from public.csf_film_chunks c where c.fixture_id=f.id);

-- A receiver held in to block can keep a dormant route. Its read belongs to
-- the full five-receiver order. Only live routes enter the current progression.
-- Preserve the existing validator and personnel RPC, including grants.
do $migration$
declare
  validator text := pg_get_functiondef('public.csf_valid_play(jsonb)'::regprocedure);
  personnel text := pg_get_functiondef('public.csf_personnel_action(uuid,uuid,text,jsonb)'::regprocedure);
  declaration constant text := $old$blockers int:=0;rush int:=0;$old$;
  assignment constant text := $old$s:=a->>'slot';t:=a->>'task';$old$;
  validation constant text := $new$
  if a ? 'savedRoute' then
    saved := a->'savedRoute';
    if not coalesce(pass and s in ('Y','B') and t='protect'
      and jsonb_typeof(saved)='object'
      and saved->>'task'=any(routes)
      and csf_integer(saved->'depth',-6,32) and csf_integer(saved->'breakX',-26,26)
      and csf_integer(saved->'read',1,5) and jsonb_typeof(saved->'motion')='boolean', false)
    then return false; end if;
    if saved - array['task','depth','breakX','read','motion'] <> '{}'::jsonb
      or (saved->>'read')::int=any(saved_reads) then return false; end if;
    saved_reads := array_append(saved_reads,(saved->>'read')::int);
    if saved->'motion'='true'::jsonb then
      if saved_motion or p->>'motion' is not null then return false; end if;
      saved_motion := true;
    end if;
  end if;$new$;
  projection constant text := $old$when a->'customDuty' = 'true'::jsonb then '{"customDuty":true}'::jsonb else '{}'::jsonb end$old$;
  share_route constant text := $new$ || case
    when a ? 'savedRoute' and public.csf_valid_play(play) then jsonb_build_object('savedRoute',
      (select jsonb_object_agg(key,value) from jsonb_each(a->'savedRoute')
       where key in ('task','depth','breakX','read','motion')))
    else '{}'::jsonb end$new$;
begin
  if strpos(validator, declaration)=0 or strpos(validator, assignment)=0 or strpos(personnel, projection)=0 then
    raise exception 'Unexpected Call Sheet validator or template projection. Review the installed pre-v5 routines.';
  end if;
  validator := replace(validator, declaration,
    declaration || 'saved jsonb; saved_reads int[]:=array[]::int[]; saved_motion boolean:=false;');
  execute replace(validator, assignment, assignment || validation);
  execute replace(personnel, projection, projection || share_route);
end $migration$;
commit;
