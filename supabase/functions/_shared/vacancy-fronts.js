// Shared campaign rules. Only ColonyEngine.apply and its clock advance the save.
// The walk renderer has no authority over prices, presence, rewards or outcomes.
(()=>{
'use strict';
const W=globalThis.VacancyWorld, R=globalThis.VacancyRaids;
const E=()=>globalThis.ColonyEngine;
const day=s=>E().day(s.minute,s);
const requireThat=(condition,message)=>{if(!condition)throw Error(message);};
const keys=['food','wood','steel','cells'];
const crates={food:{food:3},water:{supplies:2},materials:{wood:3},parts:{steel:2}};
const errands={chop:{wood:3},scrap:{steel:2},gather:{food:3},haul:{supplies:2},wire:{cells:1}};
const labels={food:'food',wood:'timber',steel:'steel',cells:'cells',supplies:'supplies'};
const list=q=>Object.entries(q).filter(([,n])=>n).map(([k,n])=>n+' '+(n===1&&k==='cells'?'cell':n===1&&k==='supplies'?'supply':labels[k])).join(' · ');
const posts=[
 ['Archery wall','Dexterity','Pallet stand','Covered walk','Twin bow towers'],
 ['South gate','Strength','Bus barricade','Steel doors','Counterweight gate'],
 ['Relay tower','Intelligence','Wire alarm','Searchlight','Signal jammer'],
 ['Aid station','Composure','First aid cot','Field clinic','Trauma ward']
];
// Walkable ground inside each post, in the map's 960 × 640 coordinates.
const landings=[[141,240],[468,438],[811,211],[149,391]];
const factions=[
 ['Raiders','Carbon Copy','Pennyhook','bandit','Standing',[1,0,1],'The toll crews pass the same brass token from truck to truck. Take their load and they’ll follow its tracks.','Seize a truckload','Return a toll token','wood','steel','An axle chain and a crate of steel','Axle chain'],
 ['Sweepers','Yard 17','Switch House','machine','Signal',[2,1,2],'County machines still collect unclaimed property. The scanner on the nearest one is reading the doors of the motel.','Strip a salvage rig','Plant a false beacon','cells','steel','A working induction coil','Induction coil'],
 ['Stranded','Tally House','Warm Vault','strand','Standing',[2,0,3],'The visitors from orbit keep running out of power. Their exchange ships have gone quiet, but the collectors still fly.','Divert a power pod','Restore a landing light','steel','cells','A sealed prism battery','Prism battery'],
 ['Mutant beasts','Toll Deer','Whistlebacks','wild','Territory',[0,3,1],'Hoofprints stop where the asphalt begins. The herd has started using the underpass to come up behind the fences.','Take a salt cache','Clear a migration trail','wood','food','A weatherproof hide','Storm hide'],
 ['Bug hives','Candleglass','Blue Loom','hive','Disturbance',[3,2,0],'The comb hums when a generator starts. Last night the same note came back from inside the garage wall.','Cut the resin comb','Move a noise trap','food','cells','A sheet of amber comb','Amber comb'],
 ['The dead','Vale’s Breakers','Terminal Scrap','enclave','Noise',[1,3,0],'The dead still queue beside the scales at both junkyards. One loose car alarm can turn the whole line toward us.','Tow out the wrecks','Silence the yard','steel','wood','A box of ignition keys','Salvage keys']
].map(([name,a,b,group,meter,waves,hook,raid,ease,offer,yieldKey,loot,relic],id)=>({id,name,sites:[a,b],group,meter,waves,hook,raid,ease,offer,yieldKey,loot,relic}));
// Evidence is campaign history. Players can discover these in any order.
const evidence=[
 ['Toll book','The raiders kept our room numbers in a pocket ledger. Beside each one, a price in cans of fuel. Room 8 was scratched out. Cal slept there until he moved his cot to the garage. Who told them?'],
 ['Receipt paper','A strip of paper hung from the machine’s jaw. At 2:10 in the morning it had printed our guest count. Ruth checked the date. It was the first night we slept with the outside lights off.'],
 ['A borrowed voice','The ship called us in Bob’s voice. “One vacancy,” it said. A little cough. “One vacancy.” Bob quit smoking eleven years ago. We were listening to an old answering machine.'],
 ['The cattle grate','At ten past two the herd lifted its heads together. Our radio was off. We felt the pulse through the soles of our boots. The old phone line runs under that grate all the way to the motel.'],
 ['Night shift','A strand of comb had grown around a copper pair. Every time the wires clicked, the workers moved another egg toward the warmth. Both wires wore the green paint of the county emergency network.'],
 ['A call waiting','The dead had worn a path to the last pay phone in the breakers’ yard. We unscrewed the earpiece. A dial tone, a click, then the sound our key rack makes when Bob lays it flat.']
];
function chapter(f){
 const n=f.evidence?.length||0;
 if(n===6)return ['Leave a light on','Under the switchboard we found two wires twisted together. One took calls for help. The other sent out the room count. Cal cut the second one. At 2:10 we waited in the dark. The radio stayed quiet until half past, when a woman called from the ferry. “Is there room?” Bob looked at us. Ruth was already making up a bed.'];
 if(n>=3)return ['The night operator','Ruth drew a line from each place we marked back to the motel. The pencil stopped on the switchboard. “If we pull the plug,” Cal said, “who answers the next person who needs a bed?” We went looking for a way to keep the line open.'];
 return ['Room for one more','We put a light in the office window so people on the highway could find us. By the third night something else had found us too. Bob asked us to bring back one clue from each of the six territories.'];
}
const routes=[
 ['Six Bells Ferry','Inez needs lumber to replace the last rotten boards on the ferry ramp.',{wood:3},{food:5,supplies:2},'A truck can get down to the ferry again. Inez sends the first load back with our name on it.'],
 ['Union Market','Nell can exchange dry provisions for the steel her porters need to brace the roof.',{steel:2},{wood:5,food:3},'The new brace holds. The stalls under it open for the first time in a week.'],
 ['Mercy Hill','The gym is taking in families. Their cook ran short before the late sitting.',{food:4},{cells:2,supplies:3},'The cook sends back the empty pots. Inside each lid is a list of who ate.'],
 ['Mill Crossing','The flood jammed the mill sluice. Otis can restart the winch with two charged cells.',{cells:2},{steel:5,wood:4},'A knock comes over the radio. In the background, for the first time, we hear the saw.']
].map(([name,need,cost,pay,story],id)=>({id,name,need,cost,pay,story}));
const recruits=[
 ['Ruth Cole','The old pool holds heat after sundown. Give me one patch of dirt and I can plant a week early.'],
 ['Cal Reyes','If you pull the nails first, we can use those boards twice.'],
 ['Tess Ward','I brought a bag of seed. Where’s the sun in the morning?'],
 ['Nico Lane','I spent six winters at the scrap press. I know what’s worth carrying.'],
 ['Rae Orr','A clear channel and a pencil. That’s all I need.'],
 ['Dev Sato','Put me on the gate. I know the noise that hinge makes.'],
 ['Bea Fox','Keep the stove warm. Some of them won’t get home till late.'],
 ['Vera Ng','I can wire the pumps. I’ll need somebody to hold the torch.']
];
const jobs={
 farm:['Farm','+3 food per farmhand, one per farm'],timber:['Cut timber','+2 timber'],metal:['Sort salvage','+1 steel'],
 cook:['Run the kitchen','+1 operating supply'],guard:['Stand watch','+1 to every wave, up to two guards'],
 power:['Charge cells','+1 cell per generator'],idle:['Rest','No production']
};
const lots={
 farm:['Farm',{wood:3,steel:1},'One more farmhand can grow 3 food each night.'],
 power:['Generator',{wood:2,steel:3},'One worker can charge a cell each night.'],
 bastion:['Blockhouse',{wood:4,steel:3,cells:1},'+2 strength in every wave.'],
 mill:['Sawmill',{wood:4,steel:2},'Every woodcutter brings an extra timber each night.']
};
const buildings={
 lodge:['Bunkhouse','Beds for two more residents per level.'],
 garage:['Caravan','Build a handcart, then a truck and an armored convoy. Travel takes 180, 120 or 60 minutes.'],
 depot:['Storehouse','Each upgrade adds 20 storage per material.'],
 radio:['Radio room','Hear one additional lead per day.']
};
const level=f=>Math.min(5,1+Math.floor(f.progress/3));
const cap=f=>30+(f.build.depot-1)*20;
const beds=f=>2+2*f.build.lodge;
const count=(f,type)=>f.plots.filter(p=>p===type).length;
const workers=(f,job)=>f.npcs.filter(n=>n.job===job).length;
const hands=(f,job)=>({farm:count(f,'farm'),power:count(f,'power'),guard:2,cook:2})[job]??8;
const roomFor=(s,cost)=>Object.entries(cost).every(([k,v])=>Number.isSafeInteger(v)&&v>=0&&s.fronts.stock[k]>=v);
const fits=(f,items)=>Object.entries(items).every(([key,n])=>key==='supplies'||f.stock[key]+n<=cap(f));
const ready=(s,p)=>p?.condition==='Ready'&&!R.busy(s,p.id)&&!Object.values(s.runs).some(r=>r.crew.some(c=>c.playerId===p.id)||r.assistants.includes(p.id));
const onWatch=(s,p)=>s.fronts?.attack?.crew.some(row=>row.key===p?.keyNo)||false;
function report(s,head,text){
 const f=s.fronts;
 f.log.unshift({head,text,minute:s.minute,season:s.colony.settlement});
 f.log.length=Math.min(42,f.log.length);
}
function init(s,previous){
 const f=s.fronts={
  version:1,serial:previous?previous.serial+1:0,season:s.colony.settlement,
  stock:{food:8,wood:9,steel:6,cells:2},build:{lodge:1,garage:0,depot:1,radio:1},
  plots:['farm','','','',''],posts:[1,1,1,1],progress:0,
  npcs:recruits.slice(0,2).map(([name],i)=>({name,job:i?'timber':'farm'})),
  scores:[0,0,0,0,0,0],known:previous?.known?.slice()||[0,6],evidence:previous?.evidence?.slice()||[],explored:[],heard:0,
  film:previous?(previous.film||{}):{opened:s.minute},
  trip:null,partners:[0,0,0,0],sent:[],attack:null,last:null,missed:0,
  log:previous?.log.slice(0,35)||[],wins:previous?.wins||0,falls:previous?.falls||0,
  badges:previous?.badges?.slice()||[],history:previous?.history?.slice(0,8)||[]
 };
 if(previous)report(s,'A new stretch of road','The people carried their packs. The fence, the wagon and every board we nailed down stayed behind. Ruth has started planting again.');
 else report(s,'The first night','Bob puts the key rack on its side. One hook for each person, a strip of tape for the job they’ll do. Ruth takes the garden. Cal takes the saw. There are six different sets of tracks outside the gate.');
 return f;
}
function earn(s,q){
 const f=s.fronts,out={};
 for(const [k,n] of Object.entries(q)){
  if(k==='supplies'){s.colony.supplies+=n;out[k]=n;continue;}
  const amount=Math.min(n,Math.max(0,cap(f)-f.stock[k]));
  f.stock[k]+=amount;if(amount)out[k]=amount;
 }
 return list(out)||'Storage full';
}
function pay(s,q){
 requireThat(roomFor(s,q),'The stockpile changed. Need '+list(q)+'.');
 for(const [k,v] of Object.entries(q))s.fronts.stock[k]-=v;
}
function activity(s,p,key,n=1){
 const stats=p.frontWork??={}; stats[key]=(stats[key]||0)+n;
 p.lastActive=day(s);
}
function labor(s,p,n){
 requireThat(ready(s,p)&&!onWatch(s,p),'Finish duty before taking another assignment.');
 requireThat(p.energy>=n,'Need '+n+' energy. Refill at noon or midnight.');
 p.energy-=n;
}
function yields(f){
 const gain={food:3*workers(f,'farm'),wood:(2+count(f,'mill'))*workers(f,'timber'),steel:workers(f,'metal'),cells:workers(f,'power'),supplies:workers(f,'cook')};
 const due=f.npcs.length,short=Math.max(0,due-gain.food-f.stock.food);
 return {gain,due,net:gain.food-due,short};
}
function midnight(s){
 const f=s.fronts;if(!f||s.colony.displaced)return;
 const {gain,due,short}=yields(f);
 const stock=f.stock;
 const food=stock.food+gain.food;
 stock.food=Math.min(cap(f),Math.max(0,food-due));
 const other=earn(s,{...gain,food:0});
 f.serial++;f.heard=0; f.sent=[]; f.missed=short?f.missed+1:0;
 let note='Grew '+gain.food+' food. Fed '+(due-short)+' of '+due+'. '+(other==='Storage full'?'':other+'. ');
 if(short){
  // Assign replacements before another missed meal. Never erase an offline club by starving NPCs.
  if(f.missed>=2&&f.npcs.length>1){
   let i=f.npcs.findLastIndex(n=>n.job!=='farm');
   const [n]=f.npcs.splice(i>=0?i:f.npcs.length-1,1);
   note+=n.name+' left to find food. ';f.missed=0;
  }else note+=f.npcs.length>1?'Another short night will cost us a resident. ':'Our last resident stayed. There is still time to plant. ';
 }
 report(s,short?'Empty plates':'Night shift',note.trim());
}
function reveal(s,id){
 const f=s.fronts;if(f.known.includes(id)||id<0||id>=12)return;
 f.known.push(id);
 const g=factions[Math.floor(id/2)];
 report(s,'New road · '+g.sites[id%2],g.hook);
}
function lead(s,m,result,tokens){
 const f=s.fronts;if(!f||s.colony.displaced||['Closed','Failure'].includes(result.outcome))return;
 const known=f.known.length;
 if(m.faction||['pantry','garden','depot'].includes(m.id)||m.tier>=2)f.serial++;
 if(m.faction){
  const group=m.faction.split('-')[0],who=factions.find(x=>x.group===(group==='mutant'?'wild':group));
  if(who){
   const id=who.id*2;
   reveal(s,f.known.includes(id)?id+1:id);
   if((!f.attack||f.attack.who!==who.id)&&f.scores[who.id]<3){
    f.scores[who.id]++;
    tokens.push(who.name+' · relations +1');
    report(s,'Word reached '+who.name,m.name+' changed how we’re treated on the road. Relations improved by 1.');
   }
  }
 }
 const goods=m.tier>=2?{steel:1}:m.id==='pantry'?{food:1}:m.id==='garden'?{wood:1}:null;
 if(goods)tokens.push('Motel yard · '+earn(s,goods));
 if(m.id==='depot')reveal(s,2);
 for(const id of f.known.slice(known))tokens.push('New road · '+factions[id>>1].sites[id%2]);
}
// All construction consumes a complete personal energy bar in a single transaction.
function blueprint(f,kind,i){
 if(kind==='lot'){
  const [id,type]=i.split('-');
  if(!/^[1-4]$/.test(id)||!Object.hasOwn(lots,type)||i!==id+'-'+type||f.plots[+id])return;
  if((type==='bastion'||type==='mill')&&f.plots.includes(type))return;
  const [name,cost,desc]=lots[type];return {name,cost,desc,lv:1,place:'plot'+id};
 }
 const post=kind==='post';
 if(post?!/^[0-3]$/.test(i):kind!=='build'||!Object.hasOwn(buildings,i))return;
 const next=(post?f.posts[+i]:f.build[i])+1;if(next>3)return;
 const cost=next===1?{wood:4,steel:2}:next===2?{wood:5,steel:3}:{wood:7,steel:5,cells:2};
 const name=post?posts[i][next+1]:i==='garage'?['Handcart','Freight truck','Armored convoy'][next-1]:buildings[i][0]+' '+next;
 return {name,cost,desc:post?'+2 points when staffed.':buildings[i][1],lv:next===3?3:1,place:post?'post'+i:i};
}
function newAttack(s,who,caller){
 const f=s.fronts,g=factions[who];
 const heads=s.survivors.filter(p=>p.condition==='Ready'&&(p===caller||s.minute-(p.lastVisit??s.minute)<3*1440)).length;
 // One person cannot staff two stations. Keep construction valuable at every roster size.
 const size=Math.max(1,Math.min(4,heads));
 const target=[0,9,16,17,19][size]+Math.floor((level(f)-1)/2)+Number(who===1||who===4);
 f.attack={who,id:f.serial+1,at:s.minute+360,wave:0,crew:[],lines:[],breaches:0,boost:false,target};
 report(s,g.name+' inbound','The south road is moving. First contact in six hours. Take a post. Two breaches and we abandon the motel.');
}
function defense(s,proposed,offset=0){
 const f=s.fronts,a=f?.attack;if(!a)return null;
 const g=factions[a.who],post=g.waves[a.wave+offset];
 const crew=proposed?[...a.crew.filter(r=>r.key!==proposed.key),proposed]:a.crew;
 const active=crew.filter(r=>s.survivors.some(p=>p.keyNo===r.key&&ready(s,p)));
 const guards=workers(f,'guard'),blocks=count(f,'bastion')*2;
 const legacy=Math.max(0,(s.colony.town.levels.perimeter||1)-1)+Number(!!s.colony.town.fixtures.bell);
 const signal=active.length&&f.evidence?.length===6?2:0;
 const base=guards+blocks+signal+(active.length?legacy:0)+(a.boost&&!offset?4:0);
 const station=posts.map((v,i)=>{
  const values=active.filter(r=>r.post===i).map(r=>r.rank).sort((l,r)=>r-l);
  return values.length?values[0]+2*(values.length-1)+2*(f.posts[i]-1)+(i===post?4:0):0;
 });
 const power=station.reduce((n,v)=>n+v,base),target=a.target+(a.wave+offset)*2;
 return {post,station,guards,signal,base,power,target,held:active.length>0&&power>=target,active};
}
function pledge(p,post){
 return {key:p.keyNo,name:p.name,post,rank:4*p.stats[posts[post][1]]};
}
function lose(s,record,cause){
 const f=s.fronts,c=s.colony;
 if(!f||f.over)return;
 f.over=cause;f.falls++;f.trip=null;f.attack=null;f.serial++;
 f.history.unshift({season:c.settlement,cause,wins:f.wins,minute:s.minute});
 f.history.length=Math.min(8,f.history.length);
 f.stock={food:0,wood:0,steel:0,cells:0};
 report(s,'The base fell',cause+'. The last truck out carried people and the register. We need another place to start.');
 if(!c.displaced){
  c.shelter=0;c.displaced=true;R.cancel(s,record);
  // The engine releases pending departures before clearing the shared supply balance.
  record(s,'resettle','The gate gave way','Displaced',f.log[0].text,['Base lost','Personal packs saved'],'Two breaches. Find a new foothold at the motel office.');
 }
}
function tick(s,record){
 const f=s.fronts;if(!f||s.colony.displaced)return;
 if(f.trip&&f.trip.at<=s.minute){
  const r=routes[f.trip.id],gross=earn(s,f.trip.pay);
  if(!f.partners[r.id])(f.film??={})['trip'+r.id]??=s.minute;
  f.partners[r.id]++;
  const driver=s.survivors.find(p=>p.keyNo===f.trip.key);
  if(driver)activity(s,driver,'trades');
  report(s,r.name+' delivered',r.story+' Received '+gross+'.');f.trip=null;f.serial++;
 }
 const a=f.attack;if(!a||a.at>s.minute)return;
 const d=defense(s),g=factions[a.who];
 const line={post:d.post,power:d.power,target:d.target,held:d.held,names:d.active.map(r=>r.name)};
 a.lines.push(line);
 if(!d.held)a.breaches++;
 report(s,(d.held?'Held':'Breach')+' · '+posts[d.post][0],g.name+' · Wave '+(a.wave+1)+' · '+d.power+' against '+d.target+'. '+(line.names.join(', ')||'No defenders')+'.');
 for(const row of d.active)activity(s,s.survivors.find(p=>p.keyNo===row.key),'waves');
 f.serial++;
 if(++a.wave===3||a.breaches>=2){
  const won=a.breaches<2;
  f.last={...a,won,ended:s.minute};
  if(!won){lose(s,record,g.name+' broke through twice');return;}
  const receipt=earn(s,{steel:5,cells:3,wood:5,food:4,supplies:6});
  f.wins++;f.attack=null;f.progress+=2;f.scores[g.id]=0;
  if(!f.badges.includes(g.id)){
   f.badges.push(g.id);
   (f.film??={})['win'+g.id]=s.minute;
  }
  for(const row of d.active)activity(s,s.survivors.find(p=>p.keyNo===row.key),'holds');
  report(s,'Motel held · '+g.name,g.loot+' hangs over the gate. Salvaged '+receipt+'.');
  record(s,'defense','Invasion · '+g.name,'Held the gate',f.log[0].text,[receipt,g.relic],'The crew held at least two waves.',line.names);
  s.reports[0].crewKeys=d.active.map(r=>r.key);
 }else{a.at+=10;a.boost=false;}
}
function next(s){
 const f=s.fronts;
 return f&&!s.colony.displaced?Math.min(f.trip?.at??Infinity,f.attack?.at??Infinity):Infinity;
}
function quote(s,p,op,arg=''){
 return {type:'fronts',playerId:p.id,op,target:[s.colony.settlement,s.fronts?.serial??0,p.keyNo,W.period(s),arg].join('/')};
}
const tradePay=(f,id)=>({...routes[id].pay,supplies:(routes[id].pay.supplies||0)+Math.min(2,f.partners[id])});
function act(s,p,a,train){
 requireThat(p&&p.condition==='Ready'&&!s.colony.displaced,'You need a ready survivor and a standing base.');
 const arg=String(a.target).split('/')[4];
 requireThat(typeof arg==='string'&&(!['meal','boost','leave'].includes(a.op)||!arg)&&a.target===quote(s,p,a.op,arg).target,'The base changed. Review the new offer.');
 if(a.op==='start'){
  requireThat(!s.fronts&&!arg,'The colony is already active.');init(s).serial++;return;
 }
 const f=s.fronts,who=p.name;
 requireThat(f&&!f.over,'Open the settlement first.');
 const id=Number(arg),num=Number.isInteger(id)&&String(id)===arg;
 const doProject=['lot','post','build'].includes(a.op);
 if(doProject){
  const plan=blueprint(f,a.op,arg);
  requireThat(plan&&level(f)>=plan.lv,'Check the site and required base level.');
  requireThat(p.energy===p.maxEnergy,'Construction takes a full energy bar.');
  labor(s,p,p.maxEnergy);pay(s,plan.cost);
  if(a.op==='lot'){const [lot,mode]=arg.split('-');f.plots[+lot]=mode;}
  else if(a.op==='post')f.posts[id]++;
  else f.build[arg]++;
  f.progress+=2;activity(s,p,'builds');
  report(s,plan.name+' built',who+' spent a full shift and '+list(plan.cost)+'. '+plan.desc);
 }else switch(a.op){
  case 'move':{
   requireThat(!onWatch(s,p),'Leave your post before sharing a new stop.');
   // Public last stop, cosmetic only. Do not invalidate other people's orders.
   const [zone,x,y]=arg.split('-');
   requireThat(['base','roads'].includes(zone)&&Number.isInteger(+x)&&Number.isInteger(+y)&&
    arg===zone+'-'+(+x)+'-'+(+y)&&+x>=16&&+x<=944&&+y>=24&&+y<=628,'Choose a place on the map.');
   p.frontStop={season:f.season,zone,x:+x,y:+y};return;
  }
  case 'job':{
   const [i,job]=arg.split('-');
   requireThat(/^[0-7]$/.test(i)&&arg===i+'-'+job&&Object.hasOwn(jobs,job)&&f.npcs[i],'Choose a resident and duty.');
   const n=f.npcs[i];
   requireThat(n.job!==job&&workers(f,job)<hands(f,job),'No free workstation for that duty.');
   n.job=job;report(s,'Work roster',who+' assigned '+n.name+' to '+jobs[job][0].toLowerCase()+'.');break;
  }
  case 'hire':{
   requireThat(f.npcs.length<beds(f),'Upgrade the bunkhouse first.');
   const native=arg.startsWith('guest-');
   const recruit=native?W.availableResidents(s).find(r=>r.id===arg):null;
   const name=native?recruit?.name:recruits[id]?.[0];
   requireThat(name&&(native||num)&&!f.npcs.some(n=>n.name===name),'That survivor is unavailable.');
   labor(s,p,1);pay(s,{food:2});
   if(native)W.claim(s,arg);
   f.npcs.push({name,job:'idle'});f.progress++;activity(s,p,'recruits');
   report(s,'A new bed for '+name,'One extra meal every night. Find '+name+' in the yard to assign a duty.');break;
  }
  case 'work':{
   requireThat(Object.hasOwn(errands,arg),'Choose a supply run.');
   requireThat(fits(f,errands[arg]),'Make room for the whole load first.');
   labor(s,p,1);
   const got=earn(s,errands[arg]);
   activity(s,p,'chores');report(s,'Back from the verge',who+' brought in '+got+'.');break;
  }
  case 'give':{
   requireThat(Object.hasOwn(crates,arg)&&p.goods[arg]>0&&ready(s,p),'No free crate of that kind.');
   requireThat(fits(f,crates[arg]),'Make room for the whole crate first.');
   const got=earn(s,crates[arg]);
   p.goods[arg]--;activity(s,p,'donations');report(s,'Stockpile',who+' donated a crate. Added '+got+'.');break;
  }
  case 'meal':{
   pay(s,{food:3});earn(s,{supplies:2});report(s,'Mess tins',who+' packed three food into two operating supplies.');break;
  }
  case 'rumor':{
   requireThat(num&&factions[id]&&f.heard<f.build.radio,'No more leads until midnight.');
   const site=[id*2,id*2+1].find(i=>!f.known.includes(i));
   requireThat(site!==undefined,'Both routes are mapped.');reveal(s,site);f.heard++;break;
  }
  case 'trade':{
   const r=routes[id];
   requireThat(num&&r&&f.build.garage&&!f.trip&&!f.sent.includes(id),'Check the caravan and today’s orders.');
   labor(s,p,1);pay(s,r.cost);
   f.sent.push(id);f.trip={id,key:p.keyNo,at:s.minute+(4-f.build.garage)*60,from:s.minute,pay:tradePay(f,id)};
   report(s,'Loaded for '+r.name,who+' sent '+list(r.cost)+'. The convoy owes us '+list(f.trip.pay)+'.');break;
  }
  case 'scout':case 'take':case 'force':case 'ease':{
   requireThat(num&&f.known.includes(id),'Follow a lead first.');
   const g=factions[Math.floor(id/2)],site=g.sites[id%2],score=f.scores[g.id];
   if(a.op==='scout'){
    requireThat(!f.explored.includes(id),'This route has been scouted.');
    labor(s,p,1);f.explored.push(id);f.progress++;
    const got=earn(s,{wood:1,steel:1});
    f.evidence??=[];
    if(!f.evidence.includes(g.id)){
     f.evidence.push(g.id);
     (f.film??={})['clue'+g.id]=s.minute;
     const [head,text]=evidence[g.id];
     report(s,head,text);
     if(f.evidence.length===3||f.evidence.length===6)report(s,...chapter(f));
    }
    reveal(s,id^1);
    const nextSite=Array.from({length:12},(_,j)=>(id+2+j)%12).find(i=>!f.known.includes(i));
    if(nextSite!==undefined)reveal(s,nextSite);
    activity(s,p,'scouts');report(s,site+' mapped',who+' marked the trail. '+got+'. '+g.hook);break;
   }
   requireThat(f.explored.includes(id)&&f.attack?.who!==g.id,'Scout first, or finish the invasion.');
   if(a.op==='ease'){
    requireThat(score<3,'Already at +3.');labor(s,p,1);pay(s,{[g.offer]:1});f.scores[g.id]++;
    report(s,g.name+' · '+(score+1),who+' chose to '+g.ease.toLowerCase()+' at '+site+'.');break;
   }
   requireThat(a.op===(score===-2?'force':'take'),'Confirm the invasion risk first.');
   requireThat(score!==-2||(!f.attack&&!s.colony.town.defense),'Finish the current attack first.');
   labor(s,p,2);f.scores[g.id]--;
   const got=earn(s,{[g.yieldKey]:id%2?5:4,supplies:id%2?2:3});
   activity(s,p,'sorties');report(s,site+' · '+(score-1),who+' came back with '+got+'. '+g.name+' tracked the crew.');
   if(score===-2)newAttack(s,g.id,p);break;
  }
  case 'station':{
   const a=f.attack;
   requireThat(a&&num&&posts[id]&&ready(s,p),'Leave other duties before defending.');
   const row=pledge(p,id);
   requireThat(!a.crew.some(r=>r.key===row.key&&r.post===row.post&&r.rank===row.rank),'You already hold this post.');
   a.crew=a.crew.filter(r=>r.key!==row.key);a.crew.push(row);
   // Supersede a county stop even if the defender closes the game before contact.
   const [x,y]=landings[id];
   p.frontStop={season:f.season,zone:'base',x,y};
   report(s,who+' took the '+posts[id][0].toLowerCase(),row.rank+' ranks locked in. The post stays staffed while offline.');break;
  }
  case 'leave':{
   requireThat(onWatch(s,p),'No station assigned.');
   f.attack.crew=f.attack.crew.filter(r=>r.key!==p.keyNo);break;
  }
  case 'boost':{
   requireThat(f.attack&&!f.attack.boost,'This wave is already reinforced.');
   pay(s,{wood:2,steel:1});f.attack.boost=true;
   report(s,'Braced until contact',who+' shored up the line. +4 for this wave.');break;
  }
  default:throw Error('Unknown settlement action.');
 }
 const stat={lot:'Strength',build:'Intelligence',post:'Strength',scout:'Dexterity',trade:'Charisma',work:'Composure',take:'Dexterity',force:'Dexterity',ease:'Charisma'}[a.op];
 if(train&&stat){
  const before=p.level;
  train(s,p,stat,[]);
  if(p.level>before)report(s,'Level '+p.level+' · '+p.name,'A skill point is ready. Open Crew to choose a rank. Your energy has refilled.');
 }
 f.serial++;
}
globalThis.VacancyFronts={crates,errands,fits,init,act,quote,day,midnight,tick,next,lose,onWatch,defense,pledge,lead,level,cap,beds,posts,buildings,blueprint,keys,labels,list,jobs,hands,workers,count,lots,recruits,ready,roomFor,yields,routes,tradePay,factions,evidence,chapter};
})();
