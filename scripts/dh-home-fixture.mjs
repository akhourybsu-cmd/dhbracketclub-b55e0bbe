// Isolated source data and peripheral hooks. Production Dashboard orchestration,
// Home queries, shared shell, progression, composer and dialogs remain real.
export async function installHomeFixture(page, { mesomon = false, pocket, homeBranding = false, includePocket = false } = {}) {
  const userId = pocket?.userId ?? (mesomon ? "11111111-1111-4111-8111-111111111111" : "member");
  const clubId = pocket?.clubId ?? (mesomon ? "22222222-2222-4222-8222-222222222222" : "club");
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue()
      : route.abort(),
  );
  await page.addInitScript(({ mesomon: withMesomon, pocket: pocketFixture, includePocket, clubId, userId }) => {
    const scenario =
      new URLSearchParams(location.search).get("scenario") || "full";
    const slugs =
      scenario === "empty"
        ? []
        : scenario === "limited"
          ? ["chat", "events"]
          : [
              "chat",
              "draft-arena",
              "daily-find",
              "nexus-defense",
              "portfolio-wars",
              "workout-competition",
              "events",
              "feed",
              "posts",
              "rune-delve",
            ];
    if ((withMesomon || includePocket) && ["full", "disabled"].includes(scenario)) slugs.push("mesomon");
    if (scenario === "disabled") slugs.push("media-lists", "nfl-pickem");
    if (pocketFixture?.riftwatch) slugs.push("riftwatch");
    if (pocketFixture?.deadAir && pocketFixture.deadAir !== "available") slugs.push("dead-air");
    if (pocketFixture?.installedSlugs) slugs.splice(0, slugs.length, ...pocketFixture.installedSlugs);
    const platformSlugs = pocketFixture && !slugs.includes("dead-air") ? [...slugs, "dead-air"] : slugs;
    const title = { mesomon: "Mesomon", riftwatch: "Riftwatch", "dead-air": "Dead Air" };
    const platformAssets = platformSlugs.map((slug, sort_order) => ({
      id: slug, slug, name: title[slug] ?? slug, sort_order,
      category: "games", placement_area: "games", icon_name: "BookOpen",
      short_description: slug === "dead-air" ? "Play the Camera Two opening in DH Pocket." : slug,
      requires_configuration: false, is_active: scenario !== "disabled" || slug !== "nfl-pickem",
    }));
    const installKey = "pocket-qa-assets:" + clubId;
    const installed = slugs.map((slug, sort_order) => ({
      id: slug, sort_order, club_id: clubId, asset_id: slug,
      enabled: scenario === "disabled"
        ? ["chat", "events", "feed", "posts", "media-lists", "nfl-pickem"].includes(slug)
        : slug !== "dead-air" || pocketFixture?.deadAir !== "disabled",
      visible_to_members: (scenario !== "disabled" || slug !== "media-lists") &&
        (slug !== "dead-air" || pocketFixture?.deadAir !== "hidden"),
      asset: platformAssets[sort_order],
    }));
    const metadataKey = "qa-member-metadata:" + userId;
    window.homeQa = {
      scenario,
      metadataKey,
      user: {
        id: userId,
        user_metadata: JSON.parse(sessionStorage.getItem(metadataKey)) ??
          { display_name: "Alex", dh_home_v2_other: { compact: true } },
      },
      failSave: false,
      queries: [],
      rpcs: [],
      writes: [],
      widgetsMounted: 0,
      failTables: [],
      failProgress: false,
      pocket: pocketFixture,
      platformAssets,
      installKey,
      assets: (pocketFixture && JSON.parse(sessionStorage.getItem(installKey))) || installed,
    };
  }, { mesomon, pocket, includePocket, clubId, userId });
  const stub = (path, body) =>
    page.route("**/" + path + "*", (route) =>
      route.fulfill({ contentType: "text/javascript", body }),
    );
  await stub(
    "src/contexts/AuthContext.tsx",
    `export const useAuth=()=>({user:window.homeQa.user,loading:false,signOut:async()=>{}});export const AuthProvider=({children})=>children;`,
  );
  await stub(
    "src/contexts/ClubContext.tsx",
    `const logo=${homeBranding ? `window.homeQa.scenario==='empty' ? null : window.homeQa.scenario==='broken-logo' ? 'data:image/png;base64,AA==' : '/pwa-icon-192.png'` : "null"};const club={id:${JSON.stringify(clubId)},name:'Dry My Horse',logo_url:logo,accent_color:'152 72% 46%'};export const useClub=()=>({club,loading:false,isClubAdmin:${Boolean(pocket?.admin)},isAppAdmin:false,isPlatformOwner:false});export const ClubProvider=({children})=>children;`,
  );
  // Dashboard and Pocket checks exercise the real visibility and refresh rules.
  if (!pocket && !homeBranding) await stub(
    "src/hooks/useClubAssets.ts",
    `import {NAV_ASSET_SLUGS} from '/src/types/assets.ts';const assets=window.homeQa.assets;const has=slug=>assets.some(a=>a.asset.slug===slug);const paths=list=>list.filter(p=>!NAV_ASSET_SLUGS[p]||has(NAV_ASSET_SLUGS[p]));export const useClubAssets=()=>({installedAssets:assets,allAssets:[],loading:false,isInstalled:has,isVisible:has,filterNavPaths:paths});`,
  );
  await stub(
    "src/hooks/usePwaInstall.ts",
    `export const usePwaInstall=()=>({canInstall:false,install:async()=>{}});`,
  );
  await stub(
    "src/hooks/useDraftSeasons.ts",
    `export const useCurrentSeason=()=>({season:null});export const useSeasonStandings=()=>({standings:[]});export const useSeasonEntries=()=>({entries:[]});export const getSeasonDraftTarget=()=>0;export const formatSeasonTitle=()=>'';`,
  );
  await stub(
    "src/hooks/useRealtimeSubscription.ts",
    `export const useRealtimeSubscription=()=>{};export const useActivityFeedUpdates=()=>{};export const useDraftListUpdates=()=>{};`,
  );
  await stub(
    "src/hooks/useNarrativeCampaigns.ts",
    `export const useNarrativeCampaigns=()=>({campaigns:[]});`,
  );
  await stub(
    "src/hooks/useCelebrations.ts",
    `export const useTodayCelebrations=()=>({today:[]});export const useUpcomingCelebrations=()=>({upcoming:[]});export const useCelebrationSettings=()=>({settings:{show_on_home:true}});`,
  );
  await stub(
    "src/hooks/useUnreadChannels.ts",
    `export const useUnreadChannels=()=>({unreadChannels:[],refresh:()=>{}});`,
  );
  await stub(
    "src/hooks/useOnboarding.ts",
    `export const useClubOnboarding=()=>({needsFirstTime:false});export const useNewFeatures=()=>({newFeatures:[]});`,
  );
  await stub(
    "src/components/home/HomeWidgetHub.tsx",
    `export const HomeWidgetHub=()=>{window.homeQa.widgetsMounted++;return 'Your app details';};`,
  );
  await stub(
    "src/components/home/MembersOnline.tsx",
    `export const MembersOnline=()=>null;`,
  );
  await stub(
    "src/components/onboarding/ClubOnboardingFlow.tsx",
    `export const ClubOnboardingFlow=()=>null;`,
  );
  await stub(
    "src/integrations/supabase/client.ts",
    `
    import {createNotificationBackend,notificationRow} from '/src/test/fixtures/notificationBackend.ts';
    ${mesomon ? "import {supabase as saves} from '/scripts/fixtures/mesomon-backend.ts';" : ""}
    import catalog from '/src/lib/feats/catalog.json?import';
    const qa=window.homeQa,now=Date.now(),date=new Date(now).toISOString();
    const inbox=createNotificationBackend([notificationRow(1),notificationRow(2),notificationRow(3)]);
    const goal={key:'drop_posts',title:'Make the Drop',category:'drop',unit:'count',value:19,target:20,tier:3,points:40,progress:14/15,tracked:true};
    const progress=qa.scenario==='empty'?{score:0,unlocked:0,club_rank:1,goals:[]}:{score:1240,unlocked:34,club_rank:2,goals:[goal,{...goal,key:'active_days',category:'club',title:'Club Regular',value:5,target:7,tier:2,progress:4/6,tracked:false}]};
    const drops=[{id:'drop',club_id:'club',user_id:'jordan',title:'Saturday plans, sorted.',note:'A great read to get the weekend going.',url:'https://example.com/read',find_date:date.slice(0,10),kind:'article',image_path:null,tags:[],reactions:[],comments:[],created_at:date,updated_at:date,profiles:{id:'jordan',display_name:'Jordan',avatar_url:null}}];
    function data(table,filters,single){
      if(table==='platform_assets')return qa.platformAssets.filter(asset=>asset.is_active);
      if(table==='club_installed_assets')return qa.assets.filter(row=>filters.some(f=>f.key==='club_id' && f.value===row.club_id));
      if(table==='narrative_campaigns')return qa.pocket?.flamingo ? [{id:'flamingo',slug:'flamingo-protocol-v1',title:'The Flamingo Protocol',status:'active',pitch:'Static campaign pitch'}] : [];
      if(qa.pocket?.flamingo && table==='club_ai_settings')return {ai_enabled:true};
      if(qa.pocket?.admin&&['club_ai_settings','club_celebration_settings'].includes(table))return null;
      if(table==='profiles')return {display_name:'Alex',avatar_url:null};
      if(table==='drafts')return qa.scenario==='resume'?[]:[{
        id:'draft',topic:'All-time movie villains',status:'in_progress',num_rounds:5,
        is_live:false,draft_format:'classic',clock_paused_at:null,current_pick_user_id:'stale',
        draft_participants:[{user_id:${JSON.stringify(userId)},pick_order:1},{user_id:'sam',pick_order:2}],
        draft_picks:[{count:0}],draft_skips:[{count:0}]
      }];
      if(table==='activity_feed')return [{id:'post-update',event_type:'post_created',target_type:'post',target_id:'post',created_at:date,profiles:{display_name:'Morgan'},metadata:{title:'Thursday night football: who are we taking?'}}];
      if(table==='events')return [{id:'event',title:'Sunday watch party',starts_at:new Date(now+3*86400000).toISOString()}];
      if(table==='daily_finds')return single?drops[0]:drops;
      if(table==='daily_find_comments')return [];
      if(table==='pw_portfolios')return {id:'portfolio',total_value:58250,valued_at:new Date(now-1800000).toISOString(),season:{starting_cash:50000,status:'active'}};
      if(table==='pw_daily_values')return [58250,57400,55100,54300,50900,51500,50000].map((value,n)=>({value,trading_date:'2026-10-'+(29-n)}));
      if(table==='nexus_core_profiles')return {endless_best:18};
      if(table==='workout_log_sessions')return {id:'session',title:'Push day'};
      if(['channels','messages','channel_read_states'].includes(table))return [];
      throw new Error('Unexpected source '+table);
    }
    function from(table){
      ${mesomon ? "if(table==='mesomon_save_slots')return saves.from(table);" : ""}
      if(table==='notifications')return inbox.from(table);
      if(table==='club_installed_assets' && qa.pocket){
        let club, pending;
        const builder={
          eq:(key,value)=>{if(key==='club_id')club=value;return builder;},
          select:()=>builder,order:()=>builder,single:()=>builder,
          insert:row=>{pending=row;return builder;},
          then:(resolve,reject)=>Promise.resolve().then(()=>{
            if(!pending)return {data:qa.assets.filter(row=>row.club_id===club),error:null};
            const asset=qa.platformAssets.find(asset=>asset.id===pending.asset_id);
            if(!qa.pocket.admin||!asset)return {data:null,error:{message:'Install forbidden'}};
            const record={...pending,id:asset.id,asset,sort_order:asset.sort_order};
            qa.writes.push(table);qa.assets.push(record);
            sessionStorage.setItem(qa.installKey,JSON.stringify(qa.assets));
            return {data:record,error:null};
          }).then(resolve,reject),
        };
        return builder;
      }
      const filters=[],request={table,filters};qa.queries.push(request);let single=false;
      const builder={select:columns=>{request.columns=columns;return builder;},eq:(key,value)=>{filters.push({key,value});return builder;},in:(key,value)=>{filters.push({key,value});return builder;},gte:()=>builder,lte:()=>builder,order:()=>builder,limit:()=>builder,abortSignal:()=>builder,is:()=>builder,contains:()=>builder,or:()=>builder,
        maybeSingle:()=>{single=true;return builder;},single:()=>{single=true;return builder;},
        insert:()=>{qa.writes.push(table);throw new Error('Unexpected write');},update:()=>{qa.writes.push(table);throw new Error('Unexpected write');},delete:()=>{qa.writes.push(table);throw new Error('Unexpected write');},
        then:(resolve,reject)=>Promise.resolve(qa.failTables.includes(table)?{data:null,error:{message:'Fixture source failed'}}:{data:data(table,filters,single),error:null,count:0}).then(resolve,reject)};
      return builder;
    }
    const auth={
      getUser:async()=>({data:{user:qa.user},error:null}),
      getSession:async()=>({data:{session:{user:qa.user}},error:null}),
      updateUser:async({data})=>{
        if(qa.failSave)return {data:{user:null},error:{message:'Profile unavailable'}};
        qa.user={...qa.user,user_metadata:{...qa.user.user_metadata,...data}};
        sessionStorage.setItem(qa.metadataKey,JSON.stringify(qa.user.user_metadata));
        qa.writes.push('auth.updateUser');
        return {data:{user:qa.user},error:null};
      },
    };
    export const supabase={from,auth,channel:inbox.channel,removeChannel:inbox.removeChannel,
      ${pocket?.flamingo ? "functions:{invoke:(name,args)=>window.flamingoNpc(name,args.body)}," : ""}
      ${pocket?.chainRattle || pocket?.tiltworks ? `functions:{invoke:async(name,{body})=>{
        if(name!=='arcade-run')throw Error('Unexpected arcade function '+name);
        const response=await fetch('/__qa/arcade-run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
        return response.ok ? {data:await response.json(),error:null} : {data:null,error:{context:response}};
      }},` : ''}
      rpc:async(name,args)=>{
      qa.rpcs.push({name,args});
      ${pocket?.flamingo ? "if(name.startsWith('fp_'))return window.flamingoRpc(name,args);" : ""}
      ${pocket?.tiltworks ? `if(name==='arcade_leaderboard'){
        const res=await fetch('/__qa/tilt-board',{method:'POST',body:JSON.stringify(args)});
        return await res.json();
      }` : ""}
      ${pocket?.chainRattle ? `if(name==='arcade_chain_collection'){
        const res=await fetch('/__qa/chain-collection',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(args)});
        return await res.json();
      }` : ""}
      ${mesomon ? "if(name.startsWith('mesomon_'))return saves.rpc(name,args);" : ""}
      if(name==='dh_home_progress')return qa.failProgress?{data:null,error:{message:'Progress offline'}}:{data:progress,error:null};
      if(name==='dh_feats_summary')return {data:{score:progress.score,unlocked:progress.unlocked},error:null};
      if(name==='dh_feats_board')return {data:{version:1,as_of:date,seen_at:date,pinned:['drop_posts'],score:1240,unlocked:34,catalog,progress:{drop_posts:19},unlocks:[{feat_key:'drop_posts',tier:1,points:10,target:1,earned_at:date,historical:true},{feat_key:'drop_posts',tier:2,points:20,target:5,earned_at:date,historical:true}],leaders:[],monthly_leaders:[],me:null,monthly_me:null,members:4},error:null};
      return {data:null,error:{message:'Unexpected RPC '+name}};
    }};
  `,
  );
}
