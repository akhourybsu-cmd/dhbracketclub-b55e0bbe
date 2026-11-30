begin;

-- Brackets are maintained by trusted season reconciliation. Members choose topics through
-- the checked operation below. The read policy and privacy policies remain in place.
revoke insert,update,delete on public.draft_playoff_matches from anon,authenticated;

create function public.draft_open_playoff_match(p_match_id uuid,p_topic text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  m public.draft_playoff_matches%rowtype;
  actor uuid:=auth.uid();
  title text:=left(btrim(p_topic),200);
  seats uuid[];
  competition uuid;
  room uuid;
begin
  select * into m from public.draft_playoff_matches where id=p_match_id and club_id=public.current_user_club_id() for update;
  if not found or actor is null or m.topic_picker_user_id is distinct from actor or not public.dh_visible_club(m.club_id)
    or not exists(select 1 from public.club_members where club_id=m.club_id and user_id=actor)
    then raise exception 'Only the assigned topic picker can open this match' using errcode='42501'; end if;
  if m.draft_id is not null then return jsonb_build_object('ok',true,'draft_id',m.draft_id); end if;
  if title is null or length(title)<3 then raise exception 'Topic must be at least 3 characters'; end if;
  if m.status<>'awaiting_topic' or not exists(select 1 from public.draft_seasons s where s.id=m.season_id
    and s.club_id=m.club_id and s.status='playoffs') then raise exception 'This match is not awaiting a topic'; end if;
  if (select count(*) from public.club_members cm where cm.club_id=m.club_id and cm.user_id in(m.user_a,m.user_b)
    and public.dh_visible_member(cm.user_id))<>2 then raise exception 'Both players must belong to this club'; end if;

  insert into public.competitions(club_id,type,title,description,status,created_by) values
    (m.club_id,'draft',title,format('Playoff matchup (%s M%s)',upper(m.round),m.match_number),'active',actor) returning id into competition;
  insert into public.drafts(club_id,competition_id,topic,num_rounds,status,created_by)
    values(m.club_id,competition,title,3,'setup',actor) returning id into room;
  seats:=case when random()<0.5 then array[m.user_a,m.user_b] else array[m.user_b,m.user_a] end;
  insert into public.draft_participants(club_id,draft_id,user_id,pick_order) values(m.club_id,room,seats[1],1),(m.club_id,room,seats[2],2);
  insert into public.draft_season_entries(club_id,season_id,draft_id,week_number,is_playoff) values(m.club_id,m.season_id,room,0,true);
  update public.draft_playoff_matches set draft_id=room,status='pending' where id=m.id;
  return jsonb_build_object('ok',true,'draft_id',room);
end $$;
revoke all on function public.draft_open_playoff_match(uuid,text) from public,anon,authenticated;
grant execute on function public.draft_open_playoff_match(uuid,text) to authenticated;

commit;
