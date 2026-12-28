begin;
-- Append definitions. Earlier snapshots and unlock receipts are immutable.
insert into public.dh_feat_catalog
select * from jsonb_populate_recordset(null::public.dh_feat_catalog,$coverage$
[
  {"key":"showdown_afterimage_placed","category":"showdown","title":"A Place for Everything","description":"Put objects back in their correct spots in Afterimage. Both players must finish the match.","thresholds":[1,25,100,400,1200],"points":[5,10,15,25,40],"kind":"volume","unit":"count","sort_order":89},
  {"key":"showdown_afterimage_perfect","category":"showdown","title":"Picture Perfect","description":"Restore every object in an Afterimage scene. Each perfect scene in a completed match counts once.","thresholds":[1,5,20,60,150],"points":[5,10,20,30,50],"kind":"mastery","unit":"count","sort_order":90},
  {"key":"showdown_afterimage_best","category":"showdown","title":"From Memory","description":"Reach this score in a single completed Afterimage match. Three perfect scenes earn 375.","thresholds":[150,225,275,325,375],"points":[5,10,15,25,40],"kind":"mastery","unit":"count","sort_order":91},
  {"key":"draft_lineups","category":"draft","title":"Every Slot Filled","description":"Fill every slot in a completed Lineup draft with at least three scored players.","thresholds":[1,3,10,25,50],"points":[5,10,15,25,40],"kind":"volume","unit":"count","sort_order":92},
  {"key":"draft_live_podiums","category":"draft","title":"Under the Lights","description":"Finish in the top three in a completed Live draft with at least four scored players.","thresholds":[1,3,8,15,30],"points":[5,10,20,30,50],"kind":"mastery","unit":"count","sort_order":93},
  {"key":"vacancy_growth","category":"vacancy","title":"Learn by Doing","description":"Spend level points on survivor skills or energy. Level points spent under earlier room keys still count.","thresholds":[1,5,15,30,60],"points":[5,10,15,25,40],"kind":"volume","unit":"count","sort_order":100},
  {"key":"vacancy_puzzles","category":"vacancy","title":"I’ve Got the Desk","description":"Finish front desk puzzles or reconnect the switchboard. Each solved board counts once.","thresholds":[1,15,60,180,400],"points":[5,10,15,25,40],"kind":"volume","unit":"count","sort_order":101},
  {"key":"vacancy_crates","category":"vacancy","title":"Stock the Motel","description":"Donate crates from your pack to the motel at a Town counter.","thresholds":[1,5,20,50,120],"points":[5,10,15,25,40],"kind":"volume","unit":"count","sort_order":102},
  {"key":"vacancy_routes","category":"vacancy","title":"Clear a Path","description":"Solve route puzzles for a raid or the motel watch. Your help counts even if the crew loses.","thresholds":[1,3,10,25,50],"points":[5,10,15,25,40],"kind":"mastery","unit":"count","sort_order":103},
  {"key":"vacancy_lamp_row","category":"vacancy","title":"Leave a Light On","description":"Build a cabin on Lamp Row, then add a fireplace. Each milestone counts once across all your cabins.","thresholds":[1,2],"points":[5,15],"kind":"variety","unit":"count","sort_order":104},
  {"key":"vacancy_apprentices","category":"vacancy","title":"Pass It On","description":"Teach staff members a second trade after six successful duties each.","thresholds":[1,2,4,6],"points":[5,10,20,35],"kind":"mastery","unit":"count","sort_order":105},
  {"key":"landfall_builds","category":"landfall","title":"From the Ground Up","description":"Build or upgrade business tiers with direct orders. Starter sites, land purchases alone and queued orders are excluded.","thresholds":[1,5,20,60,120],"points":[5,10,15,25,40],"kind":"volume","unit":"count","sort_order":106},
  {"key":"landfall_industries","category":"landfall","title":"Mixed Use","description":"Build or upgrade different business types with direct orders, from orchards to builder yards.","thresholds":[2,3,4,5,6],"points":[5,10,15,25,40],"kind":"variety","unit":"count","sort_order":107},
  {"key":"landfall_reserves","category":"landfall","title":"On the Books","description":"Reserve operating tiers for five-close orders. Each tier committed counts once per reservation.","thresholds":[1,5,15,35,75],"points":[5,10,15,25,40],"kind":"volume","unit":"count","sort_order":108},
  {"key":"landfall_offices","category":"landfall","title":"Regional Footprint","description":"Open offices in different regions of the map. Reopening in the same region still counts once.","thresholds":[1,2,3,5,8],"points":[5,10,15,25,40],"kind":"mastery","unit":"count","sort_order":109},
  {"key":"call_sheet_games","category":"call_sheet","title":"Headset On","description":"Lock your own game plan and play to a final. Forfeits, caretaker plans and automatic locks are excluded.","thresholds":[1,5,15,35,75],"points":[5,10,15,25,40],"kind":"volume","unit":"count","sort_order":110},
  {"key":"call_sheet_wins","category":"call_sheet","title":"Game Ball","description":"Win games with a plan you locked yourself. Forfeits are excluded.","thresholds":[1,3,10,20,40],"points":[5,10,15,25,40],"kind":"mastery","unit":"count","sort_order":111},
  {"key":"call_sheet_score","category":"call_sheet","title":"Light Up the Board","description":"Reach this team score in one completed game with your own locked plan.","thresholds":[14,21,28,35,42],"points":[5,10,15,25,40],"kind":"mastery","unit":"count","sort_order":112},
  {"key":"call_sheet_playoffs","category":"call_sheet","title":"Win or Go Home","description":"Win a semifinal, final or championship decider with your own locked plan. Forfeits are excluded.","thresholds":[1,2,4,8,15],"points":[5,10,15,25,40],"kind":"mastery","unit":"count","sort_order":113},
  {"key":"riftwatch_kills","category":"riftwatch","title":"Clear Skies","description":"Destroy enemies across verified ranked flights.","thresholds":[10,100,500,2000,5000],"points":[5,10,15,25,40],"kind":"volume","unit":"count","sort_order":130},
  {"key":"riftwatch_wave","category":"riftwatch","title":"Through the Rift","description":"Reach a higher wave in a single verified ranked flight.","thresholds":[2,5,8,12,20],"points":[5,10,15,25,40],"kind":"mastery","unit":"count","sort_order":131},
  {"key":"riftwatch_score","category":"riftwatch","title":"Flight Record","description":"Set a personal high score in ranked play. Your best verified flight counts.","thresholds":[500,3000,10000,25000,50000],"points":[5,10,15,25,40],"kind":"mastery","unit":"count","sort_order":132},
  {"key":"bellwake_minutes","category":"bellwake","title":"Keep the Wick Lit","description":"Survival time adds up across finished Daily Watches, even when you fall before dawn.","thresholds":[1,10,60,180,600],"points":[5,10,15,25,40],"kind":"volume","unit":"minutes","sort_order":133},
  {"key":"bellwake_level","category":"bellwake","title":"Bellglass in Hand","description":"Raise your keeper’s level in one Daily Watch. Finish the watch to record it.","thresholds":[3,6,10,14,16],"points":[5,10,15,25,40],"kind":"mastery","unit":"count","sort_order":134},
  {"key":"bellwake_dawns","category":"bellwake","title":"First Light","description":"Survive until dawn on different Daily Watches. Each Eastern start date counts once.","thresholds":[1,3,7,15,30],"points":[5,10,15,25,40],"kind":"mastery","unit":"count","sort_order":135},
  {"key":"chain_rattle_baskets","category":"chain_rattle","title":"Rattle the Chains","description":"Sink baskets across verified Daily rounds. Repeat runs count.","thresholds":[1,12,50,150,500],"points":[5,10,15,25,40],"kind":"volume","unit":"count","sort_order":136},
  {"key":"chain_rattle_aces","category":"chain_rattle","title":"Straight from the Tee","description":"Ace a hole in one throw. Every ace in a verified Daily round counts.","thresholds":[1,3,10,25,75],"points":[5,10,15,25,40],"kind":"mastery","unit":"count","sort_order":137},
  {"key":"chain_rattle_days","category":"chain_rattle","title":"Morning Tee","description":"Sink at least one basket on different Daily courses. Each Eastern course date counts once.","thresholds":[2,5,14,30,90],"points":[5,10,15,25,40],"kind":"volume","unit":"count","sort_order":138},
  {"key":"vaultbound_levels","category":"lockbox","title":"Into the Vaults","description":"Open different Adventure vaults. Replaying the same level in another club counts only once.","thresholds":[1,5,15,30,60],"points":[5,10,15,25,40],"kind":"volume","unit":"count","sort_order":139},
  {"key":"vaultbound_three_star","category":"lockbox","title":"A Perfect Turn","description":"Earn three stars on different Adventure levels. Replay a vault to improve your best result.","thresholds":[1,5,15,30,60],"points":[5,10,15,25,40],"kind":"mastery","unit":"count","sort_order":140},
  {"key":"vaultbound_daily","category":"lockbox","title":"Daily Treasure","description":"Open Daily vaults on different days. Your highest total in one club counts.","thresholds":[1,5,14,30,90],"points":[5,10,15,25,40],"kind":"volume","unit":"count","sort_order":141},
  {"key":"everlist_titles","category":"everlist","title":"On the Shelf","description":"Rate different titles on Everlist. A title counts once, even if you edit its score or rate it in another club.","thresholds":[1,10,40,100,300],"points":[5,10,15,25,40],"kind":"volume","unit":"count","sort_order":170},
  {"key":"everlist_reviews","category":"everlist","title":"In Your Own Words","description":"Write reviews of different titles. Each needs 40 characters excluding spaces. Repeated text counts once.","thresholds":[1,5,15,40,100],"points":[5,10,15,25,40],"kind":"volume","unit":"count","sort_order":171},
  {"key":"everlist_shelves","category":"everlist","title":"Mixed Media","description":"Build lists of at least five different titles. Each Everlist category counts once.","thresholds":[2,4,6,8],"points":[5,10,20,35],"kind":"variety","unit":"count","sort_order":172},
  {"key":"chat_days","category":"chat","title":"Regular at the Table","description":"Post in a general or event channel on different UTC days. Counting starts when Chat Feats launch.","thresholds":[1,7,30,90,180],"points":[5,10,15,25,40],"kind":"volume","unit":"count","sort_order":173},
  {"key":"chat_appreciated_days","category":"chat","title":"Struck a Chord","description":"Get a reaction from another member on a new general or event message. Each UTC day you posted counts once, even if the reactions come later.","thresholds":[1,5,15,40,100],"points":[5,10,15,25,40],"kind":"mastery","unit":"count","sort_order":174}
]
$coverage$::jsonb)
on conflict (key) do nothing;

update public.dh_feat_catalog
set thresholds=array[1,2,3,4,9], points=array[10,20,40,80,150],
    description='Permanently unlock different auxiliary weapons in Nexus Defense. All nine count. Modules are separate.'
where key='nexus_weapons' and thresholds=array[1,2,3,4]::numeric[] and points=array[10,20,40,80];

-- Preserve the previous collector's grants, financial high-water logic, Rune
-- progression, Deep Claim and all unrelated definitions. Fail closed if the
-- upstream source contract changed. Never refresh a game or settle an event.
do $extend$
declare
  def text:=pg_get_functiondef('public.dh_feat_metrics(uuid)'::regprocedure);
  first_pos int;
  last_pos int;
  draft_day text:=$day$select (r.created_at at time zone 'UTC')::date from draft_results r join drafts dr on dr.id=r.draft_id where r.user_id=uid and dr.status='completed' and (select count(*) from draft_results o where o.draft_id=r.draft_id)>=3 union$day$;
  old_arms text:=$arms$x in ('orbit','arc','rail','mortar')$arms$;
  explorer text:=$features$  select jsonb_build_object('active_days',count(distinct d),'feature_explorer',features) into piece from ($features$;
  uid uuid;
  metrics jsonb;
begin
  if position('dh_feat_competition_metrics(uid)' in def)>0 then return; end if;
  first_pos:=strpos(def,'  with qualified as ('||chr(10)||'    select r.*,(select count(*) from draft_results');
  last_pos:=strpos(def,$anchor$  select jsonb_build_object('nexus_waves'$anchor$);
  if first_pos=0 or last_pos<=first_pos or strpos(def,draft_day)=0 or strpos(def,old_arms)=0
    or strpos(def,explorer)=0 or strpos(def,$anchor$dh_feat_number(m->>'locks_created')$anchor$)=0 then
    raise exception 'Review the DH Score collection and activity day anchors before installing';
  end if;
  def:=overlay(def placing '' from first_pos for last_pos-first_pos);
  first_pos:=strpos(def,'  piece:=public.showdown_member_metrics(uid,');
  if first_pos=0 or strpos(def,'  piece:=public.cipher_feat_metrics_v1(uid,')<=first_pos then
    raise exception 'Expected the existing Showdown and Cipher collectors';
  end if;
  last_pos:=strpos(def,'  piece:=public.cipher_feat_metrics_v1(uid,');
  last_pos:=last_pos+strpos(substr(def,last_pos),'  m:=m||piece;')-1;
  if substr(def,last_pos,length('  m:=m||piece;'))<>'  m:=m||piece;' then
    raise exception 'Missing end of Cipher collector';
  end if;
  def:=overlay(def placing $collect$
  m:=m||public.dh_feat_competition_metrics(uid)||public.dh_feat_world_metrics(uid)
      ||public.dh_feat_arcade_metrics(uid)||public.dh_feat_social_metrics(uid);
$collect$ from first_pos for last_pos-first_pos+length('  m:=m||piece;'));
  def:=replace(def,old_arms,$arms$x in ('orbit','arc','rail','mortar','laser','venom','flak','repulsor','finisher')$arms$);
  def:=replace(def,draft_day,$days$
    select (f.finished_at at time zone 'UTC')::date from public.dh_feat_draft_finishes(uid) f where f.players>=3 union
    select public.dh_feat_world_days(uid) union
    select public.dh_feat_arcade_days(uid) union
    select public.dh_feat_social_days(uid) union$days$);
  def:=replace(def,$a$dh_feat_number(m->>'locks_created')$a$,
    $a$dh_feat_number(m->>'locks_created'),dh_feat_number(m->>'vaultbound_levels'),dh_feat_number(m->>'vaultbound_daily')$a$);
  def:=replace(def,explorer,$areas$
  -- One count for a feature regardless of the number of qualifying feats.
  features:=features+(select count(distinct c.category) from public.dh_feat_catalog c
    where c.category in ('call_sheet','vacancy','landfall','bellwake','chain_rattle','riftwatch','chat','everlist')
      and public.dh_feat_number(m->>c.key)>0);
$areas$||explorer);
  execute def;

  -- Credit prior evidence exactly once. Never include these awards in a
  -- monthly race, change their original value, advance seen_at or edit pins.
  for uid in select id from public.profiles where public.dh_public_member(id) order by id loop
    metrics:=public.dh_feat_metrics(uid);
    insert into public.dh_feat_accounts(user_id) values(uid) on conflict do nothing;
    with affected as (
      insert into public.dh_feat_progress(user_id,feat_key,value)
      select uid,c.key,public.dh_feat_number(metrics->>c.key)
      from public.dh_feat_catalog c
      where (c.category in ('call_sheet','vacancy','landfall','bellwake','chain_rattle','riftwatch','chat','everlist','showdown','draft')
        or c.key in ('active_days','feature_explorer','nexus_weapons','vaultbound_levels','vaultbound_three_star','vaultbound_daily'))
        and public.dh_feat_number(metrics->>c.key)>0
      on conflict(user_id,feat_key) do update set value=greatest(dh_feat_progress.value,excluded.value)
      returning user_id,feat_key,value
    )
    insert into public.dh_feat_unlocks(user_id,feat_key,tier,points,target,historical)
    select a.user_id,c.key,t.ordinality,c.points[t.ordinality],t.target,true
    from affected a join public.dh_feat_catalog c on c.key=a.feat_key
    cross join lateral unnest(c.thresholds) with ordinality t(target,ordinality)
    where a.value>=t.target on conflict do nothing;
  end loop;
end $extend$;
commit;
