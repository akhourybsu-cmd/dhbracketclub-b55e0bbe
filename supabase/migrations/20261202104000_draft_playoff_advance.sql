begin;

-- Same integrity rules as the saved draft report. A "complete" room can still be grading.
create function public.draft_playoff_report_ready(p_club_id uuid, p_draft_id uuid)
returns boolean language plpgsql stable set search_path=public,pg_temp as $$
declare
  seat_count integer;
  result_count integer;
  distinct_ranks integer;
  report record;
  pick_count integer;
  ratings_count integer;
  distinct_picks integer;
  ratings_sum numeric;
  all_valid boolean;
begin
  select count(*) into seat_count from public.draft_participants where club_id=p_club_id and draft_id=p_draft_id;
  select count(*), count(distinct rank) into result_count, distinct_ranks from public.draft_results
    where club_id=p_club_id and draft_id=p_draft_id;
  if seat_count=0 or result_count<>seat_count or distinct_ranks<>seat_count then return false; end if;
  for report in select r.* from public.draft_results r where r.club_id=p_club_id and r.draft_id=p_draft_id loop
    if report.rank not between 1 and seat_count or report.total_score::text in ('NaN','Infinity','-Infinity')
       or jsonb_typeof(report.pick_ratings) is distinct from 'array'
       or not exists(select 1 from public.draft_participants p where p.draft_id=p_draft_id
           and p.club_id=p_club_id and p.user_id=report.user_id) then return false; end if;
    select count(*) into pick_count from public.draft_picks
      where club_id=p_club_id and draft_id=p_draft_id and user_id=report.user_id;
    select count(*), count(distinct p.id), coalesce(sum(r.score),0),
      coalesce(bool_and(p.id is not null and r.score is not null and r.score between 1 and 10),true)
      into ratings_count, distinct_picks, ratings_sum, all_valid
    from (
      select value->>'pick_id' as pick_id, case when jsonb_typeof(value->'score')='number'
        then (value->>'score')::numeric end as score from jsonb_array_elements(report.pick_ratings)
    ) r left join public.draft_picks p on p.club_id=p_club_id and p.draft_id=p_draft_id
      and p.user_id=report.user_id and p.id::text=r.pick_id;
    if ratings_count<>pick_count or distinct_picks<>pick_count or not all_valid
       or (pick_count=0 and report.total_score<>0) or abs(report.total_score-ratings_sum)>0.051 then return false; end if;
  end loop;
  return true;
end $$;
revoke all on function public.draft_playoff_report_ready(uuid,uuid) from public,anon,authenticated;

-- Private helper called under the season lock. Existing fixtures keep their IDs, topic and progress.
create function public.draft_ensure_playoff_fixture(p_club_id uuid, p_season_id uuid, p_round text,
  p_number integer, p_seed_a integer, p_seed_b integer, p_qualifiers uuid[])
returns boolean language plpgsql set search_path=public,pg_temp as $$
declare picker_seed integer;
begin
  if p_seed_a is null or p_seed_b is null then return false; end if;
  if exists(select 1 from public.draft_playoff_matches where club_id=p_club_id and season_id=p_season_id
      and round=p_round and match_number=p_number) then return false; end if;
  if p_qualifiers[p_seed_a] is null or p_qualifiers[p_seed_b] is null or p_seed_a=p_seed_b then
    raise exception 'The saved playoff seeds need review';
  end if;
  picker_seed := case when p_round='final' and p_number=2 then greatest(p_seed_a,p_seed_b)
                      else least(p_seed_a,p_seed_b) end;
  insert into public.draft_playoff_matches(club_id,season_id,round,match_number,seed_a,seed_b,
    user_a,user_b,topic_picker_user_id,status) values(p_club_id,p_season_id,p_round,p_number,p_seed_a,p_seed_b,
    p_qualifiers[p_seed_a],p_qualifiers[p_seed_b],p_qualifiers[picker_seed],'awaiting_topic');
  return true;
end $$;
revoke all on function public.draft_ensure_playoff_fixture(uuid,uuid,text,integer,integer,integer,uuid[]) from public,anon,authenticated;

create function public.draft_advance_playoffs(p_season_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  s public.draft_seasons%rowtype;
  m public.draft_playoff_matches%rowtype;
  qualifiers uuid[];
  qualified_count integer;
  completed_count integer;
  target_count integer;
  winner uuid;
  play_in_winner integer;
  finalists integer[];
  semifinal_losers integer[];
  champion uuid;
  runner_up uuid;
  bronze uuid;
  bronze_match uuid;
  wins_a integer;
  wins_b integer;
  next_game integer;
  finals_summary jsonb;
  log text[]:='{}';
begin
  if auth.uid() is null then raise exception 'Sign in to access playoffs' using errcode='42501'; end if;
  select * into s from public.draft_seasons where id=p_season_id and club_id=public.current_user_club_id()
    and public.dh_visible_club(club_id) and public.dh_visible_member(auth.uid())
    and exists(select 1 from public.club_members cm where cm.club_id=draft_seasons.club_id and cm.user_id=auth.uid())
    for no key update;
  if not found then raise exception 'Season unavailable in this club' using errcode='42501'; end if;
  if s.status not in ('regular_season','playoffs') then return jsonb_build_object('status','ok','log',log); end if;

  if s.status='regular_season' then
    target_count:=coalesce(s.regular_season_drafts,s.regular_season_weeks,12);
    select count(*) into completed_count from public.draft_season_entries e join public.drafts d
      on d.id=e.draft_id and d.club_id=e.club_id where e.season_id=s.id and e.club_id=s.club_id
      and not e.is_playoff and d.status='complete';
    if completed_count<target_count then
      return jsonb_build_object('status','waiting','completed',completed_count,'target',target_count);
    end if;
    if exists(select 1 from public.draft_season_entries e join public.drafts d on d.id=e.draft_id and d.club_id=e.club_id
      where e.season_id=s.id and e.club_id=s.club_id and not e.is_playoff
        and (d.status='complete' or exists(select 1 from public.draft_results r where r.draft_id=d.id and r.club_id=s.club_id))
        and (d.status<>'complete' or not public.draft_playoff_report_ready(s.club_id,d.id))) then
      return jsonb_build_object('status','waiting','reason','Regular-season reports are still being graded',
        'completed',completed_count,'target',target_count);
    end if;
    perform public.recalculate_draft_season_standings(s.id);
    select array_agg(x.user_id order by x.seed) into qualifiers from (
      select st.user_id,st.playoff_seed as seed from public.draft_season_standings st
      join public.club_members cm on cm.club_id=st.club_id and cm.user_id=st.user_id
      where st.season_id=s.id and st.club_id=s.club_id and public.dh_visible_member(st.user_id)
      order by st.playoff_seed,st.user_id limit 5
    ) x;
    if coalesce(cardinality(qualifiers),0)<2 then return jsonb_build_object('status','waiting','reason','At least two club members must qualify'); end if;
    update public.draft_season_standings set playoff_seed=array_position(qualifiers,user_id),
      rank=coalesce(array_position(qualifiers,user_id),rank) where season_id=s.id and club_id=s.club_id;
    update public.draft_seasons set status='playoffs' where id=s.id;
    log:=array_append(log,'Qualified seeds locked');
  else
    select array_agg(st.user_id order by st.playoff_seed),max(st.playoff_seed) into qualifiers,qualified_count
      from public.draft_season_standings st where st.club_id=s.club_id and st.season_id=s.id and st.playoff_seed between 1 and 5;
    if coalesce(cardinality(qualifiers),0)<2 or qualified_count<>cardinality(qualifiers) or exists(
      select 1 from public.draft_season_standings where club_id=s.club_id and season_id=s.id and playoff_seed between 1 and 5
      group by playoff_seed having count(*)>1) then raise exception 'The saved playoff seeds need review'; end if;
  end if;
  qualified_count:=cardinality(qualifiers);

  if exists(select 1 from public.draft_playoff_matches where club_id=s.club_id and season_id=s.id
    group by round,match_number having count(*)>1) then raise exception 'Duplicate playoff fixtures need review'; end if;

  for m in select * from public.draft_playoff_matches where club_id=s.club_id and season_id=s.id
    and draft_id is not null and status<>'complete' order by id for update loop
    if exists(select 1 from public.drafts where id=m.draft_id and club_id=s.club_id and status='complete')
      and public.draft_playoff_report_ready(s.club_id,m.draft_id)
      and (select count(*)=2 and bool_and(user_id in (m.user_a,m.user_b)) from public.draft_participants
        where club_id=s.club_id and draft_id=m.draft_id) then
      -- Saved rank includes the grader's tiebreak. Equal totals do not imply equal placement.
      select user_id into strict winner from public.draft_results where club_id=s.club_id and draft_id=m.draft_id and rank=1;
      update public.draft_playoff_matches set status='complete',winner_user_id=winner where id=m.id;
      if m.round<>'final' then
        update public.draft_season_standings set is_eliminated=true where club_id=s.club_id and season_id=s.id
          and user_id=case when m.user_a=winner then m.user_b else m.user_a end;
      end if;
      log:=array_append(log,format('Scored %s game %s',m.round,m.match_number));
    elsif m.status='pending' and exists(select 1 from public.drafts where id=m.draft_id and club_id=s.club_id and status='in_progress') then
      update public.draft_playoff_matches set status='in_progress' where id=m.id;
      log:=array_append(log,format('Started %s game %s',m.round,m.match_number));
    end if;
  end loop;

  if qualified_count=5 then
    if public.draft_ensure_playoff_fixture(s.club_id,s.id,'qf',1,4,5,qualifiers) then log:=array_append(log,'Opened play-in'); end if;
    select array_position(qualifiers,winner_user_id) into play_in_winner from public.draft_playoff_matches
      where club_id=s.club_id and season_id=s.id and round='qf' and match_number=1 and status='complete';
  elsif qualified_count=4 then
    play_in_winner:=4;
  end if;
  if qualified_count=3 or play_in_winner is not null then
    if public.draft_ensure_playoff_fixture(s.club_id,s.id,'sf',1,1,play_in_winner,qualifiers) then log:=array_append(log,'Opened first semifinal'); end if;
    if public.draft_ensure_playoff_fixture(s.club_id,s.id,'sf',2,2,3,qualifiers) then log:=array_append(log,'Opened second semifinal'); end if;
  end if;

  finalists:=case when qualified_count<=3 then array[1,null::integer] else array[null::integer,null::integer] end;
  semifinal_losers:=array[null::integer,null::integer];
  if qualified_count=2 then finalists[2]:=2; end if;
  for m in select * from public.draft_playoff_matches where club_id=s.club_id and season_id=s.id
    and round='sf' and status='complete' and match_number in (1,2) loop
    finalists[m.match_number]:=array_position(qualifiers,m.winner_user_id);
    semifinal_losers[m.match_number]:=case when m.winner_user_id=m.user_a then m.seed_b else m.seed_a end;
  end loop;
  if public.draft_ensure_playoff_fixture(s.club_id,s.id,'final',1,finalists[1],finalists[2],qualifiers) then log:=array_append(log,'Opened final game 1'); end if;
  if public.draft_ensure_playoff_fixture(s.club_id,s.id,'third_place',1,semifinal_losers[1],semifinal_losers[2],qualifiers) then
    log:=array_append(log,'Opened bronze match');
  end if;

  select * into m from public.draft_playoff_matches where club_id=s.club_id and season_id=s.id and round='final' and match_number=1;
  if found then
    select count(*) filter(where winner_user_id=m.user_a),count(*) filter(where winner_user_id=m.user_b),
      coalesce(max(match_number),0)+1,jsonb_agg(jsonb_build_object('game',match_number,'winner',winner_user_id,'draft_id',draft_id) order by match_number)
      into wins_a,wins_b,next_game,finals_summary from public.draft_playoff_matches
      where club_id=s.club_id and season_id=s.id and round='final' and status='complete';
    if greatest(wins_a,wins_b)>=2 then
      if qualified_count>=4 then
        select id,winner_user_id into bronze_match,bronze from public.draft_playoff_matches
          where club_id=s.club_id and season_id=s.id and round='third_place' and match_number=1 and status='complete';
        if bronze is null then
          return jsonb_build_object('status','ok','log',array_append(log,'Championship decided; waiting for the bronze match'));
        end if;
      elsif qualified_count=3 then
        bronze:=qualifiers[semifinal_losers[2]];
      end if;
      champion:=case when wins_a>wins_b then m.user_a else m.user_b end;
      runner_up:=case when wins_a>wins_b then m.user_b else m.user_a end;
      update public.draft_seasons set status='complete', champion_user_id=champion,runner_up_user_id=runner_up,
        third_place_user_id=bronze,regular_season_champion_user_id=qualifiers[1],archived_at=now(),
        summary=coalesce(summary,'{}'::jsonb)||jsonb_build_object('finalized_at',now(),
        'series_score',jsonb_build_object(m.user_a,wins_a,m.user_b,wins_b),'finals',finals_summary,
        'third_place_match_id',bronze_match) where id=s.id;
      log:=array_append(log,'Season archived');
    elsif next_game between 2 and 3 and public.draft_ensure_playoff_fixture(s.club_id,s.id,'final',next_game,m.seed_a,m.seed_b,qualifiers) then
      log:=array_append(log,format('Opened final game %s',next_game));
    end if;
  end if;
  return jsonb_build_object('status','ok','log',log);
end $$;
revoke all on function public.draft_advance_playoffs(uuid) from public,anon,authenticated;
grant execute on function public.draft_advance_playoffs(uuid) to authenticated;
commit;
