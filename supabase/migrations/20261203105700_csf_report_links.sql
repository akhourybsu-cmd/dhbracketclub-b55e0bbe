-- Route report receipts to the franchise and week that earned them. A first-round
-- elimination does not produce a bye report for a later playoff week.
begin;
create or replace function public.csf_queue_week_receipts()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  insert into public.csf_notice_outbox(season_id,week,team_id,kind,recipient,fixture_id)
    select new.season_id,new.week,e.team_id,'report',e.coach_id,f.id
    from public.csf_entries e left join public.csf_fixtures f on f.season_id=e.season_id and f.week=new.week
      and e.team_id in(f.home_id,f.away_id)
    where e.season_id=new.season_id and e.coach_id is not null
      and (f.id is not null or new.digest->>'stage'='regular')
    on conflict do nothing;
  return new;
end $$;

create or replace function public.csf_deliver_notices()
returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare delivery record; count_sent int:=0; link text; label text; detail text;
begin
  insert into public.csf_notice_outbox(season_id,week,team_id,kind,recipient,fixture_id)
  select s.id,s.week,e.team_id,options.kind,e.coach_id,f.id
  from public.csf_seasons s join public.csf_fixtures f on f.season_id=s.id and f.week=s.week
  join public.csf_entries e on e.season_id=s.id and e.team_id in(f.home_id,f.away_id)
  left join public.csf_plans p on p.fixture_id=f.id and p.team_id=e.team_id
  cross join (values('playoff'),('reminder')) options(kind)
  where s.status='active' and f.status='scheduled' and e.coach_id is not null and not coalesce(p.locked,false)
    and public.csf_installed(s.club_id)
    and ((options.kind='playoff' and f.stage<>'regular') or (options.kind='reminder'
      and s.due_at>clock_timestamp() and s.due_at<=clock_timestamp()+interval '12 hours'))
  on conflict do nothing;

  for delivery in
    select o.*,s.club_id from public.csf_notice_outbox o join public.csf_seasons s on s.id=o.season_id
    where o.consumed_at is null order by o.created_at limit 100 for update of o skip locked
  loop
    update public.csf_notice_outbox set consumed_at=clock_timestamp()
      where season_id=delivery.season_id and week=delivery.week and team_id=delivery.team_id and kind=delivery.kind;
    if not public.csf_installed(delivery.club_id) or not public.dh_public_member(delivery.recipient)
      or not exists(select 1 from public.csf_entries e join public.club_members m on m.user_id=e.coach_id
        where e.season_id=delivery.season_id and e.team_id=delivery.team_id and e.coach_id=delivery.recipient and m.club_id=delivery.club_id)
      or not coalesce((select call_sheet from public.notification_preferences where user_id=delivery.recipient),true)
      then continue; end if;
    -- Pre-migration playoff receipts may still be queued for an eliminated team.
    if delivery.kind='report' and delivery.fixture_id is null and not exists (
      select 1 from public.csf_bye_reports b where b.season_id=delivery.season_id
        and b.week=delivery.week and b.team_id=delivery.team_id) then continue; end if;
    if delivery.kind<>'report' and not exists(select 1 from public.csf_fixtures f join public.csf_seasons s on s.id=f.season_id
        left join public.csf_plans p on p.fixture_id=f.id and p.team_id=delivery.team_id where f.id=delivery.fixture_id
        and f.status='scheduled' and not coalesce(p.locked,false) and s.status='active' and s.week=f.week) then continue; end if;
    link:='/call-sheet?club='||delivery.club_id||'&season='||delivery.season_id||'&week='||delivery.week
      ||coalesce('&fixture='||delivery.fixture_id,'');
    if delivery.kind='report' then
      label:='Week '||delivery.week||' report'; link:=link||'&team='||delivery.team_id||'&view=report';
      detail:=case when delivery.fixture_id is null then 'Your bye-week review and league digest are ready.'
        else 'Open your coaching packet and the league digest.' end;
    else
      label:=case when delivery.kind='playoff' then 'Your playoff matchup is ready' else 'Your game plan is due soon' end;
      link:=link||'&view=plan';detail:='Review your call sheet for Week '||delivery.week||'.';
    end if;
    insert into public.notifications(user_id,club_id,type,title,body,url)
       values(delivery.recipient,delivery.club_id,'call_sheet',label,detail,link);
    count_sent:=count_sent+1;
  end loop;
  return count_sent;
end $$;
commit;
