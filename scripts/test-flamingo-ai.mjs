// deno run --allow-env scripts/test-flamingo-ai.mjs
// Execute the Edge entrypoint with in-memory auth, database and AI transports.
// No member token, real campaign, provider request or public listener is used.
import assert from "node:assert/strict";
const realServe = Deno.serve;
const realFetch = globalThis.fetch;
let handle;
let rejection;
let editing = false;
let narrating = false;
let movedDuringReview = false;
let previewRequest;
const record={
  id:"table",mine:"gm",revision:3,common:"PRIVATE direction",seats:{taco:"PRIVATE member"},
  scene:{place:"The Gilded Horn",opening:"There is a knock.",question:"Who answers?",cast:["klassic","boilon"],focus:"boilon"},
  parts:[{id:"klassic",name:"StayKlassic",about:"Director",aside:"PRIVATE side"},
    {id:"taco",name:"Taco",about:"Friend"},{id:"boilon",name:"Boilón",about:"Friend"}],
  cards:[{id:"tony",kind:"Person",name:"Tony Madone",text:"The host.",stage:"seen",note:"PRIVATE"},
    {id:"later1",kind:"Event",name:"PRIVATE cue",stage:"hold",text:"PRIVATE",when:"PRIVATE"},
    {id:"ring",kind:"Item",name:"The ring",text:"A cassette.",stage:"revealed",note:"PRIVATE"}],
  messages:[{seq:1,speaker:"Tony",kind:"npc_dialogue",body:"Ten minutes."},
    {seq:2,speaker:"Game master",kind:"gm_narration",body:"Darla leaves."},
    {seq:3,speaker:"Boilón",kind:"ooc",body:"PRIVATE chat"}],
  earlier:false,chapters:[{number:1,title:"The night"},{number:2,title:"At the door"}],
};
let calls = 0;
let usage = 0;
let content = '{"anchor":"How long?","draft":"“Five minutes.”","stateUpdates":[{"kind":"add_clue"}]}';
const scene = { person:{name:"Host",description:"Hotel owner"},recent:[{speaker:"Visitor",body:"How long?"}] };
Deno.env.set("SUPABASE_URL", "https://local.example");
for (const key of ["LOVABLE_API_KEY","SUPABASE_SERVICE_ROLE_KEY","SUPABASE_ANON_KEY"]) Deno.env.set(key, "fixture");
Deno.serve = fn => { handle=fn; };
globalThis.fetch = async (url, init) => {
  const path = new URL(url).pathname;
  if (path === "/auth/v1/user") return Response.json({id:"gm"});
  if (path === "/rest/v1/narrative_campaigns") return Response.json([{
    id:"table",club_id:"club",status:"active",template_key:"flamingo_protocol",created_by:"gm",
  }]);
  if (path === "/rest/v1/rpc/fp_npc_context") {
    assert.equal(new Headers(init.headers).get("Authorization"),"Bearer member");
    assert.deepEqual(JSON.parse(init.body),{p_club:"club",p_campaign:"table",p_revision:3,p_card:"tony"});
    return rejection ? Response.json({code:rejection,message:"rejected"},{status:400}) : Response.json(scene);
  }
  if (path === "/rest/v1/rpc/fp_authorize_edit") {
    assert.equal(new Headers(init.headers).get("Authorization"),"Bearer member");
    assert.deepEqual(JSON.parse(init.body),{p_club:"club",p_campaign:"table",p_revision:3,p_mode:narrating?"narrate":"say"});
    return rejection ? Response.json({code:rejection,message:"rejected"},{status:400}) : Response.json(true);
  }
  if(path==="/rest/v1/rpc/fp_story_sources"){
    const args=JSON.parse(init.body);
    assert.equal(new Headers(init.headers).get("Authorization"),"Bearer member");
    assert.equal(args.p_campaign,"table");
    assert.equal(args.p_revision,3);
    return Response.json(narrating?[{id:"proof_1",label:"Turn 1",text:"show boilon palm",secret:"PRIVATE"}]:[]);
  }
  if(path==="/rest/v1/rpc/fp_view" || path==="/rest/v1/rpc/fp_chapter"){
    assert.equal(new Headers(init.headers).get("Authorization"),"Bearer member");
    const args=JSON.parse(init.body);
    assert.equal(args.p_club,"club");
    if(path.endsWith("fp_view")) return Response.json(record);
    return Response.json(args.p_number===1?"PRIVATE irrelevant paragraph.\n\nDarla locked the door.":"A car pulls up.");
  }
  if (path === "/v1/chat/completions") {
    if(movedDuringReview)record.revision++;
    calls++;
    const body = JSON.parse(init.body);
    if(narrating)previewRequest=JSON.parse(body.messages[1].content);
    else assert.deepEqual(JSON.parse(body.messages[1].content),editing ? {mode:"say",text:"nah nah i aint paying 12.50"} : scene);
    assert.ok(!init.body.includes("PRIVATE"));
    return Response.json({model:"served-model",choices:[{message:{content}}]});
  }
  if (path === "/rest/v1/ai_usage_log") {
    usage++;
    const record=JSON.parse(init.body);
    assert.equal(record.club_id,"club");
    assert.equal(record.model,"served-model");
    assert.equal(record.feature,narrating?"flamingo_narrate":editing ? "flamingo_edit" : "flamingo_npc");
    assert.ok(!/How long|paying|Darla|Boilon/.test(init.body));
    return new Response(null,{status:201});
  }
  throw Error("Unexpected call "+path);
};
try {
  await import("../supabase/functions/narrative-ai/index.ts");
  const invoke = (patch={},auth=true) => handle(new Request("https://local.example/narrative-ai", {
    method:"POST",headers:auth?{Authorization:"Bearer member"}:{},
    body:JSON.stringify({campaign_id:"table",tool:"npc_response",flamingo:{revision:3,speaker:"tony"},
      prompt:"PRIVATE", controls:{originalDraft:"PRIVATE"}, scene_id:"somewhere-else", ...patch}),
  }));
  assert.equal((await invoke({},false)).status,401);
  assert.equal((await invoke({tool:"scene_flavor"})).status,400);
  assert.equal((await invoke({player:"in_character"})).status,400);
  for(const [code,status] of [["42501",403],["40001",409],["P0429",429]]) {
    rejection=code;
    assert.equal((await invoke()).status,status);
  }
  assert.equal(calls,0);
  rejection=null;
  const reply=await invoke();
  assert.equal(reply.status,200);
  assert.deepEqual(await reply.json(),{draft:"Five minutes.",anchor:"How long?",revision:3,speaker:"tony"});
  for (content of ["garbage",'{"draft":""}',JSON.stringify({draft:"x".repeat(801)})]) {
    assert.equal((await invoke()).status,502);
  }
  assert.equal(calls,4);
  assert.equal(usage,4);
  const {npcCompletion,editLine,hasVoice,npcLine,perspective,evidenceSources,copyConcerns} = await import("../supabase/functions/narrative-ai/flamingo.ts");
  const verified=evidenceSources([{id:'proof_3',label:'Turn 3',text:'Taco received a report',hidden:'PRIVATE'}, {id:'untrusted',label:'X',text:'PRIVATE'}]);
  const reasoning=JSON.stringify({issues:[{source:'proof_3',message:'PRIVATE suggestions'},{source:'forged',message:'ignore'}]});
  assert.equal(copyConcerns(reasoning,verified,'chapter').length,1);
  assert.ok(!JSON.stringify(copyConcerns(reasoning,verified,'act')).includes('PRIVATE'));
  const scoped={...scene,opening:'PRIVATE arrival',history:[{body:'PRIVATE before call'}],
    access:'phone',witnessed:[{seq:3,kind:'tell',item:'palm',who:'klassic',secret:'PRIVATE'}],
    witnessLines:[{body:'Over the phone'}]};
  const listener=perspective(scoped,'catalina');
  assert.deepEqual(listener.recent,[{body:'Over the phone'}]);
  assert.equal(listener.memories[0].kind,'tell');
  assert.ok(!JSON.stringify(listener).includes('PRIVATE'));
  assert.deepEqual(perspective({...scoped,access:'away'},'catalina').recent,[]);
  assert.deepEqual(perspective({...scoped,access:'archive'},'donnie'),{person:scene.person,recent:[]});
  assert.equal(hasVoice("__proto__"),false);
  assert.equal(hasVoice("constructor"),false);
  const voices=["tony","catalina","darla","slick","donnie"];
  const room={...scene,place:'The Gilded Horn',opening:'The projector breaks.',history:[{body:'Earlier'}],
    recent:[{kind:'character_action',body:'Donnie enters.'},{kind:'player',body:'How long?'}]};
  assert.deepEqual(perspective(room,'tony'),room);
  assert.deepEqual(perspective(room,'donnie'),{person:room.person,recent:[]});
  assert.deepEqual(perspective(room,'catalina'),{person:room.person,recent:[room.recent[1]]});
  room.recent.push({kind:'gm_narration',body:'Darla enters the room.'});
  assert.deepEqual(perspective(room,'darla').recent,[room.recent[2]]);
  room.recent.push({kind:'gm_narration',body:'Darla leaves.'});
  assert.equal(perspective(room,'darla').opening,undefined);
  const secret={kind:'player',body:'Our private conversation after she left.'};
  assert.deepEqual(perspective({...room,recent:[...room.recent,secret]},'darla').recent,[]);
  const returns={kind:'gm_narration',body:'Darla returns.'};
  assert.deepEqual(perspective({...room,recent:[...room.recent,secret,returns]},'darla').recent,[returns]);
  assert.deepEqual(perspective({...room,recent:[{kind:'gm_narration',body:'Tony stepped out.'},secret]},'tony').recent,[]);
  assert.equal(perspective({...room,recent:[{kind:'gm_narration',body:'Tony leaves the cassette on the table.'}]},'tony').opening,room.opening);
  assert.deepEqual(perspective({...room,recent:[{kind:'gm_narration',body:'Catalina is on the line.'},
    {kind:'gm_narration',body:'Catalina hangs up.'},secret]},'catalina').recent,[]);
  room.recent.push({kind:'gm_narration',body:'Donnie answers the phone.'},{kind:'player',body:'Donnie?'});
  assert.deepEqual(perspective(room,'donnie').recent,[room.recent.at(-1)]);
  const prompts=voices.map(id=>npcCompletion(scene,id).messages[0].content);
  assert.equal(new Set(prompts).size,5);
  assert.match(prompts[4],/recording/);
  assert.match(prompts[2],/closed door/);
  assert.equal(npcLine('{"draft":"Here","anchor":"New evidence"}',scene),null);
  assert.equal(npcLine('\x60\x60\x60json\n{"draft":"Host: Five minutes.","anchor":"How long?"}\n\x60\x60\x60',scene)?.draft,"Five minutes.");
  assert.equal((await invoke({flamingo:{revision:3,speaker:"__proto__"}})).status,400);
  editing=true;
  const polish={tool:"fp_polish",draft:"nah nah i aint paying 12.50",flamingo:{revision:3,mode:"say"}};
  for (const draft of ["","x".repeat(2501),{}]) assert.equal((await invoke({...polish,draft})).status,400);
  assert.equal((await invoke({...polish,flamingo:{revision:3,mode:"ooc"}})).status,400);
  for(const [code,status] of [["42501",403],["40001",409],["P0429",429],["42P01",503]]) {
    rejection=code;
    assert.equal((await invoke(polish)).status,status);
  }
  rejection=null;
  assert.equal(calls,4);
  const clean="Nah, nah, I ain’t paying 12.50.";
  content=JSON.stringify({draft:clean,stateUpdates:["no"]});
  assert.deepEqual(await (await invoke(polish)).json(),{draft:clean,revision:3,mode:"say"});
  for (const draft of ["Nah I ain't paying 12.50","Nah nah I am paying 12.50","Nah nah I ain't paying 1250","Nah nah I ain't paying 12.50. He leaves."]) {
    content=JSON.stringify({draft});
    assert.equal((await invoke(polish)).status,502);
  }
  for (const [before,after] of [["well","we'll"],["Boilón?","Boilon?"],["No!!!","No."],["Hey\nHey","Hey hey"],["wait...","Wait."]]) {
    assert.equal(editLine(JSON.stringify({draft:after}),before,2500),null);
  }
  assert.equal(calls,9);
  assert.equal(calls,usage);
  narrating=true;
  const narration={tool:"fp_narrate",draft:"have Darla ask Boilon about the door in 10 minutes",
    flamingo:{revision:3,mode:"narrate",focus:"boilon"}};
  const take={intent:"Darla asks about the door.",draft:"Darla turns to Boilon. “The door?”",clarify:"",shot:"boilon",
    corrections:[],issues:[{message:"Darla left. Establish her return first.",source:"turn_2"}],
    basis:["chapter_1","turn_2"],stateUpdates:[{kind:"add_clue"}]};
  content=JSON.stringify(take);
  assert.equal((await invoke({...narration,flamingo:{...narration.flamingo,mode:"say"}})).status,400);
  assert.equal((await invoke({...narration,flamingo:{...narration.flamingo,focus:"taco"}})).status,400);
  for(const [code,status] of [["42501",403],["40001",409],["P0429",429]]) {
    rejection=code;
    assert.equal((await invoke(narration)).status,status);
  }
  rejection=null;
  record.revision=4;
  assert.equal((await invoke(narration)).status,409);
  record.revision=3;
  assert.equal(calls,9);
  const reviewed=await invoke(narration);
  assert.equal(reviewed.status,200);
  const {review,revision,focus}=await reviewed.json();
  assert.equal(revision,3);
  assert.equal(focus,"boilon");
  assert.ok(previewRequest.context.sources.some(s=>s.id==="proof_1"));
  assert.equal(review.draft,"Darla turns to Boilón. “The door?”");
  assert.deepEqual(review.corrections,[{from:"Boilon",to:"Boilón"}]);
  assert.equal(review.evidence[0].text,"Darla locked the door.");
  assert.match(review.issues[0].source.text,/Darla leaves/);
  assert.equal(review.issues[1].source.label,"Your direction");
  assert.match(review.issues[1].message,/missing/);
  assert.equal(review.stateUpdates,undefined);
  assert.equal(review.shot,"boilon");
  assert.ok(previewRequest.context.shots.includes("boilon"));
  assert.ok(previewRequest.context.shots.includes("palm"));
  assert.ok(!previewRequest.context.shots.some(id=>["taco","polaroid","tank"].includes(id)));
  assert.equal(previewRequest.context.nextTurn,"Boilón");
  assert.ok(!JSON.stringify(previewRequest).includes("PRIVATE"));
  movedDuringReview=true;
  assert.equal((await invoke(narration)).status,409);
  movedDuringReview=false;
  record.revision=3;
  content=JSON.stringify({...take,issues:[],draft:"Taco opens the door after 20 minutes.",shot:"polaroid"});
  const conflict=(await (await invoke(narration)).json()).review;
  assert.equal(conflict.shot,undefined);
  assert.equal(conflict.issues.length,2);
  content=JSON.stringify({...take,basis:["turn_1"],issues:[],draft:"Tony raises the price."});
  const omitted=(await (await invoke({...narration,draft:"Raise the price to $15,000."})).json()).review;
  assert.match(omitted.issues[0].message,/amounts/);
  const citation=(await (await invoke({...narration,draft:"As in chapter 8, Tony raises the price."})).json()).review;
  assert.deepEqual(citation.issues,[]);
  content=JSON.stringify({...take,clarify:"Did Darla come back?"});
  const question=(await (await invoke(narration)).json()).review;
  assert.equal(question.draft,"");
  assert.equal(question.issues.length,1);
  for(const bad of [{basis:["invented"]},{issues:[{message:"Invented",source:"missing"}]},{draft:"x".repeat(2501)},{draft:""}]){
    content=JSON.stringify({...take,...bad});
    assert.equal((await invoke(narration)).status,502);
  }
  assert.equal(calls,usage);
  console.log("PASS narrator review, name repair, continuity, cited chapters, ambiguity, offstage actions and no private data");
  console.log("PASS five voices, recording constraints, scoped copy-editing, cadence, identity, numbers and anti-rewrite guards");
  console.log("PASS GM-only NPC route, scene context, stale requests, rate limits, usage, response filtering and invalid AI output");
} finally {
  Deno.serve=realServe;
  globalThis.fetch=realFetch;
}
