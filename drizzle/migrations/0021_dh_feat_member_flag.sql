-- Writers only invalidate. Account reconciliation and the permanent award
-- ledger stay inside dh_feats_refresh_user. Never take a second player's lock
-- while finishing a shared game. A busy account reconciles within five minutes.
create or replace function public.dh_feat_flag_member(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null or not public.dh_public_member(p_user)
    or not exists(select from public.profiles where id=p_user) then return; end if;
  perform 1 from public.dh_feat_accounts where user_id=p_user for update skip locked;
  if found then
    update public.dh_feat_accounts set dirty=true where user_id=p_user and not dirty;
  elsif not exists(select from public.dh_feat_accounts where user_id=p_user) then
    insert into public.dh_feat_accounts(user_id) values(p_user) on conflict do nothing;
  end if;
end $$;
revoke all on function public.dh_feat_flag_member(uuid) from public,anon,authenticated;

-- Lifetime evidence survives an uninstall or departure. Public eligibility
-- is a separate check from the current membership required by the board.
create or replace function public.dh_feat_public_source(p_user uuid,p_club uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select p_user is not null and public.dh_public_member(p_user)
    and exists(select 1 from public.clubs c where c.id=p_club
      and (c.settings->>'private_session') is distinct from 'true')
    and not exists(select 1 from public.dh_private_accounts a where a.workspace_id=p_club)
$$;
revoke all on function public.dh_feat_public_source(uuid,uuid) from public,anon,authenticated;
