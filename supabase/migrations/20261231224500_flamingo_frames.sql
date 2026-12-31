-- Only approved case artwork lives here. Do not commit the images, captions or
-- draft materials. Like the edition, these are loaded once by the owner.
create table if not exists public.fp_illustrations (
  edition int not null references public.fp_editions(version),
  still text not null check (still in ('ring','palm','tank','polaroid','napkin','warning','tape','insurance')),
  webp bytea not null check (octet_length(webp) between 12 and 262144
    and substring(webp from 1 for 4)=decode('52494646','hex')
    and substring(webp from 9 for 4)=decode('57454250','hex')),
  front text, reverse_text text,
  primary key (edition,still)
);
alter table public.fp_illustrations enable row level security;
revoke all on public.fp_illustrations from public, anon, authenticated;

-- Always recheck membership and the current seat. No storage URLs, shared
-- cache, or visibility inferred from the wording of a turn.
create or replace function public.fp_illustration(p_club uuid,p_still text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  member_id uuid:=public.fp_member(p_club);
  t public.fp_tables%rowtype;
  carrying boolean;
begin
  if member_id is null then raise exception 'Table unavailable.' using errcode='42501'; end if;
  select * into t from public.fp_tables where club_id=p_club;
  carrying:=coalesce(t.scene->'cast' ? 'boilon',false) and exists(
    select from public.fp_seats where campaign_id=t.campaign_id and membership=member_id and part='boilon'
  );
  if not coalesce(case
    when p_still in ('ring','napkin','tape','insurance','warning') then true
    when p_still='palm' then 'ring'=any(t.reveals)
    when p_still in ('tank','polaroid') then carrying or p_still=any(t.reveals)
    else false end,false) then
    raise exception 'This image is not available.' using errcode='42501';
  end if;
  return (select jsonb_strip_nulls(jsonb_build_object(
    'webp',replace(encode(i.webp,'base64'),chr(10),''),
    'front',i.front,
    'back',case when i.still<>'polaroid' or carrying then i.reverse_text end))
    from public.fp_illustrations i where i.edition=coalesce(t.edition,1) and i.still=p_still);
end $$;
revoke all on function public.fp_illustration(uuid,text) from public,anon;
grant execute on function public.fp_illustration(uuid,text) to authenticated;


-- Preserve the existing table and receipt checks. Include an optional chapter still.
create or replace function public.fp_view(p_club uuid, p_before int default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  member_id uuid:=public.fp_member(p_club);
  t public.fp_tables%rowtype;
  doc jsonb; mine text; director boolean; transcript jsonb;
begin
  if member_id is null then raise exception 'This club does not have an open table.' using errcode='42501'; end if;
  select * into t from public.fp_tables where club_id=p_club;
  select manuscript into doc from public.fp_editions where version=coalesce(t.edition,1);
  if doc is null then raise exception 'The manuscript is not installed.'; end if;
  select part into mine from public.fp_seats where campaign_id=t.campaign_id and membership=member_id;
  director:=coalesce(mine='gm',false);
  select coalesce(jsonb_agg(entry order by seq),'[]') into transcript from (
    select (metadata->>'seq')::int seq,
      metadata || jsonb_build_object('body',body,'at',created_at) entry
      from public.narrative_messages where campaign_id=t.campaign_id and metadata ? 'fp' and visibility='public'
        and (p_before is null or (metadata->>'seq')::int<p_before)
      order by created_at desc limit 50
  ) page;
  return jsonb_build_object(
    'id',t.campaign_id,'revision',coalesce(t.revision,0),'scene',coalesce(t.scene, doc->'scene'),
    'mine',mine,'admin',exists(select from public.club_members where id=member_id and role='admin'),
    'reserved',(select claimed from public.fp_receipts where campaign_id=t.campaign_id and actor=auth.uid() and claimed is not null limit 1),
    'parts',(select jsonb_agg(p-'aside' order by ord) from jsonb_array_elements(doc->'parts') with ordinality a(p,ord)),
    'aside',(select p->>'aside' from jsonb_array_elements(doc->'parts') p where p->>'id'=mine),
    'common',case when director then doc->>'common' end,
    'seats',coalesce((select jsonb_object_agg(s.part,coalesce(nullif(pr.display_name,''),'Club member'))
      from public.fp_seats s join public.club_members m on m.id=s.membership and m.club_id=p_club
      left join public.profiles pr on pr.id=m.user_id where s.campaign_id=t.campaign_id and public.dh_public_member(m.user_id)),'{}'),
    'cards',(select jsonb_agg(
        jsonb_build_object('id',k->>'id','kind',k->>'kind','name',k->>'name','text',k->>'text',
          'stage',case when k->>'id'=any(t.reveals) then 'revealed' else k->>'stage' end)
        || case when director then jsonb_build_object('note',k->>'note','when',k->>'when') else '{}'::jsonb end
        order by ord)
      from jsonb_array_elements(doc->'cards') with ordinality a(k,ord)
      where director or k->>'stage'='seen' or k->>'id'=any(t.reveals)),
    'reveals',coalesce(t.reveals,'{}'),
    'chapters',(select jsonb_agg((ch-'body') || jsonb_build_object('number',ord) order by ord)
      from jsonb_array_elements(doc->'chapters') with ordinality a(ch,ord))
      || coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
          'number',position,'title',title,'shot',(select m.metadata->>'shot'
            from public.narrative_messages m where m.campaign_id=t.campaign_id
            and m.metadata ? 'fp' and m.visibility='public' and m.message_type='chapter_transition'
            and m.metadata->>'number'=position::text limit 1))) order by position)
        from public.narrative_chapters where campaign_id=t.campaign_id and position>8),'[]'),
    'through',coalesce(t.through_turn,0),'messages',transcript,
    'earlier',exists(select 1 from public.narrative_messages where campaign_id=t.campaign_id and metadata ? 'fp'
      and (metadata->>'seq')::int<(transcript->0->>'seq')::int)
  );
end $$;

create or replace function public.fp_act(p_club uuid, p_revision int, p_request uuid, p_action jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor_id uuid:=auth.uid(); member_id uuid;
  t public.fp_tables%rowtype; seat public.fp_seats%rowtype;
  op text:=p_action->>'op'; target_part text:=p_action->>'part'; mine text;
  doc jsonb; current_scene uuid; chapter uuid; item jsonb; person jsonb;
  focus text; previous_focus text; cast_ids jsonb; location_name text; prompt text;
  msg text:=btrim(coalesce(p_action->>'body',''), E' \t\r\n');
  speaker text; kind text; details jsonb:='{}'; choice text:=p_action->>'card';
  shot text:=p_action->>'shot';
  removed uuid; num int; title_text text; character uuid;
begin
  member_id:=public.fp_member(p_club);
  if member_id is null then raise exception 'This club does not have an open table.' using errcode='42501'; end if;
  if p_request is null or op is null or octet_length(p_action::text)>80000 then raise exception 'Invalid request.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('flamingo:'||p_club::text,0));
  if public.fp_member(p_club) is distinct from member_id then raise exception 'Membership changed.' using errcode='42501'; end if;
  select * into t from public.fp_tables where club_id=p_club for update;
  if exists(select from public.fp_receipts where campaign_id=t.campaign_id and actor=actor_id and request_id=p_request) then
    return public.fp_view(p_club);
  end if;
  if coalesce(t.revision,0) is distinct from p_revision then
    raise exception 'The table moved on. Read the latest before trying again.' using errcode='40001';
  end if;
  select manuscript into doc from public.fp_editions where version=coalesce(t.edition,1);
  if doc is null then raise exception 'The manuscript is not installed.'; end if;
  if t.campaign_id is null then
    if op<>'claim' then raise exception 'Choose a part first.'; end if;
    t.scene:=doc->'scene';
    insert into public.narrative_campaigns(club_id,title,slug,pitch,template_key,status,visibility,
       play_mode,player_limit,spectators_allowed,created_by,opening_premise)
    values(p_club,'The Flamingo Protocol','flamingo-protocol-v1',t.scene->>'question','flamingo_protocol','active',
       'club_public','both',3,true,actor_id,t.scene->>'opening') returning id into t.campaign_id;
    insert into public.narrative_chapters(campaign_id,title,status,position)
      select t.campaign_id,k->>'title','completed',ord from jsonb_array_elements(doc->'chapters') with ordinality a(k,ord);
    insert into public.narrative_scenes(campaign_id,title,location,public_notes,objective,position)
      values(t.campaign_id,t.scene->>'place',t.scene->>'place',t.scene->>'opening',t.scene->>'question',1) returning id into current_scene;
    update public.narrative_campaigns set current_scene_id=current_scene where id=t.campaign_id;
    insert into public.fp_tables(club_id,campaign_id,edition,scene) values(p_club,t.campaign_id,1,t.scene) returning * into t;
  end if;
  perform set_config('flamingo.writing',t.campaign_id::text,true);
  select current_scene_id into current_scene from public.narrative_campaigns where id=t.campaign_id;
  select * into seat from public.fp_seats where campaign_id=t.campaign_id and membership=member_id;
  mine:=seat.part; previous_focus:=t.scene->>'focus'; focus:=previous_focus;
  t.revision:=t.revision+1;
  select p into person from jsonb_array_elements(doc->'parts') p where p->>'id'=mine;
  speaker:=coalesce(person->>'name','Game master');
  if op='claim' then
    if mine is not null or target_part is null or target_part not in ('klassic','taco','boilon','gm')
        or exists(select from public.fp_seats where campaign_id=t.campaign_id and part=target_part)
        or exists(select from public.fp_receipts where campaign_id=t.campaign_id and actor=actor_id and claimed<>target_part)
        then raise exception 'Choose an available part. You can only read one side of this story.'; end if;
    if target_part='gm' then
      update public.narrative_campaigns set gm_id=actor_id where id=t.campaign_id;
    else
      select p into person from jsonb_array_elements(doc->'parts') p where p->>'id'=target_part;
      insert into public.narrative_characters(campaign_id,owner_id,name,backstory,archetype)
        values(t.campaign_id,actor_id,person->>'name',person->>'about',target_part) returning id into character;
    end if;
    insert into public.narrative_campaign_members(campaign_id,user_id,role)
      values(t.campaign_id,actor_id,case when target_part='gm' then 'game_master' else 'player' end)
      on conflict(campaign_id,user_id) do update set role=excluded.role,status='active';
    insert into public.fp_seats(campaign_id,membership,part,character_id) values(t.campaign_id,member_id,target_part,character);
  elsif op='release' then
    if mine is distinct from target_part and not exists(select from public.club_members where id=member_id and role='admin')
       then raise exception 'Only a club admin can free another seat.' using errcode='42501'; end if;
    delete from public.fp_seats where campaign_id=t.campaign_id and part=target_part returning * into seat;
    if not found then raise exception 'That seat is already free.'; end if;
    select user_id into removed from public.club_members where id=seat.membership;
    update public.narrative_campaign_members set status='removed' where campaign_id=t.campaign_id and user_id=removed;
    update public.narrative_characters set is_retired=true where id=seat.character_id;
    if target_part='gm' then update public.narrative_campaigns set gm_id=null where id=t.campaign_id; end if;
  elsif mine is null then
    raise exception 'Take a seat first.' using errcode='42501';
  elsif op in ('say','act','ooc','narrate','npc') then
    if length(msg) not between 1 and 2500 then raise exception 'Write between 1 and 2,500 characters.'; end if;
    if op='ooc' then kind:='ooc';
    elsif op in ('say','act') and mine<>'gm' and t.scene->'cast' ? mine then
      kind:=case when op='say' then 'player' else 'character_action' end;
      character:=seat.character_id;
      if previous_focus in (mine,'all') then focus:='gm'; end if;
    elsif mine='gm' and op in ('narrate','npc') then
      kind:=case when op='npc' then 'npc_dialogue' else 'gm_narration' end;
      if op='npc' then
        select k->>'name' into speaker from jsonb_array_elements(doc->'cards') k where k->>'kind'='Person' and k->>'id'=choice;
        if speaker is null then raise exception 'Choose a speaker.'; end if;
      end if;
      focus:=coalesce(target_part,'all');
    else raise exception 'You cannot speak for that part.' using errcode='42501'; end if;
  elsif op='share' and mine='boilon' then
    if choice is null or choice not in ('ring','tank','polaroid') or not (t.scene->'cast' ? mine)
      or choice=any(t.reveals) then raise exception 'This evidence cannot be shown.'; end if;
    t.reveals:=array_append(t.reveals,choice);
    msg:=case choice when 'ring' then 'Boilón shows the tiny cassette hidden in his ring.'
      when 'tank' then 'Boilón lays out the photograph of Catalina and the Boss by the tank.'
      else 'Boilón takes out a Polaroid signed E.L. Young Catalina is standing on an airstrip beside a man in military gear who looks like Klassic.' end;
    kind:='character_action'; character:=seat.character_id; details:=jsonb_build_object('card',choice);
    if previous_focus in (mine,'all') then focus:='gm'; end if;
  elsif mine<>'gm' then raise exception 'Only the game master can do that.' using errcode='42501';
  elsif op='cue' then
    select k into item from jsonb_array_elements(doc->'cards') k where k->>'id'=choice and k->>'stage'='hold';
    if item is null or choice=any(t.reveals) or p_action->>'confirmed' is distinct from 'true'
      then raise exception 'Confirm the condition for this unused cue.'; end if;
    if choice='later1' and lower(t.scene->>'place') not like '%drive-in%' then raise exception 'Move to the drive-in first.'; end if;
    if choice='later2' and t.scene->>'place'<>doc#>>'{scene,place}' then raise exception 'The desk phones are at the Gilded Horn.'; end if;
    t.reveals:=array_append(t.reveals,choice);
    kind:='clue_discovered'; speaker:=item->>'name'; msg:=item->>'text'; details:=jsonb_build_object('card',choice);
  elsif op='scene' then
    location_name:=btrim(coalesce(p_action->>'place',''));
    prompt:=btrim(coalesce(p_action->>'question','')); cast_ids:=p_action->'cast'; focus:=target_part;
    if length(location_name) not between 1 and 90 or length(prompt) not between 1 and 400 or length(msg) not between 1 and 2500
       or jsonb_typeof(cast_ids) is distinct from 'array' or not cast_ids <@ '["klassic","taco","boilon"]'::jsonb
       or jsonb_array_length(cast_ids) not between 1 and 3
       or (select count(distinct k) from jsonb_array_elements(cast_ids) k)<>jsonb_array_length(cast_ids)
       then raise exception 'Enter the place, cast, opening and question.'; end if;
    update public.narrative_scenes set status='completed',ended_at=now() where id=current_scene;
    insert into public.narrative_scenes(campaign_id,title,location,public_notes,objective,created_by,position)
      values(t.campaign_id,location_name,location_name,msg,prompt,actor_id,t.revision) returning id into current_scene;
    t.scene:=jsonb_build_object('seq',t.revision,'place',location_name,'cast',cast_ids,'opening',msg,'question',prompt);
    kind:='scene_card'; speaker:=location_name; details:=jsonb_build_object('question',prompt);
  elsif op='focus' then
    focus:=target_part;
    if focus is not distinct from previous_focus then raise exception 'The spotlight is already there.'; end if;
  elsif op='chapter' then
    title_text:=btrim(coalesce(p_action->>'title',''));
    if length(title_text) not between 1 and 100 or length(msg) not between 1 and 16000 or
      not exists(select from public.narrative_messages where campaign_id=t.campaign_id and metadata ? 'fp' and (metadata->>'seq')::int>t.through_turn
          and message_type in ('player','character_action','npc_dialogue','gm_narration')) then
      raise exception 'Play a new turn, then add a chapter title and its text.'; end if;
    select max(position)+1 into num from public.narrative_chapters where campaign_id=t.campaign_id;
    insert into public.narrative_chapters(campaign_id,title,description,status,position)
      values(t.campaign_id,title_text,msg,'completed',num) returning id into chapter;
    t.through_turn:=t.revision-1; kind:='chapter_transition'; speaker:='Chapter '||num; msg:=title_text;
    details:=jsonb_build_object('number',num,'through',t.through_turn);
    update public.narrative_campaigns set current_chapter_id=chapter where id=t.campaign_id;
  else raise exception 'Unknown table action.'; end if;

  if focus is null or (focus not in ('all','gm') and not (t.scene->'cast' ? focus)) then
    raise exception 'Choose a part in this scene.'; end if;
  t.scene:=jsonb_set(t.scene,'{focus}',to_jsonb(focus));
  -- A framing choice is metadata on this same receipt. Never put it in
  -- the transcript body or let it stand in for an evidence release.
  if shot is not null then
    if mine is distinct from 'gm' or op not in ('npc','narrate','chapter') or not coalesce(
      case
        when shot in ('room','napkin','warning','tape','insurance','ring') then true
        when shot='palm' then 'ring'=any(t.reveals)
        when shot in ('tank','polaroid') then shot=any(t.reveals)
        when shot in ('klassic','boilon','taco') then op='chapter' or t.scene->'cast' ? shot
        when shot in ('tony','darla','catalina','slick','donnie') then exists(
          select from jsonb_array_elements(doc->'cards') k
          where k->>'id'=shot and k->>'kind'='Person' and k->>'stage'='seen')
        when shot in ('horn','drive') then op='chapter'
        else false end,false) then
      raise exception 'Choose an available shot.';
    end if;
    details:=details||jsonb_build_object('shot',shot);
  end if;
  if op='npc' then details:=details||jsonb_build_object('speakerId',choice); end if;
  if op in ('npc','narrate') then
    details:=details||jsonb_build_object('focus',focus);
  end if;
  if kind is not null then
    details:=details||jsonb_build_object('place',t.scene->>'place');
    insert into public.narrative_messages(campaign_id,scene_id,character_id,sender_id,message_type,body,created_at,metadata)
    values(t.campaign_id,current_scene,character,actor_id,kind,msg,clock_timestamp(),
      details || jsonb_build_object('fp',true,'seq',t.revision,'speaker',speaker,'part',mine,'kind',kind));
  end if;
  update public.fp_tables set revision=t.revision,scene=t.scene,reveals=t.reveals,through_turn=t.through_turn where club_id=p_club;
  update public.narrative_campaigns set current_scene_id=current_scene,pitch=t.scene->>'question' where id=t.campaign_id;
  insert into public.fp_receipts(campaign_id,actor,request_id,revision,claimed)
    values(t.campaign_id,actor_id,p_request,t.revision,case when op='claim' then target_part end);
  if focus<>previous_focus and focus<>mine then
    insert into public.notifications(user_id,club_id,type,title,body,url,actor_user_id)
    select m.user_id,p_club,'narrative','The Flamingo Protocol','The table is waiting for you.','/narrative?view=scene',actor_id
    from public.fp_seats s join public.club_members m on m.id=s.membership and m.club_id=p_club
    where s.campaign_id=t.campaign_id and s.part=focus and m.user_id<>actor_id and public.dh_public_member(m.user_id)
      and not exists(select from public.notification_preferences p where p.user_id=m.user_id and p.narrative=false);
  end if;
  perform set_config('flamingo.writing','',true);
  return public.fp_view(p_club);
end $$;

revoke all on function public.fp_act(uuid,int,uuid,jsonb),public.fp_view(uuid,int) from public,anon;
grant execute on function public.fp_act(uuid,int,uuid,jsonb),public.fp_view(uuid,int) to authenticated;
