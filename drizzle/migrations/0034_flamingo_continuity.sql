-- One private, append-only record per story change. The public transcript
-- remains the text source. No player IDs, unpublished drafts or edition text.
create table if not exists public.fp_beats (
  campaign_id uuid not null references public.fp_tables(campaign_id) on delete cascade,
  seq integer not null, scene_no integer not null, place text not null,
  kind text not null, who text, item text, audience text[] not null default '{}',
  detail text, rationale text, source_seq integer, moment integer, complete boolean not null default true,
  primary key (campaign_id,seq),
  check (source_seq is null or source_seq < seq)
);
alter table public.fp_beats enable row level security;
revoke all on public.fp_beats from public, anon, authenticated;
create index if not exists fp_beat_item on public.fp_beats(campaign_id,item,seq desc);
create index if not exists fp_beat_scene on public.fp_beats(campaign_id,scene_no,kind,seq desc);
alter table public.fp_receipts add column if not exists saved_action jsonb;

-- Preserve what old receipts really establish. In particular, the old scene
-- messages lack a complete historical cast. Never assume that everyone saw it.
insert into public.fp_beats(campaign_id,seq,scene_no,place,kind,who,item,complete)
select m.campaign_id,(m.metadata->>'seq')::int,coalesce(s.position,0),coalesce(s.location,m.metadata->>'place',''),
  case when m.message_type='scene_card' then 'scene'
       when m.message_type='character_action' and m.metadata->>'card' in ('ring','tank','polaroid') then 'show'
       when m.message_type='clue_discovered' then 'cue'
       when m.message_type='chapter_transition' then 'chapter'
       when m.message_type in ('player','npc_dialogue') then 'claim' else 'line' end,
  coalesce(m.metadata->>'speakerId',m.metadata->>'part'),
  case when m.metadata->>'card'='ring' then 'palm' else m.metadata->>'card' end,false
from public.fp_tables t join public.narrative_messages m on m.campaign_id=t.campaign_id
left join public.narrative_scenes s on s.campaign_id=m.campaign_id and s.id=m.scene_id
where m.metadata ? 'fp' and m.visibility='public' and m.message_type<>'ooc'
on conflict do nothing;

-- Preserve the installed casting, scoring, chapter, image and notification
-- rules. Only the outer entry points below are callable by club clients.
do $$
begin
  if to_regprocedure('public.fp_write_0031(uuid,integer,uuid,jsonb)') is null then
    alter function public.fp_act(uuid,int,uuid,jsonb) rename to fp_write_0031;
    alter function public.fp_view(uuid,int) rename to fp_read_0031;
    alter function public.fp_npc_context(uuid,uuid,int,text) rename to fp_voice_0031;
  end if;
end $$;
revoke all on function public.fp_write_0031(uuid,int,uuid,jsonb), public.fp_read_0031(uuid,int),
  public.fp_voice_0031(uuid,uuid,int,text) from public,anon,authenticated;

-- A telephone connection has sound only. A cut to another scene ends
-- connections. Donnie is an archived voice in edition 1.
create or replace function public.fp_contacts(t public.fp_tables)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_object_agg(actor,coalesce(latest.kind,
    case when t.scene->'cast' ? actor or (actor='tony' and t.scene->>'place'='The Gilded Horn')
         then 'here' when actor='donnie' then 'archive' else 'away' end)),'{}')
  from unnest(array['klassic','taco','boilon','tony','catalina','darla','slick','donnie']) actor
  left join lateral (
    select kind from public.fp_beats b where b.campaign_id=t.campaign_id
      and scene_no=coalesce((t.scene->>'seq')::int,0) and b.who=actor and kind in ('here','away','phone')
      order by seq desc limit 1
  ) latest on true
$$;

create or replace function public.fp_holder(c uuid,k text)
returns text language sql stable set search_path='' as $$
  select coalesce((select case when kind='give' then audience[1] else who end
    from public.fp_beats where campaign_id=c and item=k and kind in ('find','give','locate')
    order by seq desc limit 1),
    case when k in ('ring','palm','tank','polaroid') then 'boilon' end)
$$;

-- Current state and historical snapshots. The GM sees the investigation,
-- a player receives only that role's observations, and spectators get none.
create or replace function public.fp_memory(c uuid, role_id text, cutoff int)
returns jsonb language sql stable set search_path='' as $$
  with records as (
    select b.*, (
      select min(n.seq) from public.fp_beats n where n.campaign_id=c and n.source_seq=b.seq
        and n.kind in ('resolve','correct') and n.seq<=cutoff
    ) replaced from public.fp_beats b where campaign_id=c and seq<=cutoff
      and kind not in ('claim','line','chapter','attempt')
      and (role_id='gm' or (role_id=any(audience) and kind in ('show','hear','give','tell','find','cue','locate'))
        or (who=role_id and kind in ('show','give','find','locate')))
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'seq',seq,'scene',scene_no,'kind',kind,'who',who,'item',item,'place',place,
    'audience',case when role_id='gm' or (kind='give' and who=role_id) then audience else array[role_id] end,
    'detail',case when role_id='gm' or kind='find' then detail when item like 'prop_%' then
       (select f.detail from public.fp_beats f where f.campaign_id=c and f.kind='find' and f.item=records.item) end,
    'reason',case when role_id='gm' then rationale end,
    'source',case when role_id='gm' then source_seq end,
    'replaced',replaced,'moment',moment,'complete',complete
  )) order by seq),'[]') from records
$$;

create or replace function public.fp_view(p_club uuid,p_before int default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v jsonb:=public.fp_read_0031(p_club,p_before); t public.fp_tables%rowtype;
begin
  if v->>'mine' is null or p_before is not null then return v; end if;
  select * into t from public.fp_tables where club_id=p_club;
  return v || jsonb_build_object('continuity',jsonb_build_object(
    'events',public.fp_memory(t.campaign_id,v->>'mine',t.revision),
    'contacts',case when v->>'mine'='gm' then public.fp_contacts(t) else '{}'::jsonb end));
end $$;

-- Only public transcript and book paragraphs are indexed. No held cues, GM
-- notes, role briefs, table talk or other campaigns enter retrieval.
create index if not exists fp_story_words on public.narrative_messages using gin
  (to_tsvector('english'::regconfig,body)) where metadata ? 'fp' and visibility='public' and message_type<>'ooc';

create or replace function public.fp_story_sources(p_club uuid,p_campaign uuid,p_revision int,p_draft text,p_mode text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare t public.fp_tables%rowtype; mine text; terms tsquery; result jsonb;
begin
  select * into t from public.fp_tables where club_id=p_club and campaign_id=p_campaign;
  select part into mine from public.fp_seats where campaign_id=p_campaign and membership=public.fp_member(p_club);
  if t.campaign_id is null or mine is null or length(p_draft)>16000 or p_draft is null
    or (mine<>'gm' and (not(t.scene->'cast' ? mine) or p_mode not in ('say','act')))
    or exists(select from public.club_ai_settings where club_id=p_club and not ai_enabled)
    then raise exception 'Story unavailable.' using errcode='42501'; end if;
  if t.revision is distinct from p_revision then raise exception 'The table moved on.' using errcode='40001'; end if;
  select to_tsquery('english',string_agg(quote_literal(word),' | ')) into terms from (
    select word from unnest(tsvector_to_array(to_tsvector('english',p_draft))) word
     where length(word) between 3 and 48 order by length(word) desc,word limit 48
  ) k;
  with matches as (
    select 'history_'||b.seq id, 'Turn '||b.seq||' · '||b.place label, left(m.body,680) passage,
      ts_rank(to_tsvector('english',m.body),terms) score,b.seq
    from public.narrative_messages m join public.fp_beats b
      on b.campaign_id=m.campaign_id and b.seq=(m.metadata->>'seq')::int
    where mine='gm' and m.campaign_id=p_campaign and m.metadata ? 'fp' and m.visibility='public'
      and m.message_type<>'ooc' and b.seq<=p_revision and b.kind<>'chapter'
      and to_tsvector('english',m.body) @@ terms
    union all
    select 'page_'||ch.num||'_'||p.idx,'Chapter '||ch.num||' · ¶'||p.idx,left(p.paragraph,640),
      ts_rank(to_tsvector('english',p.paragraph),terms),0 from (
      select ord::int num, part->>'body' body from public.fp_editions e,
        jsonb_array_elements(e.manuscript->'chapters') with ordinality a(part,ord)
        where e.version=t.edition and mine='gm'
      union all select position,description from public.narrative_chapters
        where mine='gm' and campaign_id=p_campaign and position>8
    ) ch cross join lateral regexp_split_to_table(ch.body,E'\n+') with ordinality p(paragraph,idx)
      where to_tsvector('english',p.paragraph) @@ terms
  ), ranked as (
    select id,label,passage from matches order by score desc,seq desc,id limit 10
  ), pinned as (
    select 'proof_'||seq id,'Turn '||seq||' · '||kind label,
      case when mine='gm' then concat_ws(' ',kind,who,item,detail,'at',place,
        'audience',case when complete then array_to_string(audience,',') else 'unknown historic witnesses' end,case when source_seq is not null then 'from turn '||source_seq end)
      else concat_ws(' ',mine,case when kind='give' and who=mine then 'gave away'
        when kind='tell' then 'received a secondhand report about'
        when kind='hear' then 'heard playback of' when kind='show' then 'saw'
        else kind end,item) end passage
    from public.fp_beats b where campaign_id=p_campaign and seq<=p_revision
      and ((mine='gm' and kind in ('fact','correct','show','hear','give','tell','find','locate','scene','phone','here','away','cue'))
        or (mine<>'gm' and (mine=any(audience) or (who=mine and kind='give')) and kind in ('show','hear','give','tell','find','locate')))
      and not exists(select from public.fp_beats n where n.campaign_id=p_campaign and n.source_seq=b.seq and n.kind='correct')
    order by (p_mode='chapter' and seq>t.through_turn) desc,
      coalesce(to_tsvector('english',coalesce(detail,'')||' '||coalesce(item,'')) @@ terms,false) desc,seq desc limit 36
  ), recent as (
    select 'beat_'||b.seq id,'Turn '||b.seq||' · '||b.kind label,left(m.body,560) passage
    from public.fp_beats b join public.narrative_messages m on m.campaign_id=b.campaign_id
      and m.metadata ? 'fp' and m.visibility='public' and (m.metadata->>'seq')::int=b.seq
    where b.campaign_id=p_campaign and mine='gm' and p_mode='chapter' and b.seq>t.through_turn
      and b.seq<=p_revision and b.kind<>'chapter' order by b.seq desc limit 24
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'label',label,'text',passage)),'[]')
    into result from (select * from pinned union all select * from ranked union all select * from recent) a;
  return result;
end $$;


-- The voice writer receives only confirmed contacts and that speaker's own
-- knowledge. Keep the established GM-only context RPC and its rate limiter.
create or replace function public.fp_npc_context(p_club uuid,p_campaign uuid,p_revision int,p_card text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb:=public.fp_voice_0031(p_club,p_campaign,p_revision,p_card);
  t public.fp_tables%rowtype; mode text; first_seq int; lines jsonb;
begin
  select * into t from public.fp_tables where club_id=p_club and campaign_id=p_campaign;
  mode:=public.fp_contacts(t)->>p_card;
  select max(seq) into first_seq from public.fp_beats
    where campaign_id=p_campaign and scene_no=coalesce((t.scene->>'seq')::int,0)
      and who=p_card and kind in ('here','phone','away');
  select coalesce(jsonb_agg(line order by seq),'[]') into lines from (
    select b.seq,jsonb_build_object('speaker',m.metadata->>'speaker','kind',m.message_type,'body',left(m.body,900)) line
    from public.fp_beats b join public.narrative_messages m on m.campaign_id=b.campaign_id
      and m.metadata ? 'fp' and m.visibility='public' and (m.metadata->>'seq')::int=b.seq
    where b.campaign_id=p_campaign and b.seq>coalesce(first_seq,(t.scene->>'seq')::int,0)
      and b.seq<=p_revision and b.kind not in ('scene','chapter')
      and (mode='here' or (mode='phone' and m.message_type in ('player','npc_dialogue')))
      and (b.kind not in ('show','hear','tell','find','give','locate') or p_card=any(b.audience) or p_card=b.who)
    order by b.seq desc limit 10
  ) q;
  return v || jsonb_build_object('access',mode,'joined',first_seq,'witnessed',public.fp_memory(p_campaign,p_card,p_revision),
    'witnessLines',lines);
end $$;

-- Convert a trusted action to at most one physical beat. No automatic
-- promotion of dialogue, attempted actions, artistic choices or speculation.
create or replace function public.fp_record(t public.fp_tables, mine text, a jsonb)
returns void language plpgsql set search_path='' as $$
declare
  op text:=a->>'op'; e jsonb:=a->'event'; k text:=e->>'kind'; x text:=e->>'item';
  actor text:=e->>'who'; target text:=e->>'to'; note text:=btrim(e->>'detail');
  room text:=t.scene->>'place'; s int:=coalesce((t.scene->>'seq')::int,0); c uuid:=t.campaign_id;
  modes jsonb:=public.fp_contacts(t); listeners text[]:='{}'; src int; stamp int;
  prev public.fp_beats%rowtype; words text:=btrim(a->>'body');
  speech text; match text[];
begin
  if e is not null and (mine is distinct from 'gm' or op<>'narrate' or jsonb_typeof(e)<>'object'
      or k is null or k not in ('hear','show','give','tell','find','locate','here','phone','away','fact','lead','resolve','correct'))
    then raise exception 'Only a narrator can record a change with narration.' using errcode='42501'; end if;
  if op in ('claim','release','ooc','focus') then return; end if;
  if op='scene' then
    k:='scene'; listeners:=array(select jsonb_array_elements_text(t.scene->'cast'));
    if a ? 'moment' then
      if coalesce(a->>'moment','') !~ '^[0-9]{1,7}$' then raise exception 'Check the story clock.'; end if;
      stamp:=(a->>'moment')::int;
      select * into prev from public.fp_beats b where campaign_id=c and b.moment>stamp
        and (lower(b.place)=lower(room) or b.audience && listeners) order by seq desc limit 1;
      if found then raise exception 'The scene would precede turn %. Check the clock and cast.',prev.seq; end if;
    end if;
  elsif op in ('share','cue') then
    k:=case when op='share' then 'show' else 'cue' end;
    actor:=mine; x:=case when a->>'card'='ring' then 'palm' else a->>'card' end;
    if k='show' and public.fp_holder(c,x) is distinct from actor then raise exception 'Check who holds this evidence.'; end if;
    listeners:=array(select key from jsonb_each_text(modes) where value='here' order by key);
  elsif op='npc' then
    actor:=a->>'card'; k:='claim';
    if actor='donnie' then
      if (a->>'recording') is distinct from 'true' then raise exception 'Donnie is a recording. Mark an archival excerpt or choose a live speaker.'; end if;
      k:='recording'; x:='insurance';
    elsif modes->>actor='away' then
      if coalesce(a->>'contact','') not in ('here','phone') then
        raise exception 'Establish this speaker in the room or on the phone first.'; end if;
      k:=a->>'contact';
    end if;
  elsif op in ('say','act') then
    k:=case when op='say' then 'claim' else 'attempt' end; actor:=mine;
  elsif op='chapter' then k:='chapter';
  elsif k is null then
    k:='line'; actor:=mine;
    -- Only an explicit stage direction by the GM can open or close contact.
    -- Do not interpret quoted speech, questions or hypothetical clauses.
    speech:=lower(regexp_replace(words,'“[^”]*”|"[^"]*"','','g'));
    for match in select z from regexp_matches(speech,
      '(?:^|[.!]\s*)(tony|darla|catalina|slick|devon)(?: (?:madone|cashmere))? (leaves the room|walks out|left the room|hangs up|hung up|leaves|enters|arrives|returns|joins the table|is on the phone|calls from|picks up the phone|answers the phone)\M([^.!?]*)(?:[.!]|$)','g') z loop
      if match[2] in ('leaves','returns') and btrim(match[3])<>'' then continue; end if;
      actor:=case match[1] when 'devon' then 'slick' else match[1] end;
      k:=case when match[2] in ('leaves','leaves the room','left the room','walks out','hangs up','hung up') then 'away'
              when match[2] in ('enters','arrives','returns','joins the table') then 'here' else 'phone' end;
    end loop;
  elsif k in ('here','phone','away') then
    if not (modes ? coalesce(actor,'')) or actor='donnie' or t.scene->'cast' ? actor
      or (actor in ('taco','boilon','klassic') and k='here') or modes->>actor=k then
      raise exception 'Check the current contact. Change the scene to move a player into or out of the room.'; end if;
  elsif k in ('fact','lead','resolve','correct') then
    if coalesce(length(note),0) not between 3 and 240 then raise exception 'Add a short detail to remember.'; end if;
    if k<>'lead' and strpos(lower(words),lower(note))=0 then
      raise exception 'Use an exact phrase from the narration for the confirmed detail.'; end if;
    if k in ('resolve','correct') then
      select * into prev from public.fp_beats b where b.campaign_id=c and b.seq::text=e->>'source'
       and ((k='resolve' and b.kind='lead') or (k='correct' and b.kind in ('fact','correct')))
       and not exists(select from public.fp_beats n where n.campaign_id=c and n.source_seq=b.seq and n.kind in ('resolve','correct'));
      if not found then raise exception 'Choose an active fact or open lead.'; end if;
      src:=prev.seq;
      if k='correct' and coalesce(length(btrim(e->>'reason')),0) not between 5 and 200 then
        raise exception 'Explain the correction for the director’s record.'; end if;
    end if;
  else
    if not (modes ? coalesce(actor,'')) or coalesce(modes->>actor,'away') not in ('here','phone')
      or (k<>'tell' and modes->>actor<>'here') then raise exception 'Choose someone who can take part here.'; end if;
    if k='find' then
      if coalesce(length(note),0) not between 3 and 72 or strpos(lower(words),lower(note))=0 then
        raise exception 'Name the new item exactly as it appears in the narration.'; end if;
      if exists(select from public.fp_beats where campaign_id=c and kind='find' and lower(detail)=lower(note))
        or lower(note) ~ '^(the )?(ring|tiny cassette|black videocassette|tank photograph|airstrip polaroid|cocktail napkin|lipstick warning|recorder)$'
        then raise exception 'This item already has a history. Choose it from Evidence.'; end if;
      x:='prop_'||t.revision; listeners:=array[actor];
    else
      if x is null or not (
        x in ('napkin','warning','tape','insurance','ring') or (x='palm' and 'ring'=any(t.reveals))
        or (x in ('tank','polaroid') and x=any(t.reveals)) or
        exists(select from public.fp_beats where campaign_id=c and kind='find' and item=x)
      ) then raise exception 'Choose known evidence. Use Show the room for a first reveal.'; end if;
      if k='locate' then
        if public.fp_holder(c,x) is not null then raise exception 'Use a handoff to change a known holder.'; end if;
        listeners:=array[actor];
      elsif k='tell' then
        select max(seq) into src from public.fp_beats b where b.campaign_id=c and b.item=x
          and ((b.kind in ('show','hear','find','locate','give') and actor=any(b.audience)) or
            (b.kind in ('show','give') and b.who=actor));
        if src is null then raise exception 'Choose a firsthand witness as the source of this report.'; end if;
        if target=actor or coalesce(modes->>target,'away') not in ('here','phone') then raise exception 'Choose a listener in contact.'; end if;
        listeners:=array[target];
      else
        if public.fp_holder(c,x) is distinct from actor then raise exception 'Check the last holder. Establish custody before using this item.'; end if;
        if k='give' then
          if actor=target or coalesce(modes->>target,'away')<>'here' then raise exception 'A handoff requires two people in the room.'; end if;
          listeners:=array[target];
        else
          if k='hear' and (x not in ('palm','tape','insurance') or (e->>'device') is distinct from
            case x when 'palm' then 'micro' when 'tape' then 'vcr' else 'built-in' end) then
            raise exception 'Confirm a compatible player for this recording.'; end if;
          if jsonb_typeof(e->'audience') is distinct from 'array' then raise exception 'Select the witnesses.'; end if;
          listeners:=array(select distinct jsonb_array_elements_text(e->'audience'));
          if cardinality(listeners)=0 or exists(select from unnest(listeners) w where
            not coalesce((modes->>w='here' or (k='hear' and modes->>w='phone' and e->>'audible'='true')),false))
            then raise exception 'Check the witnesses. A caller can hear only an explicitly audible playback.'; end if;
        end if;
      end if;
    end if;
  end if;
  if op='narrate' and k in ('hear','show','give','tell') then
    speech:=lower(regexp_replace(words,'“[^”]*”|"[^"]*"','','g'));
    if speech ~ '\m(does not|did not|never|refuses to|decides against|tries to|intends to)\M' or
       (k='hear' and speech !~ '\m(plays?|played|playing|playback|sound|listen(s|ed)?|hears?|heard|start(s|ed)?|whirs?|press(es|ed)?|audio|speaker(s)?)\M') or
       (k='give' and speech !~ '\m(hand(s|ed)?|give(s)?|gave|pass(es|ed)?|slip(s|ped)?|toss(es|ed)?|take(s)?|took|transfer(s|red)?|receive(s|d)?|slide(s)?|slid)\M') or
       (k='show' and speech !~ '\m(show(s|ed)?|reveal(s|ed)?|display(s|ed)?|see(s)?|saw|hold(s)?|held|look(s|ed)?|flash(es|ed)?)\M') or
       (k='tell' and speech !~ '\m(tell(s)?|told|explain(s|ed)?|say(s)?|said|describe(s|d)?|report(s|ed)?|relay(s|ed)?|fill(s|ed)?|share(s|d)?|whisper(s|ed)?|call(s|ed)?)\M')
       then raise exception 'The narration needs to describe the selected change. Check the text or remove the change.'; end if;
  end if;
  -- Store the validated fields only. An unrelated JSON field never grants
  -- knowledge, introduces a prop or places a secret into a public projection.
  insert into public.fp_beats(campaign_id,seq,scene_no,place,kind,who,item,audience,detail,rationale,source_seq,moment)
    values(c,t.revision,s,room,k,
      case when k not in ('fact','lead','resolve','correct','chapter','scene') then actor end,
      case when k in ('show','hear','give','tell','find','locate','cue','recording') then x end,
      listeners,case when k in ('fact','lead','resolve','correct','find') then note end,case when k='correct' then btrim(e->>'reason') end,src,stamp);
end $$;


-- These checks run inside the write transaction, on the final text including
-- a chapter's title or a scene's question. Ambiguous prose gets a source
-- request. A quotation, intention or question never proves an outcome.
create or replace function public.fp_check_story(t public.fp_tables,mine text,a jsonb)
returns void language plpgsql set search_path='' as $$
declare
  c uuid:=t.campaign_id; op text:=a->>'op'; shot text:=a->>'shot'; modes jsonb:=public.fp_contacts(t);
  raw_line text; sentence text; actor text; name_pattern text; x text; pat text;
  original public.fp_beats%rowtype; move public.fp_beats%rowtype;
  previous text; mentioned text[];
begin
  if op not in ('say','act','narrate','chapter','scene','npc') then return; end if;
  select * into move from public.fp_beats where campaign_id=c and seq=t.revision;
  if op<>'chapter' and shot is not null then
    if shot in ('ring','palm','tank','polaroid','tape','insurance','warning','napkin')
      and coalesce(modes->>public.fp_holder(c,shot),'here')<>'here' then
      raise exception 'The holder is away. Choose a wider shot.'; end if;
    if shot in ('tony','catalina','darla','slick','donnie') and modes->>shot<>'here' then
      raise exception 'This speaker is not in the room. Choose a wide shot or the recorder.'; end if;
  end if;
  if op='npc' and a->>'card'='donnie' and lower(a->>'body') ~
    '\m(right here with you|sitting here|at this table|just played|you just asked|answer your question|on the line)\M' then
    raise exception 'The recording cannot respond to the present scene.'; end if;
  if op in ('say','npc') then return; end if;

  raw_line:=lower(translate(concat_ws(E'\n',a->>'title',a->>'body',a->>'question'),'óÓ’','oo'''));
  raw_line:=regexp_replace(raw_line,'“[^”]*”|"[^"]*"','','g');
  for sentence in select btrim(z[1]) from regexp_matches(raw_line,'([^.!?;\n]+[.!?;]?)','g') z loop
    select array_agg(distinct n[1]) into mentioned from regexp_matches(sentence,
      '\m(klassic|stayklassic|boilon|taco|tony|catalina|darla|slick|donnie)\M','g') n;
    if previous is not null and sentence ~ '^(he|she) ' then
      sentence:=regexp_replace(sentence,'^(he|she) ',previous||' ');
    end if;
    previous:=case when cardinality(mentioned)=1 then mentioned[1] end;
    if right(sentence,1)='?' or sentence ~ '\m(if|maybe|perhaps|suppose|guess|suspect|rumor|might|would|could|imagines|wondered|tries|tried|attempts|wants|want|plan|intends|pretends|pretended|lies|lied|bluffs|bluffed|claims|claimed|believes|thought|dreamed)\M'
      or sentence ~ '\m(never|nobody|no one|neither|not|hasn''t|hadn''t|haven''t|couldn''t|didn''t|wasn''t|doesn''t|won''t|can''t)\M' then continue; end if;
    if op='chapter' and sentence ~ '\m(plays|played|listened to|heard)\M' and sentence !~ '\mheard (about|of|from|that)\M'
      and sentence ~ '\m(tiny cassette|microcassette|tiny tape)\M'
      and not exists(select from public.fp_beats where campaign_id=c and item='palm' and kind='hear') then
      raise exception 'This chapter needs a confirmed playback turn for the tiny cassette.'; end if;
    if sentence ~ '\mdonnie\M.{0,28}\m(answers|answered|responds|replies|replied|walks in|enters|shakes hands|joins the|sits at|picks up the phone)\M'
      and sentence !~ '\m(memory|flashback|recording|recorded|1982)\M' then
      raise exception 'Donnie is an archived voice. Keep the exchange in memory or on the recording.'; end if;
    if sentence ~ '\m(back|reverse|other side)\M.{0,26}\m(polaroid|airstrip photo)' and sentence ~ '\m(reads|shows|says|reveals|see|saw|printed|turns|displays)\M' then
      raise exception 'Use a public view of the evidence.'; end if;
    if op<>'chapter' then
      foreach actor in array array['klassic','boilon','taco'] loop
        name_pattern:=case when actor='klassic' then '(stay)?klassic' else actor end;
        if modes->>actor<>'here' and sentence ~ ('\m'||name_pattern||'\M (now |then )?(stands|sits|opens|hands|grabs|walks|nods|reaches|holds|puts|takes|enters|picks up|pulls|joins|arrives|returns|lays|places|turns|is here)\M') then
          if mine='gm' then raise exception 'Check the cast. % is offstage. Move the scene first.',initcap(actor); end if;
          raise exception 'Check who is present in the current scene.'; end if;
      end loop;
      if t.scene->>'place'='Sunrise Drive-In' and sentence ~ '\m(at the booth|at the gilded horn)\M.{0,32}\m(puts|sits|opens|hands|grabs|takes|lays|says)\M' then
        raise exception 'The scene is at the drive-in. Open the other location before continuing there.'; end if;
    end if;
    if sentence ~ '\m(heard|listened to|held|holds|first showed|played|plays|rewinds|hands over)\M.{0,24}\m(the|that|this|a) (cassette|tape)\M'
      and sentence !~ '\m(about|recorder|tiny|small|little|micro|video|vhs|black|in his ring|from the ring|from his ring)\M' then
      raise exception 'Which recording do you mean? Name it before describing what happened.'; end if;
    -- Longer, specific names take precedence over the ambiguous word "tape".
    for x,pat in select * from (values
      ('palm','((tiny|small|little|micro|ring|mini)[ -]?(cassette|tape)|cassette (hidden |tucked )?(in|from|inside) (his |the )?ring)'),
      ('insurance','((under[ -]seat |donnie''s |voice )?recorder)'),
      ('tape','(black (video)?(tape|cassette)|video[ -]?(tape|cassette)|vhs)'),
      ('tank','(tank photo(graph)?|photo(graph)? .{0,32}by the tank)'),
      ('polaroid','(polaroid|airstrip photo(graph)?)'),
      ('warning','(lipstick warning|dinner napkin)'),
      ('napkin','(cocktail napkin)'),
      ('ring','(ring)')
    ) p(id,pattern) where sentence ~ ('\m'||pattern||'\M') loop
      if move.kind in ('hear','give','show','tell') and op='narrate' and x<>move.item and
        ((move.kind='hear' and x in ('palm','insurance','tape') and sentence ~ '\m(plays?|played|rewinds?)\M') or
         (move.kind='give' and x<>'ring' and sentence ~ '\m(hands|gives|passes|gave|handed|passed)\M')) then
        raise exception 'The item in the narration differs from the evidence selected. Check both before saving.'; end if;
      if x='ring' and sentence ~ '\m(cassette|tape)\M' then continue; end if;
      select * into original from public.fp_beats where campaign_id=c and item=case when x='ring' then 'palm' else x end
        and kind='show' order by seq limit 1;
      if x='palm' and sentence ~ '\mdonnie(''s|s)? (voice|on the|on that|speaking|was on|is on)\M' and
          sentence !~ 'recorder' and not exists(select from public.fp_beats b where b.campaign_id=c
            and kind in ('fact','correct') and lower(detail) ~ 'donnie' and lower(detail) ~ '(tiny|micro|little|ring|small)'
            and not exists(select from public.fp_beats n where n.campaign_id=c and n.source_seq=b.seq and n.kind='correct')) then
        raise exception 'The voice needs a source. Leave its identity open or confirm it as a fact.'; end if;
      if x in ('palm','tape','insurance') and sentence ~ '\m(everyone|everybody|all of them|they all)\M.{0,30}\m(heard|listened to)\M' and
        exists(select from jsonb_array_elements_text(t.scene->'cast') person where not exists(
          select from public.fp_beats b where b.campaign_id=c and b.kind='hear' and b.item=x and person=any(b.audience))) then
        raise exception 'Check the listeners before saying everyone heard this recording.'; end if;
      foreach actor in array array['klassic','boilon','taco','tony','catalina','darla','slick','donnie'] loop
        name_pattern:=case when actor='klassic' then '(stay)?klassic' else actor end;
        if actor=mine then name_pattern:='('||name_pattern||'|i|i''ve|my)'; end if;
        if sentence !~ ('\m'||name_pattern||'\M') then continue; end if;
        if op='narrate' and x=move.item and (
          (move.who<>actor and ((move.kind='hear' and sentence ~ ('\m'||name_pattern||'\M (plays|played|rewinds)\M'))
            or (move.kind='give' and sentence ~ ('\m'||name_pattern||'\M (hands|gives|passes|gave|handed|passed)\M'))))
          or (move.kind='give' and not(actor=any(move.audience)) and sentence ~ ('\mto '||name_pattern||'\M'))
        ) then raise exception 'The people selected for this change differ from the narration.'; end if;
        if sentence ~ ('\m'||name_pattern||'\M (was (the )?|who |had |alone |first |originally |the |one (who |to )?)*(show(ed|s)?|reveal(ed|s)?|display(ed|s)?)\M') then
          if original.seq is null and x in ('palm','ring','tank','polaroid') then
            raise exception 'Use Show the room for the original reveal.'; end if;
          if original.seq is not null and original.who<>actor and
             (sentence ~ '\m(first|originally|alone|the one)\M' or not exists(
              select from public.fp_beats where campaign_id=c and kind='show' and item=x and who=actor)) then
            if mine='gm' then raise exception 'Check turn %. % made the first display.',original.seq,initcap(original.who); end if;
            raise exception 'Check who displayed this evidence.'; end if;
        end if;
        if sentence ~ ('\m'||name_pattern||'\M (had |has |have |already |just |personally |clearly |actually |also |himself |herself )*(heard|listened to|hears|listens to|recognized|recognised)\M') and
          sentence !~ '\m(heard|hears) (about|of|that|from)\M' and x in ('palm','tape','insurance') then
          if not exists(select from public.fp_beats where campaign_id=c and kind='hear' and item=x and actor=any(audience)
             and (sentence !~ '\m(before|at the first reveal|when .{0,20}first showed)\M' or seq<original.seq)) then
            if mine='gm' then raise exception 'No confirmed playback for % on this recording. %Record the listeners or describe a secondhand report.',
              initcap(actor),case when original.seq is not null then 'Turn '||original.seq||' records a display. ' else '' end; end if;
            raise exception 'How did your character hear this? Ask about it or check the source with the narrator.'; end if;
        end if;
        if sentence ~ ('\m'||name_pattern||'\M (had |has |already |personally )*(saw|watched|witnessed|seen)\M')
           and x in ('palm','polaroid','tank') and
           not exists(select from public.fp_beats where campaign_id=c and kind in ('show','give','find','locate') and item=x
             and (actor=any(audience) or actor=who) and (sentence !~ '\m(first|original)\M' or seq=original.seq)) then
          if mine='gm' and original.seq is not null then raise exception 'Check the witnesses at turn %. A later report is secondhand.',original.seq; end if;
          raise exception 'How did this character see it? Check the witness record first.'; end if;
        if sentence ~ ('\m'||name_pattern||'\M (now |still |already )?(holds|hold|is holding|am holding|carries|carry|has in hand|grips)\M')
          or sentence ~ ('\min '||name_pattern||'(''s)? (hand|hands|pocket|grip)\M') then
          if op='chapter' then
            if not exists(select from public.fp_beats where campaign_id=c and item=x and
              ((who=actor and kind in ('find','show','locate','give')) or (kind='give' and actor=any(audience))))
              and not (actor='boilon' and x in ('palm','tank','polaroid','ring')) then
              raise exception 'This chapter needs a source for possession of the evidence.'; end if;
          elsif public.fp_holder(c,x) is distinct from actor then
            raise exception 'Check who holds this item. A display or a report does not transfer it.'; end if;
        end if;
      end loop;
      if op<>'chapter' and sentence ~ '\m(plays|played|play|rewinds|rewind|presses play|puts on)\M' and x in ('palm','tape','insurance')
        and not exists(select from public.fp_beats where campaign_id=c and item=x and kind='hear'
          and (seq=t.revision or sentence ~ '\m(played|had played)\M')) then
        raise exception 'Record playback with a compatible device and listeners before describing it.'; end if;
      if op<>'chapter' and sentence ~ '\m(hands|passes|gives|gave|handed|passed)\M .{0,35}\m(tape|ring|cassette|photo(graph)?|napkin|polaroid|recorder|videocassette|warning)\M' and move.kind<>'give'
         and sentence !~ '\m(in (his|her|their|my) hands|hands (are|were))\M' then
        raise exception 'Record a handoff with this narration so the item follows its holder.'; end if;
    end loop;
  end loop;
end $$;

create or replace function public.fp_act(p_club uuid,p_revision int,p_request uuid,p_action jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  member_id uuid:=public.fp_member(p_club); prior public.fp_receipts%rowtype;
  t public.fp_tables%rowtype; mine text;
begin
  if member_id is null then raise exception 'This club does not have an open table.' using errcode='42501'; end if;
  if p_request is null or p_action is null or octet_length(p_action::text)>80000 then raise exception 'Invalid request.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('flamingo:'||p_club::text,0));
  if public.fp_member(p_club) is distinct from member_id then raise exception 'Membership changed.' using errcode='42501'; end if;
  select * into t from public.fp_tables where club_id=p_club for update;
  select * into prior from public.fp_receipts where campaign_id=t.campaign_id and actor=auth.uid() and request_id=p_request;
  if found then
    if prior.saved_action is not null and (prior.saved_action<>p_action or prior.revision-1 is distinct from p_revision)
      then raise exception 'This move has changed. Review it again.' using errcode='40001'; end if;
    return public.fp_view(p_club);
  end if;
  select part into mine from public.fp_seats where campaign_id=t.campaign_id and membership=member_id;
  -- The inner writer checks the revision and current seat. Any subsequent
  -- failure rolls back the entire transaction, including notices and score.
  perform public.fp_write_0031(p_club,p_revision,p_request,p_action);
  select * into t from public.fp_tables where club_id=p_club;
  perform public.fp_record(t,mine,p_action);
  perform public.fp_check_story(t,mine,p_action);
  update public.fp_receipts set saved_action=p_action where campaign_id=t.campaign_id and actor=auth.uid() and request_id=p_request;
  return public.fp_view(p_club);
end $$;

revoke all on function public.fp_contacts(public.fp_tables),public.fp_holder(uuid,text),public.fp_memory(uuid,text,int),
  public.fp_record(public.fp_tables,text,jsonb),public.fp_check_story(public.fp_tables,text,jsonb)
  from public,anon,authenticated;
revoke all on function public.fp_act(uuid,int,uuid,jsonb),public.fp_view(uuid,int),
  public.fp_npc_context(uuid,uuid,int,text),public.fp_story_sources(uuid,uuid,int,text,text) from public,anon;
grant execute on function public.fp_act(uuid,int,uuid,jsonb),public.fp_view(uuid,int),
  public.fp_npc_context(uuid,uuid,int,text),public.fp_story_sources(uuid,uuid,int,text,text) to authenticated;
