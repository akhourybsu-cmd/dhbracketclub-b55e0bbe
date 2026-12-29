-- DH1. One metric per disc, never a cross-game sum or a new source of DH points.
-- Pinball uses the existing, replay-verified arcade_leaderboard RPC.
begin;

-- Rune puzzle and Journey records belong to an account, without a club.
-- Capture ONLY fresh, attributable outcomes. No save data or story prose.
create table if not exists public.dh_disc_milestones (
  membership_id uuid not null references public.club_members(id) on delete cascade,
  club_id uuid not null references public.clubs(id) on delete cascade,
  slug text not null check (slug in ('rune-delve','splendid-journey')),
  milestone text not null,
  primary key (club_id,slug,membership_id,milestone)
);
alter table public.dh_disc_milestones enable row level security;
revoke all on public.dh_disc_milestones from public, anon, authenticated;

create or replace function public.dh_disc_record_milestone() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  game text;
  mark text;
  actor uuid := auth.uid();
  since timestamptz;
begin
  if actor is null or actor is distinct from new.user_id then return new; end if;
  if tg_table_name='rune_puzzle_receipts' then
    game := 'rune-delve';
    mark := new.room_id;
    since := new.created_at;
  elsif tg_table_name='journey_campaign_runs' then
    if new.is_test_run is not false or new.status is distinct from 'completed'
      or old.status='completed' or nullif(btrim(new.ending_key),'') is null
      or new.completed_at is null then return new; end if;
    game := 'splendid-journey';
    -- A distinct campaign and ending once, even on a replay.
    mark := jsonb_build_array(new.campaign_id,new.ending_key)::text;
    since := new.started_at;
  else
    return new;
  end if;

  insert into public.dh_disc_milestones(membership_id,club_id,slug,milestone)
    select m.id,m.club_id,game,mark from public.club_members m
    join public.clubs c on c.id=m.club_id and c.status='active'
    join public.club_installed_assets i on i.club_id=m.club_id and i.enabled and i.visible_to_members
    join public.platform_assets a on a.id=i.asset_id and a.is_active and a.slug=game
    where m.user_id=actor and m.joined_at<=since and i.installed_at<=since
      and public.dh_feat_public_source(actor,m.club_id)
      and not exists (select from public.club_members other where other.user_id=actor and other.id<>m.id)
    on conflict do nothing;
  return new;
end
$$;
revoke all on function public.dh_disc_record_milestone() from public,anon,authenticated;
drop trigger if exists dh_disc_room on public.rune_puzzle_receipts;
create trigger dh_disc_room after insert on public.rune_puzzle_receipts
for each row execute function public.dh_disc_record_milestone();
drop trigger if exists dh_disc_ending on public.journey_campaign_runs;
create trigger dh_disc_ending after update of status on public.journey_campaign_runs
for each row execute function public.dh_disc_record_milestone();

-- Branch by title so that opening one disc never scans another game's history.
-- No generic table names, arbitrary metrics, client scores or raw player events.
create or replace function public.dh_disc_totals(p_club uuid,p_game text)
returns table(member_id uuid,points bigint)
language plpgsql stable security definer set search_path='' as $$
begin
  case p_game
    when 'call-sheet-football' then
      return query
        select c.user_id,count(*) filter(where f.winner_id=c.team_id)
        from public.dh_feat_coaching c join public.csf_fixtures f on f.id=c.fixture_id
        join public.csf_seasons s on s.id=f.season_id
        where s.club_id=p_club and f.status='final' and not f.forfeit
          and f.final_at is not null and f.home_score is not null and f.away_score is not null
          and c.team_id in(f.home_id,f.away_id) group by c.user_id;
    when 'nexus-defense' then
      return query
        select r.user_id,max(r.waves)::bigint from public.nexus_core_runs r
        where r.club_id=p_club and r.mode='endless' and r.difficulty=1
          and r.balance_version in (6,7) and r.waves>0 group by r.user_id;
    when 'rune-delve','splendid-journey' then
      return query
        select m.user_id,count(*) from public.dh_disc_milestones d
        join public.club_members m on m.id=d.membership_id and m.club_id=d.club_id
        where d.club_id=p_club and d.slug=p_game group by m.user_id;
    when 'deep-claim' then
      return query
        select c.user_id,max(e.target_y)::bigint from public.dc_companies c
        join public.dc_social_preferences pref on pref.company_id=c.id and pref.standings_enabled
        join public.dc_expeditions e on e.company_id=c.id
        where c.club_id=p_club and public.dc_public_company_v5(c.id,p_club)
          and e.mode in ('extract','explore') and e.status in ('ready','collected') group by c.user_id;
    when 'vacancy' then
      return query
        select v.member_id,count(*) from public.vacancy_action_receipts v
        where v.club_id=p_club and public.dh_feat_world_action('vacancy_action_receipts',v.action)='puzzle'
        group by v.member_id;
    when 'landfall' then
      return query
        select l.member_id,count(*) from public.landfall_receipts l
        where l.club_id=p_club and public.dh_feat_world_action('landfall_receipts',l.action)='business'
        group by l.member_id;
    when 'dh-showdown' then
      return query
        select player.id,count(*) filter(where ch.winner_id=player.id)
        from public.showdown_challenges ch
        cross join lateral (values (ch.challenger_id),(ch.recipient_id)) player(id)
        where ch.club_id=p_club and ch.status='completed' and ch.completed_at is not null
          and public.dh_public_member(ch.challenger_id) and public.dh_public_member(ch.recipient_id)
        group by player.id;
    when 'lockbox' then
      return query
        select b.member_id,sum(stars)::bigint from public.lockbox_adventure_books b
        cross join lateral unnest(b.best) stars
        where b.club_id=p_club and stars between 1 and 3 group by b.member_id;
    when 'readshift' then
      return query
        select s.user_id,sum(s.games_won)::bigint from public.readshift_stats s
        where s.club_id=p_club and s.games_played>0 group by s.user_id;
    when 'narrative-rpg' then
      return query
        select m.sender_id,count(distinct (m.created_at at time zone 'UTC')::date)
        from public.narrative_messages m join public.narrative_campaigns c on c.id=m.campaign_id
        where c.club_id=p_club and c.visibility='club_public' and c.status in ('active','paused','completed')
          and m.visibility='public' and m.character_id is not null
          and m.message_type in ('player','character_action') and length(btrim(m.body))>0
        group by m.sender_id;
    else raise exception 'Unknown game' using errcode='22023';
  end case;
end
$$;
revoke all on function public.dh_disc_totals(uuid,text) from public,anon,authenticated;

create or replace function public.dh_game_standings(p_club uuid,p_game text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or not public.dh_feat_public_source(actor,p_club)
    or not exists (
      select from public.clubs c
      join public.club_installed_assets i on i.club_id=c.id and i.enabled
      join public.platform_assets a on a.id=i.asset_id and a.is_active and a.slug=p_game
      where c.id=p_club and c.status='active'
        and (public.showdown_member_valid(c.id,actor) or c.owner_admin_id=actor)
        and (i.visible_to_members or (p_game not in ('landfall','vacancy')
          and (public.is_club_admin(actor,p_club) or c.owner_admin_id=actor)))
    ) then raise exception 'Club standings unavailable' using errcode='42501';
  end if;
  return (
    with eligible as (
      select totals.member_id,totals.points,
        case when nullif(btrim(p.display_name),'') is null or p.display_name ~ '@'
          or position(totals.member_id::text in lower(p.display_name))>0
          then 'Club member' else left(btrim(p.display_name),80) end as label
      from public.dh_disc_totals(p_club,p_game) totals
      left join public.profiles p on p.id=totals.member_id
      where public.dh_public_member(totals.member_id) and
        (public.showdown_member_valid(p_club,totals.member_id)
          or exists(select from public.clubs where id=p_club and owner_admin_id=totals.member_id))
    ), ranked as materialized (
      select *,rank() over(order by points desc) as place,
        row_number() over(order by points desc,label,member_id) as pos
      from eligible
    )
    select jsonb_build_object(
      'totalMembers',(select count(*) from ranked),
      'entries',coalesce(jsonb_agg(jsonb_build_object(
        'rank',place,'displayName',label,'score',points,'isMe',member_id=actor
      ) order by pos),'[]'::jsonb))
    from ranked where pos<=100 or member_id=actor
  );
end
$$;
revoke all on function public.dh_game_standings(uuid,text) from public,anon;
grant execute on function public.dh_game_standings(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
