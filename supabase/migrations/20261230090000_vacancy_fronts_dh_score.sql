begin;
-- Only the server can accept a donation. Both drop-off points consume a
-- personal crate and generate a single request receipt. Keep the existing
-- family, points and thresholds, including earlier Town contributions.
create or replace function public.dh_feat_world_action(source_table text,a jsonb)
returns text language sql immutable set search_path='' as $$
  select case source_table
    when 'vacancy_action_receipts' then case
      when a->>'type'='upgrade' then 'growth'
      when a->>'type' in ('desk','patch') then 'puzzle'
      when a->>'type'='hub' and a->>'verb'='give' then 'crate'
      when a->>'type'='fronts' and a->>'op'='give'
        and a->>'target' ~ '^[0-9]+/[0-9]+/[0-9]+/[0-9]+/(food|water|materials|parts)$' then 'crate'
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
revoke all on function public.dh_feat_world_action(text,jsonb) from public, anon, authenticated;

update public.dh_feat_catalog set description=$crates$Donate crates from your pack at a Town counter or the Six Fronts stockpile.$crates$
where key='vacancy_crates';

-- Covers a staggered rollout. Do not create receipts or date old activity.
select public.dh_feat_flag_member(member_id)
from (
  select distinct member_id from public.vacancy_action_receipts
  where action->>'type'='fronts' and action->>'op'='give'
    and public.dh_feat_world_action('vacancy_action_receipts',action)='crate'
    and public.dh_feat_public_source(member_id,club_id)
) as contributors;
commit;
