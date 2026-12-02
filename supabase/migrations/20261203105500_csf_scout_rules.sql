-- Preserve existing saved rule meanings and admit the two exact scouting windows.
begin;
create or replace function public.csf_valid_plan(j jsonb,book jsonb) returns boolean language plpgsql immutable set search_path=public,pg_temp as $$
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
 or not coalesce(r.value->>'situation' in ('short','thirdMedium','thirdLong','firstDownClose','thirdMediumClose','redZone','goalLine','backedUp','fourMinute','twoMinute','trailingHalf','goalToGo','scrambleAdjustment','spreadLook'),false)
 or (r.value->>'situation' in ('scrambleAdjustment','spreadLook') and r.value->>'unit'<>'defense'))
 and not exists(select 1 from jsonb_array_elements(j->'rules') r group by r.value->>'unit' having count(*)>5);
end $$;
commit;
