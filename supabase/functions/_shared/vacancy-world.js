(() => {
  'use strict';
  const calendar = globalThis.ColonyCalendar;
  const factions = globalThis.VacancyCounty;
  const goods = ['food','water','parts','materials'];
  const facilities = [
    ['depot','Bob’s depot','materials',['Bob and his list','Receiving table','Sorting shed','Loading depot','Warehouse'],'loading hoist'],
    ['bar','The Ice Machine','food',['Diner counter','Taproom','Hot kitchen','Roadhouse','County roadhouse'],'cookstove'],
    ['housing','Housing','water',['Spare room','Patched rooms','Bunkhouse','Restored wing','Motel block'],'room doors'],
    ['water','Water tanks','water',['Rain barrels','Covered cistern','Paired tanks','Pump house','Tank farm'],'pump head'],
    ['food','Food stores','food',['Pantry crates','Shelved pantry','Sealed larder','Cool cellar','Insulated storehouse'],'insulated door'],
    ['armory','Armory','parts',['Gun shack','Repair bench','Fitting workshop','Quartermaster’s room','Town armory'],'machinist’s vise'],
    ['trade','Trading post','materials',['Hitching rail','Cart yard','Covered stalls','Market square','County bazaar'],'market scale'],
    ['news','News center','parts',['Wooden notice board','Sheltered board','Newsroom','Radio shack','Radio tower'],'mast section']
  ].map(([id,name,supply,stages,signature])=>({id,name,supply,stages,signature}));
  // A defense project shares Bob's construction slots but is not a service,
  // a signature mission, or a source of faster shifts or long-haul pressure.
  const perimeter={id:'perimeter',name:'Perimeter',supply:'materials',
    stages:['Open driveway','Fenced yard','Steel shutters','Gatehouse']};
  const place=id=>id==='perimeter'?perimeter:facilities.find(b=>b.id===id);
  const period=s=>Math.floor(calendar.civil(s.minute,s)/720);
  const date=s=>Math.floor(period(s)/2)+1;
  const empty=()=>Object.fromEntries(goods.map(k=>[k,0]));
  function blankTown(){
    return {stock:empty(),overflow:empty(),short:[],levels:{...Object.fromEntries(facilities.map(b=>[b.id,1])),perimeter:1},
      decisions:{},work:{},pending:{},damage:{},fixtures:{},found:{},rack:[],guests:[],taken:[],heard:[],visits:0,leads:{},standing:{},favors:0,
      rumors:0,heardAt:-1,offer:null,offersAt:-1,tradeAt:-1,tradeCount:0,ledger:[]};
  }
  const residents=[
    ['June Mercer','cook','Composure'],['Hal Price','mechanic','Strength'],['Kit Archer','carpenter','Charisma'],
    ['Tess Vale','guide','Charisma'],['Sal Doyle','dispatcher','Intelligence'],['Lee Molina','medic','Dexterity']
  ].map(([name,background,strength],i)=>({id:'guest-'+i,name,background,strength}));
  const availableResidents=s=>s.colony.town.guests.filter(g=>!globalThis.VacancyRaids?.reserved(s,g.id)&&!s.survivors.some(p=>p.support?.id===g.id));
  function claim(s,id){
    const guest=availableResidents(s).find(g=>g.id===id);
    if(!guest)throw Error('This resident is away or has already taken a room key.');
    const t=s.colony.town;
    t.guests=t.guests.filter(g=>g.id!==id);
    t.taken.push(id);
    return guest;
  }
  const level=(s,id)=>s.colony.town.levels[id];
  const broken=(s,id)=>id==='depot'&&!!s.colony.town.damage?.[id];
  const open=(s,id)=>!s.colony.displaced&&!broken(s,id)&&!s.colony.town.short.includes(place(id).supply);
  const staffed=(s,id)=>open(s,id)?level(s,id):1;
  const depotStock=k=>k==='parts'||k==='materials';
  const capacity=(s,k)=>depotStock(k)?6+3*level(s,'depot'):4+2*level(s,k);
  const buildCosts=[0,4,7,10,13,0];
  const projectCost=(s,id)=>id==='perimeter'&&level(s,id)>=4?0:buildCosts[level(s,id)];
  // Even an identical overnight bill can refer to the next stage after noon.
  function projectKey(s,id){
    if(!place(id))throw Error('Choose a building.');
    const t=s.colony.town,repair=t.damage?.[id];
    return [s.colony.settlement,id,level(s,id),repair?'repair':'build',
      repair?t.repairCycle||0:0,repair?.paid??t.work[id]??0,
      repair?.cost??projectCost(s,id),t.pending[id]??0].join('/');
  }
  function repairCost(s,id){
    if(id!=='depot')throw Error('Choose Bob’s depot for repairs.');
    // Price the existing stage, never the next upgrade (zero at the cap).
    // The starter depot uses the first paid stage as its replacement value.
    return s.colony.town.damage?.[id]?.cost??2*buildCosts[Math.max(1,level(s,id)-1)];
  }
  function damage(s,id){
    if(broken(s,id)||campLost(s))return false;
    const cost=repairCost(s,id);
    const t=s.colony.town;
    t.repairCycle=(t.repairCycle||0)+1;
    t.damage[id]={cost,paid:0};
    log(s,'Bob','Depot closed · '+cost+' scrap or supplies needed for repairs');
    return true;
  }
  const rumorLimit=s=>1+Number(staffed(s,'bar')>=2)+Number(staffed(s,'news')>=4)+Number(staffed(s,'bar')===5);
  const tradeLimit=s=>1+Number(staffed(s,'trade')>=2)+Number(staffed(s,'trade')>=5);
  const rate=s=>Math.max(2,5-staffed(s,'trade'));
  const kit='County field kit';
  const equipment=[kit,'Pocket lamp','Storm lantern'];
  const maxUses=(s,p)=>2+staffed(s,'armory')+2*Number(!!p.fitted);
  const activeLead=(s,id)=>Boolean(s.runs[id])||s.colony.town.leads[id]>s.minute;
  const log=(s,name,text)=>{
    const t=s.colony.town;
    t.ledger.unshift({minute:s.minute,name,text});
    t.ledger.length=Math.min(30,t.ledger.length);
  };
  // An escort can be cancelled after a survivor has filled their purse.
  // Keep the unreturned part of that fee until the next purchase makes room.
  function refund(p,fee=0){
    const total=p.salvage+(p.escortRefund||0)+fee;
    p.salvage=Math.min(99,total);
    if(total>99)p.escortRefund=total-99;
    else delete p.escortRefund;
  }
  function init(s){
    const c=s.colony;
    c.town ||= blankTown();
    c.town.levels.perimeter??=1;
    c.freight ??= {sent:0,traded:!!c.ferryFilled};
    c.established ??= Math.floor(s.syncedAt/60000);
    c.town.decisions ||= {};
    c.town.damage ||= {};
    c.settlement ||= 1;
    c.displaced ??= c.shelter===0;
    for(const p of s.survivors){
      p.goods ||= empty();
      p.salvage ??= 0;
      if(p.salvage>99||p.escortRefund)refund(p);
      p.kitUses ??= 0;
    }
    return s;
  }
  function refill(s,record){
    const t=s.colony.town,h=period(s);
    if(campLost(s))return;
    for(const [id,at] of Object.entries(t.pending)){
      if(at>s.minute||broken(s,'depot'))continue;
      delete t.pending[id];delete t.work[id];
      const next=++t.levels[id],b=place(id);
      if(id==='perimeter'){
        const scenes=[
          ['Bob walks the new fence twice. On the second lap he finds a gap wide enough for a crate. By supper it’s gone.','Lose a quarter of free supplies on a breach, rounded up.'],
          ['The first time the shutters come down, the cups rattle on the diner shelf. Bob stays inside the depot a minute, listening.','Depot damage risk on a breach falls from 3 in 6 to 2 in 6.'],
          ['Someone has carried Bob’s chair up to the gatehouse. From there you can see headlights a full bend before they reach the motel.','One extra point with at least one volunteer.']
        ][next-2];
        record(s,'town',b.stages[next-1]+' finished','Perimeter upgrade',scenes[0],[scenes[1]],'Applies to watches that start after construction.');
        continue;
      }
      record(s,'town',b.stages[next-1]+' opens','Town upgrade','Bob signs off on the work at '+b.name+'. His red folding chair has survived another move.',['Level '+next+' of 5'],'The depot received the final contribution before this refill.');
    }
    if(t.offersAt===h)return;
    t.offersAt=h;
    for(const p of s.survivors){
      if(!p.support||p.support.departed||p.support.until>h||globalThis.VacancyRaids?.reserved(s,p.support.id))continue;
      // Only a risky expedition reserves an escort while it recruits.
      const committed=Object.values(s.runs).some(r=>r.phase==='recruiting'&&r.crew.some(row=>row.playerId===p.id)&&
        globalThis.ColonyEngine.MISSIONS.some(m=>m.id===r.missionId&&m.difficulty));
      if(!committed)release(s,p);
    }
    if(t.offer?.until<=h)t.offer=null;
    if(!t.offer&&open(s,'bar')){
      // An independent public schedule leaves the expedition dice private.
      const bucket=s.colony.established;
      let r=Math.imul((bucket+h*31)>>>0,0x45d9f3b)>>>0;
      r=Math.imul(r^(r>>>16),0x45d9f3b)>>>0;
      if(r%10===0){
        const [name,stat]=[['Inez Vale','Dexterity'],['Art Moss','Strength'],['Nell Pike','Intelligence']][(r>>>8)%3];
        t.offer={id:'hire-'+h,name,stat,until:h+2,fee:4};
      }
    }
  }
  function campLost(s){return Boolean(s.colony.displaced);}
  function relocate(s){
    const old=s.colony.town,t=blankTown();
    // County history belongs to the club. Moving rooms must not refresh a
    // raid, erase recovered files or pay out the first win a second time.
    for(const field of ['heard','visits','standing','taken','decisions','signatures','leads','passbook','passbooks','yard','raidedUntil']){
      if(old[field]!==undefined)t[field]=old[field];
    }
    t.favors=old.favors||0;
    s.colony.town=t;
    for(const p of s.survivors){release(s,p);}
  }
  const tasks=['A satchel at closing','The voice on Platform Two','The last out','Thumbprints in clay','Chart a new sandbar','Friday’s lenses','High ground','The lost locker tag','A whistle below the mill','Amber glass','Silk for a sling','The quiet orchard','A copy of the tide log','The missing station','A passenger without a ticket','The seal at the toll plaza','A duplicate ration number','The curfew crossing','The missing ferry passbook','Return the prescription','Directions from Mercy Hill','Two copies of a receipt','The extra cinema ticket','Proof of ownership','A name in the debt book','Behind the cold store','The guest who came back'];
  const endings=[
    'The clerk empties the satchel into the tray. Three pencils, a house key and a sealed envelope for the manager. Someone’s drawn a tiny van beside the stamp.',
    '“That’s my sister. She still comes in a beat early.” The traveler waits for the second verse and comes in early too.',
    'One out to go. The announcer calls a rain delay. Over the first ad, the groundskeeper cuts in to read the addresses of the shelters.',
    'An apprentice finds her thumbprint under a freight label. She peels it back. Under it lies the motel address. The freight clerk has signed every filter over to the army.',
    'The pole touches bottom just shy of the old slip. The pilot draws a careful curve around the sandbar, then writes her brother’s name along it.',
    'With the new lenses in place, the patient laughs before the rest of the crowd. He can finally see the man holding up the moon.',
    'At every flooded turn the herd stops to look back. By the time the crew ties off the last strip of cloth, the deer are waiting at the ferry.',
    'A brass curtain ring buys back the tag. The flock insists on a second ring for the little metal chain.',
    'Two low whistles mean wet boots. At the third, the crew and the whole colony of Whistlebacks make for the same tree.',
    'The nurse wedges a strip of comb above bed six. For the first time in a week she can put away the bucket.',
    'The first patient up in the mended sling leaves a pink handprint on the ceiling. The nurses vote to keep it.',
    'A fallen blossom stirs at the foot of a tree. Below the frost line, the bees are keeping warm. A hundred pinholes hum among the roots.',
    'A pilot hands over the tide log in a bread tin. “The river shifts every week,” she says. “Our names stay put.”',
    'The old station ramp clears the flood by two inches. The first family off the train chalks a welcome on the platform for the next.',
    'Four slips, four different signatures. The passenger recognizes them all. Her sisters took one page each to get across.',
    'The youngest hands over her library card. The clerk runs a thumb over the raised county seal, then opens the gate for the whole family.',
    'Steam from a kettle eases two pages apart. A second number emerges in the clerk’s faint pencil. Both families go home with grain.',
    'Mercy Hill switches on a lamp as the patient arrives. Down the street, three families eat in the dark to cover the power.',
    '',
    'The stallholder recognizes her case by the broken clasp. She opens it and starts calling patients before the crew has its coats off.',
    'There is a cupboard behind the painted clown. A volunteer has dated every roll of gauze and left a note asking for fresh socks.',
    'Hold the slips against the motel sign and the axle counts line up. So do the signatures. The driver paid two different tolls for a single crossing.',
    'The usher opens a side door. A dozen tired porters file in as the lights dim. Someone at the market buys out the front row for the late shift.',
    'The van’s first registration is tucked inside an old recipe book. The auctioneer reluctantly reads the entire recipe into the record.',
    'He’s there on the landing, barefoot, holding his shoes. He asks for his page, folds it into a boat and sets it on the river himself.',
    'The night shift crosses at dawn. Their forewoman leaves the clinic a working cold box and a list of birthdays for the break room.',
    'She addresses the envelopes herself. On the last one she writes the number of a room at the motel. Bob checks his keys. That one’s been gone for years.'
  ];
  const decisions={
    'enclave-0':['The manager’s envelope','Deliver it sealed','Open it for the cache map','The manager holds the envelope to the light. “Still sealed.” The clerk writes the motel into the delivery book.','Inside is a map to a van full of stores. A clerk across the street writes down every crate the crew carries off.'],
    'insurgent-0':['The tide log','Remove pilot names','Trade the complete copy','The pilots pass the copy around. Where their names ought to be, there’s room to draw a safer way home. They offer to guide the next crew.','The buyer pays in full. By dusk, a patrol is on the landing asking for the pilots by name.'],
    'bandit-0':['The toll receipts','Give them to the drivers','Sell them to the office','The drivers pin both slips to the toll booth. They promise to bring the motel news from the road.','The office pays for both copies. Before the clerk shuts the drawer, she pencils the motel address on the back of one.']
  };
  // Public signatures travel with the room register. Keep a small stack of recent
  // crossings even after ordinary receipts roll off. Never guess a legacy signer.
  function signedBy(entry,viewer){
    if(!entry?.by)return '';
    return entry.by+(entry.keyNo?' · Key '+entry.keyNo+(entry.keyNo===viewer?.keyNo?' · You':''):'');
  }
  function signature(s,p,choice){
    const report=s.reports[0];
    report.crewKeys=[p.keyNo];
    return {by:p.name,keyNo:p.keyNo,choice,minute:s.minute,reportId:report.id};
  }
  const stats=['Dexterity','Composure','Strength','Intelligence','Charisma'];
  // Job names describe this visit. Role IDs and checks stay compatible with
  // a crew that signed up before the counter began printing these slips.
  const work=[
    ['Reach through the hatch','Ask the returns clerk'],['Listen for her name','Cross the tracks'],
    ['Lift the clubhouse door','Search the lockers'],['Read the freight tags','Separate the filters'],
    ['Interview the pilot','Sound the channel'],['Fit the lenses','Find the patient'],
    ['Follow the herd','Tie the trail markers'],['Raise a ladder','Trade with the crows'],
    ['Decode the whistles','Check the culvert'],['Ask the potter','Lift the empty comb'],
    ['Splice the sling','Call the rescue crew'],['Listen below the frost','Check the roots'],
    ['Carry the tide log','Reach the landing'],['Read the station map','Test the ramp'],
    ['Question customs','Match the claim slips'],['Check the seals','Speak to the clerk'],
    ['Hear both families','Separate the pages'],['Carry the patient','Find a lit street'],
    ['Interview the ferryman','Find the passbook'],['Ask the stallholders','Check the broken clasp'],
    ['Follow the napkin map','Ask at the fairground'],['Hear the driver out','Match the receipts'],
    ['Open the side door','Follow the usher'],['Read the registration','Recover the recipe book'],
    ['Speak to the pilot','Find the right page'],['Cross with the cold box','Arrange the handoff'],
    ['Wait with the guest','Find the register']
  ];
  const missions=factions.map((f,i)=>({
    id:'lead-'+f.id,faction:f.id,name:tasks[i],tier:2,location:f.name,duration:90+(i%3)*15,window:45,
    energy:2,supplyCost:0,minCrew:1,maxCrew:2,difficulty:i>=24?8:7,
    roles:[{id:'field',name:work[i][0],stat:stats[i%5]},{id:'route',name:work[i][1],stat:i%5?'Dexterity':'Charisma'}],
    description:f.hook,ending:endings[i],reward:'Shared supplies, personal scrap and a chance to verify a local connection.',
    risk:'A failed visit adds 1 notoriety. No mortal risk.'
  }));
  const book=missions.find(m=>m.faction==='town-0');
  book.roles=[{id:'talk',name:work[18][0],stat:'Charisma'},{id:'search',name:work[18][1],stat:'Dexterity'}];
  missions.push({...book,id:'waterway',name:'Carry water from Six Bells',difficulty:6,
    description:'The ferryman saved a full water can for the motel. Collect it on the high landing before the next tide.',
    roles:[{id:'haul',name:'Carry the can',stat:'Strength'},{id:'route',name:'Guide the crossing',stat:'Dexterity'}],
    reward:'Supplies and one full water delivery to the tanks.'});
  function visible(s,m){
    if(s.runs[m.id])return true;
    if(m.line)return globalThis.VacancyLine.visible(s,m);
    if(m.faction)return activeLead(s,m.id);
    if(m.signature)return level(s,m.signature)===4&&!s.colony.town.found[m.signature]&&!s.colony.town.pending[m.signature];
    if(m.delivery)return s.colony.town.short.includes(m.delivery);
    if(m.id==='resettle')return !!s.colony.displaced;
    if(m.id==='spillway')return s.colony.filter;
    return true;
  }
  function campMissions(camp){
    return [
      {...camp('cistern','Work the cistern','Courtyard',35,'Strength','Strain the night’s rain through a clean cloth. Each survivor can haul once a day.','One shared supply and one personal water crate per worker. The first haul each day also earns one bonus supply.'),maxCrew:4,roles:['Strength','Dexterity','Composure','Intelligence'].map((stat,i)=>({id:'water'+i,name:['Draw water','Fold filters','Check the line','Read the gauge'][i],stat}))},
      camp('resettle','Find a new foothold','Motel office',45,'Composure','The roof has given way. Move the survivors and their personal bags to another roadside stop.','New shelter and emergency supplies. The county journal travels with you.'),
      ...goods.map(k=>({...camp('service-'+k,'Restore the '+k+' delivery','Motel office',30,'Dexterity','The night ledger shows a missing '+k+' crate. Check the overflow sheds.',k==='materials'?'Clear the materials shortage. Depot repairs are separate.':'Reopen both services covered by this delivery.'),delivery:k})),
      ...facilities.map(b=>({...camp('fetch-'+b.id,'Recover the '+b.signature,'Garage',50,'Intelligence','Bob has traced the final component for '+b.name+' to the salvage yard.','Secure the '+b.signature+' for the last upgrade.'),signature:b.id}))
    ];
  }
  const deck=['town-0','enclave-0','town-1','mutant-0','wild-0','hive-0','insurgent-0','regime-0','strand-0','bandit-0'];
  for(const f of factions)if(!deck.includes(f.id))deck.push(f.id);
  function evidence(s,f,link,status,source,crew=[]){
    const t=s.colony.town;
    let item=t.heard.find(v=>v.kind===link.kind&&[v.from,v.to].includes(f.name)&&[v.from,v.to].includes(link.name));
    if(!item){
      item={from:f.name,to:link.name,kind:link.kind,note:link.note,source,minute:s.minute,status,crew};
      t.heard.unshift(item);
    }else if(status==='Verified'||item.status!=='Verified'&&status==='Corroborated'){
      Object.assign(item,{status,note:link.note,source,minute:s.minute,crew});
    }
  }
  function brief(s,m){
    const t=s.colony.town, choice=t.decisions[m.faction];
    if(m.id==='waterway')return m.description;
    if(m===book){
      if(t.passbook==='keep')return '“You kept the last list,” Inez says. “He hasn’t forgotten.” Find tonight’s list and take it to the bar. The motel gets a fresh choice.';
      if(t.passbook==='return')return 'Inez slides two passes across the counter. “He asked for you. Said you brought the names back.” Collect tonight’s list and decide at the bar.';
      return m.description;
    }
    if(choice==='favor'||choice==='stock')return (choice==='favor'?{
      'enclave-0':'The clerk waves you past the returns hatch. “I remember that seal.” Check the porters’ route before closing.',
      'insurgent-0':'One of the pilots has a chart with a blank where her name should be. Check the way inland with her.',
      'bandit-0':'Both receipts are still on the toll booth. Ask the drivers about the road beyond the gate.'
    }:{
      'enclave-0':'The clerk has the count from the van. “Tell me what came off that truck.” Help identify the next load.',
      'insurgent-0':'The patrol has the pilots’ names. Find out which crossing is still safe.',
      'bandit-0':'A copy of the motel address has made the rounds. Ask the drivers who’s been reading it.'
    })[m.faction];
    if(!t.standing[m.faction])return m.description;
    const place=factions.find(f=>f.id===m.faction);
    const link=place.links[t.standing[m.faction]%place.links.length];
    return 'Return visit · '+place.name+' has news about '+link.name+'. Check the story and bring supplies back to the motel.';
  }
  function listen(s,p,record){
    const t=s.colony.town;
    if(!open(s,'bar'))throw Error('The bar kitchen needs its food delivery. Take the recovery shift on the board.');
    if(t.heardAt!==period(s)){t.heardAt=period(s);t.rumors=0;}
    if(t.rumors>=rumorLimit(s))throw Error('New visitors arrive at noon and midnight.');
    // Never overwrite the ferry offer or a question still waiting at the bar.
    // Alternate catching up missed leads with the regular county rotation.
    const cursor=t.visits%deck.length;
    const options=[...deck.slice(cursor),...deck.slice(0,cursor)].filter(id=>
      !activeLead(s,'lead-'+id)&&t.decisions[id]!=='open'&&
      (id!=='town-0'||t.passbook!=='held'&&!activeLead(s,'waterway')));
    const id=(t.visits%2&&options.find(id=>!t.standing[id]))||options[0];
    if(!id)throw Error('Every lead is on the Board or waiting for a decision at the bar.');
    const f=factions.find(v=>v.id===id),m=missions.find(v=>v.faction===id);
    const source=id==='town-0'?'Inez Vale':['The bartender','The night cook','A traveling porter'][t.visits%3];
    t.visits++;t.rumors++;
    t.leads[m.id]=s.minute+2880+360*Math.max(0,staffed(s,'bar')-2)+180*(staffed(s,'news')-1);
    const link=f.links[(t.standing[id]||0)%f.links.length];
    if(id!=='town-0')evidence(s,f,link,'Overheard',source);
    const clue=id==='town-0'?(t.passbook?'A new passenger list is at the landing.':'A witness saw a turnpike seal. The collector’s identity is still uncertain.'):link.note;
    record(s,m.id,m.name,'Overheard',source+' at The Ice Machine · '+brief(s,m),[clue,'A scouting assignment is open.'],'The club can investigate before the posted deadline.',[p.name]);
  }
  const reportText={
    clearFerry:'“Tally House,” the ferryman says. “Show that seal to a Turnpike officer and they’ll let you through.” He lifts the damp passenger list from under the till.',
    costlyFerry:'The crew dries the passenger list by the stove. Nobody got a good look at the collector.',
    water:'The ferryman has chalked MOTEL on a full can. He waits on the landing until the crew reaches high ground.',
    list:'The ferryman slips the list inside his coat. “I’ll set a can of water aside for you on the high landing.”',
    failure:'An unfamiliar voice comes over the radio, reading out the motel’s room numbers. The crew turns back. On the walk home they find fresh tracks beside their own.'
  };
  function fieldReport(m,clear,note){
    return m.ending+(clear?' Verified · ':' Overheard · ')+note;
  }
  function resolve(s,r,m,check,tokens){
    const t=s.colony.town,f=factions.find(k=>k.id===m.faction);
    const names=r.crew.map(row=>s.survivors.find(p=>p.id===row.playerId).name);
    delete t.leads[m.id];
    const result={outcome:check.outcome,why:check.why};
    if(check.outcome==='Failure'){
      s.colony.awareness++;tokens.push('Notoriety +1');
      result.story=reportText.failure;
      return result;
    }
    const clear=check.outcome!=='Costly success';
    const amount=splitFreight(s,r,2+Number(clear)+Number(check.outcome==='Exceptional success')+Number(names.length>1),tokens);
    s.colony.supplies+=amount;tokens.push('+'+amount+' shared supplies');
    if(m.id==='waterway'){
      result.story=reportText.water;
      deliver(s,'water');tokens.push('One full water can delivered');
      if(names.length===2)result.returnScene='water';
    }else if(m===book){
      const previous=t.passbook;
      t.passbook='held';
      result.story=previous==='return'?'The ferryman has kept the last list in a dry tin. Tonight’s names are on a fresh sheet. “Same deal?”':
        previous==='keep'?'The ferryman signs across the fold before he lets go of tonight’s list. “Last time I never saw it again.”':
        clear?reportText.clearFerry:reportText.costlyFerry;
      if(clear){
        evidence(s,f,f.links.find(l=>l.name==='Tally House'),'Verified','The ferryman',names);
        const road=factions.find(v=>v.id==='regime-0');
        evidence(s,road,road.links.find(l=>l.name==='Tally House'),'Corroborated','Landing office',names);
      }
      tokens.push('Passenger list · decide at the bar');
    }else{
      const link=f.links[(t.standing[f.id]||0)%f.links.length];
      result.story=t.standing[f.id]?
        'Back at '+f.name+', the crew picks up a consignment for the motel.'+(clear?' Verified · ':' Overheard · ')+link.note:
        fieldReport(m,clear,link.note);
      if(decisions[f.id]&&!t.decisions[f.id]){
        t.decisions[f.id]='open';
        tokens.push(decisions[f.id][0]+' · decide at the bar');
      }
      evidence(s,f,link,clear?'Verified':'Overheard',f.place,names);
    }
    t.standing[f.id]=(t.standing[f.id]||0)+1;
    if(m.id!=='waterway'&&t.guests.length<level(s,'housing')+1){
      const guest=residents.find(v=>!t.guests.some(g=>g.id===v.id)&&!t.taken.includes(v.id));
      if(guest){t.guests.push({...guest});tokens.push(guest.name+' joins the guest wing');}
    }
    return result;
  }
  function deliver(s,key){
    const t=s.colony.town;
    if(t.short.includes(key)){t.short=t.short.filter(x=>x!==key);return 'Services restored';}
    if((!depotStock(key)||!broken(s,'depot'))&&t.stock[key]<capacity(s,key)){t.stock[key]++;return 'In storage';}
    t.overflow[key]++;return 'Held at the depot';
  }
  function baseBill(count,active){
    return Math.min(4,count+1)+Math.floor(Math.max(0,active-3)*0.8);
  }
  function bill(s,day){
    const c=s.colony,t=c.town;
    const roster=s.survivors.filter(p=>p.condition!=='Lost');
    const out=(s.departures||[]).filter(row=>row.day===day);
    if((!roster.length&&!out.length)||c.displaced)return {base:0,due:0,crates:[],production:0};
    const active=roster.filter(p=>p.lastActive===day).length+out.filter(row=>row.worked).length;
    const base=baseBill(roster.length+out.length,active);
    const saving=Number(c.pantryDay===day)+Number(staffed(s,'water')+staffed(s,'food')>=5);
    const total=Math.max(1,base-saving);
    const crates=goods.filter(k=>t.stock[k]>0&&(!depotStock(k)||!broken(s,'depot'))).slice(0,total);
    return {base,crates,due:total-crates.length,production:Number(c.garden>=2)};
  }
  function charge(s,summary,shortfall){
    const t=s.colony.town;
    for(const key of summary.crates){
      t.stock[key]--;
      if(t.overflow[key]&&!broken(s,'depot')){t.overflow[key]--;t.stock[key]++;}
    }
    const priority=goods.map((_,i)=>goods[(i+date(s))%4]).filter(k=>!summary.crates.includes(k));
    t.short=priority.slice(0,shortfall);
  }
  function bonus(s,m,crew){
    return crew.some(({p,stat})=>p.kitUses>0||p.support?.stat===stat)||(m.id==='ferry'&&staffed(s,'trade')>=4)||(m.faction&&s.colony.town.standing[m.faction]>=2);
  }
  function release(s,p){
    if(!p.support)return;
    if(p.support.fee&&!p.support.departed){
      refund(p,p.support.fee);
      if(p.support.until>period(s)&&!s.colony.town.offer)s.colony.town.offer=p.support;
    }
    delete p.support;
  }
  function finish(s,r,m,result,tokens){
    for(const row of r.crew){
      const p=s.survivors.find(v=>v.id===row.playerId);
      if(result.outcome!=='Failure'){
        const grant=Math.min(99-p.salvage,m.line?m.energy:m.tier);
        if(grant>0){p.salvage+=grant;tokens.push(p.name+' · +'+grant+' scrap');}
        const key=m.id==='cistern'||m.id==='waterway'?'water':['meal','pantry','ferry','garden'].includes(m.id)?'food':['depot','pump','install'].includes(m.id)?'parts':'materials';
        if(p.goods[key]<(globalThis.VacancyNorth?.packLimit(p,key)??20)){p.goods[key]++;tokens.push(p.name+' · +1 '+key);}
      }
      if(m.difficulty&&p.kitUses>0){p.kitUses--;if(!p.kitUses)tokens.push(p.name+' · field kit worn');}
      if(p.support?.departed){tokens.push(p.support.name+' returned to town');delete p.support;}
    }
  }
  // The sign travels with the colony. Its six signatures survive a move, a
  // change of survivor or a full Journal. Only the daily cap uses member IDs.
  const signWork=[
    ['Brass strips','Bob lays six bent lengths of brass on the counter. “That’s the whole frame,” he says. “Mind the nails.”'],
    ['New frame','The last corner fits. For the first time in years the wind can’t knock the sign against its post.'],
    ['Enamel','Under three coats of brown paint, somebody finds the original color. A jar of it still sits behind the paint cans.'],
    ['Fresh lettering','A red thumbprint dries under the L. Bob catches you looking at it. “Leave it. We’ll know it’s ours.”'],
    ['Glass tubes','The tubes arrive in a suitcase, each letter wrapped in a different shirt. The screws are buttoned into a breast pocket.'],
    ['Lights on','The red letters come on all at once. Out on the road, a driver gives two short taps on the horn. Bob waves until the taillights disappear.']
  ];
  // A county circuit remembers delivered crates, never a second copy of the
  // motel inventory. Old dispatches have no split and keep their full load.
  const stops=[
    {place:'East Terminal',letter:'We burned the benches our first winter here. There’s a new one on Platform Two. I sat on it all through lunch.'},
    {place:'Little Diamond',letter:'Tell Bob the bulbs work. We finally played the ninth inning. Ask him if he remembers who was up to bat.'},
    {place:'Mercy Hill',letter:'Mrs. Bell took her first steps today. Straight down the hall to tell us we’d hung the curtains inside out.'},
    {place:'Vale’s',letter:'We put the kettle by the door so we’d hear the next truck. Come inside for a cup this time, will you?'}
  ];
  const loadSize=12;
  function freightPlan(s,free){
    const c=s.colony,day=date(s),f=c.freight,sent=f?.sent||0;
    const count=s.survivors.filter(p=>p.condition!=='Lost').length+(s.departures||[]).filter(row=>row.day===day).length;
    const reserve=Math.max(21,7*baseBill(count,count)),cost=5;
    const pause=!f||campLost(s)?'Find shelter first.':broken(s,'depot')?'Repair Bob’s depot first.':
      c.shortageStreak||c.town.short.length?'Clear shortages and cover a full night first.':
      c.shelter<3?'Restore shelter to 3 first.':free<reserve?'Keep '+reserve+' available supplies in reserve.':'';
    const reason=pause||(f.day===day?'The motel sent today’s truck. Next one at midnight.':
      free<reserve+cost?'Need '+(reserve+cost-free)+' more supplies to fill the truck and keep the reserve.':'');
    const deliveries=Math.floor(sent/loadSize);
    return {day,sent,free,reserve,cost,reason,ready:!pause,visible:!!f&&(!pause||sent>0),
      target:[day,sent,free,reserve].join('/'),stops,loadSize,deliveries,stop:deliveries%stops.length,packed:sent%loadSize};
  }
  function creditFreight(s,amount,tokens){
    const c=s.colony,f=c.freight,stop=Math.floor(f.sent/loadSize)%stops.length;
    const left=loadSize-f.sent%loadSize;
    f.sent+=amount;
    const delivered=amount>=left;
    tokens.push('County freight +'+amount);
    if(delivered){
      c.town.favors++;
      tokens.push(stops[stop].place+' · +1 favor');
    }
    return {amount,stop,delivered,sent:f.sent};
  }
  function splitFreight(s,r,gross,tokens){
    if(!r.freightCap||gross<=r.freightCap)return gross;
    r.freight=creditFreight(s,gross-r.freightCap,tokens);
    return r.freightCap;
  }
  function roadSign(s,who,free){
    const c=s.colony,day=date(s),sign=c.roadSign,payments=sign?.payments||[],paid=payments.length;
    // Hold the full cost even if everyone works and no credits come in.
    // The caller has already subtracted all outstanding crew reservations.
    const count=s.survivors.filter(p=>p.condition!=='Lost').length+(s.departures||[]).filter(row=>row.day===day).length;
    const reserve=2*baseBill(count,count),cost=5,done=paid>=signWork.length;
    const established=c.shelter>=5&&c.garden>=2&&c.filter;
    const reason=done?'The roadside sign is finished.':
      campLost(s)?'Find shelter first.':broken(s,'depot')?'Repair Bob’s depot first.':
      c.shortageStreak||c.town.short.length?'Clear shortages and cover a full night first.':
      !established?'Finish the garden, install the filter and restore shelter to 5.':
      sign?.day===day&&sign.daily.includes(who)?'You already paid today. Come back after midnight.':
      free<reserve+cost?'Keep '+reserve+' supplies for two nights. Need '+(reserve+cost-free)+' more to pay.':'';
    return {day,reserve,cost,done,reason,payments,visible:!!(established||paid),
      total:signWork.length*cost,next:signWork[paid]?.[0],target:[day,paid,free,reserve].join('/')};
  }
  function act(s,a,free,record){
    const t=s.colony.town,p=s.survivors.find(v=>v.id===a.playerId),key=a.target||'';
    if(!p||p.condition!=='Ready'||campLost(s))throw Error('A ready survivor and a standing camp are required.');
    if(globalThis.VacancyRaids?.busy(s,p.id))throw Error('Finish the raid or withdraw before using town services.');
    if(Object.values(s.runs).some(r=>r.crew.some(v=>v.playerId===p.id)||r.assistants.includes(p.id)))throw Error('Finish your assignment or withdraw before using town services.');
    const spend=n=>{if(p.salvage<n)throw Error('Earn '+n+' personal scrap before doing that.');p.salvage-=n;};
    const contribute=source=>{
      if(source==='personal')spend(1);
      else if(source==='shared'){if(free<1)throw Error('No unpledged supplies are available.');s.colony.supplies--;}
      else throw Error('Choose scrap or shared supplies.');
    };
    const requireDepot=()=>{if(broken(s,'depot'))throw Error('Repair Bob’s depot first.');};
    const requireOpen=id=>{if(!open(s,id))throw Error('Restore the '+place(id).supply+' delivery first.');};
    if(a.project!==undefined&&['repair','pledge'].includes(a.verb)&&a.project!==projectKey(s,key.split('/')[0])){
      throw Error('The project changed. Check the new cost before paying. No payment was taken.');
    }
    let note;
    switch(a.verb){
      case 'freight':{
        const plan=freightPlan(s,free);
        if(plan.reason)throw Error(plan.reason);
        if(key!==plan.target)throw Error('The freight order changed. Check the new balance before sending.');
        s.colony.supplies-=plan.cost;
        s.colony.freight.day=plan.day;
        const tokens=['−'+plan.cost+' shared supplies',(free-plan.cost)+' available'];
        const delivery=creditFreight(s,plan.cost,tokens);
        const stop=stops[delivery.stop].place;
        note='County freight · '+p.name+' sent '+plan.cost+' supplies';
        record(s,'town','County freight',delivery.delivered?'Delivered':'Packed',
          delivery.delivered?'A folded note comes back from '+stop+' on the empty truck.':
            p.name+' marks the crates for '+stop+'. Bob counts the stack again and chalks the number on the door.',
          tokens,'One shipment from motel stores per day. Every '+loadSize+' crates earn the motel a favor.',[p.name]);
        s.reports[0].freight=delivery;
        s.reports[0].crewKeys=[p.keyNo];
        break;
      }
      case 'roadSign':{
        const plan=roadSign(s,p.id,free);
        if(plan.reason)throw Error(plan.reason);
        if(key!==plan.target)throw Error('The depot balance or sign changed. Review the cost again.');
        const sign=s.colony.roadSign??={payments:[]};
        if(sign.day!==plan.day){sign.day=plan.day;sign.daily=[];}
        sign.daily.push(p.id);
        s.colony.supplies-=plan.cost;
        const [step,story]=signWork[sign.payments.length];
        const tally=(sign.payments.length+1)*plan.cost+' / '+plan.total;
        note='Roadside sign · '+step+' · −'+plan.cost+' shared supplies';
        record(s,'town','The roadside sign',step,story,['−'+plan.cost+' shared supplies',tally+' paid',free-plan.cost+' available'],
          p.name+' signed for the work at Bob’s depot. The sign stays with the motel and gives no bonuses.',[p.name]);
        sign.payments.push(signature(s,p,step));
        break;
      }
      case 'listen':return listen(s,p,record);
      case 'decision':{
        requireOpen('bar');
        const [id,choice]=key.split('/');
        if(key!==id+'/'+choice||t.decisions[id]!=='open'||!['favor','stock'].includes(choice))throw Error('This question has already been settled.');
        const v=decisions[id],favor=choice==='favor';
        t.decisions[id]=choice;
        if(favor){t.standing[id]=(t.standing[id]||0)+1;t.favors=(t.favors||0)+1;}
        else {s.colony.supplies+=3;s.colony.awareness++;}
        note=v[0]+' · '+v[favor?1:2]+(favor?' · +1 favor':'');
        record(s,'town',v[0],'Decision',v[favor?3:4],favor?['Local standing +1','+1 favor']:['+3 shared supplies','Notoriety +1'],p.name+' made the decision at The Ice Machine.',[p.name]);
        (t.signatures??={})[id]=signature(s,p,choice);
        break;
      }
      case 'passbook':
        requireOpen('bar');
        if(t.passbook!=='held'||!['return','keep'].includes(key))throw Error('The passenger list has already been settled.');
        if(key==='keep'&&p.salvage>97)throw Error('Make room for 2 scrap before keeping the list.');
        t.passbook=key;
        if(key==='return'){
          t.leads.waterway=s.minute+2880;s.colony.trust++;t.favors=(t.favors||0)+1;
          note='Returned the list · +1 favor and a water run at Six Bells.';
          record(s,'town','The passenger list','Returned',reportText.list,['+1 favor','Ferry trust +1','Water run at Six Bells'],p.name+' returned the passenger list.',[p.name]);
        }
        else {
          p.salvage+=2;s.colony.trust--;
          note='Kept the passenger list for leverage. Ferry trust fell by one.';
          record(s,'town','The passenger list','Kept',
            'The ferryman watches the list go into the desk drawer. He takes the spare water can off the landing.',
            [p.name+' · +2 scrap','Ferry trust −1'],p.name+' kept the list on behalf of the motel and pocketed the scrap.',[p.name]);
        }
        (t.passbooks??=[]).unshift(signature(s,p,key));
        t.passbooks.length=Math.min(t.passbooks.length,24);
        break;
      case 'give':
        if(depotStock(key))requireDepot();
        if(!goods.includes(key)||!p.goods[key])throw Error('You have no crate of that type.');
        if(!t.short.includes(key)&&t.stock[key]>=capacity(s,key))throw Error('Storage is full. Keep this crate for now.');
        p.goods[key]--;note='Donated 1 '+key+' · '+deliver(s,key);break;
      case 'repair':{
        if(!['depot/personal','depot/shared'].includes(key)||Object.keys(a).some(k=>!['type','playerId','verb','target','budget','project'].includes(k)))throw Error('Choose a depot repair contribution.');
        if(!broken(s,'depot'))throw Error('The depot needs no repairs.');
        const repair=t.damage.depot,source=key.split('/')[1];
        contribute(source);
        repair.paid++;
        note='Depot repairs · '+repair.paid+'/'+repair.cost+' · '+(source==='personal'?'1 scrap':'1 shared supply');
        if(repair.paid===repair.cost){
          delete t.damage.depot;
          for(const id of Object.keys(t.pending))t.pending[id]=calendar.next(s.minute,s);
          for(const k of goods){
            const take=Math.min(t.overflow[k],Math.max(0,capacity(s,k)-t.stock[k]));
            t.overflow[k]-=take;t.stock[k]+=take;
          }
          note='Depot repaired · '+repair.cost+'/'+repair.cost+' paid';
          record(s,'town','Bob’s depot','Repaired','Bob rolls up the shutter and checks the crates against his list.',['Level '+t.levels.depot+' restored','Building projects resumed'],repair.cost+' scrap and shared supplies covered the repairs.',[p.name]);
        }
        break;
      }
      case 'pledge':{
        requireDepot();
        const [id,source]=key.split('/');
        const b=place(id);if(!b||key!==id+'/'+source||!['personal','shared'].includes(source))throw Error('Choose a building and a funding source.');
        if(id==='perimeter'&&(!s.fronts||!a.project))throw Error('Review the perimeter payment first.');
        const need=projectCost(s,id);
        if(!need||t.pending[id])throw Error('This project is already funded.');
        const slots=staffed(s,'depot')>=3?2:1;
        if(!t.work[id]&&Object.values(t.work).filter(Boolean).length>=slots)throw Error('Finish an active project first.');
        if(t.work[id]===need-1&&level(s,id)===4&&!t.found[id])throw Error('Recover the '+b.signature+' before the final contribution.');
        contribute(source);
        t.work[id]=(t.work[id]||0)+1;
        if(t.work[id]>=need)t.pending[id]=calendar.next(s.minute,s);
        note=b.name+' · '+t.work[id]+'/'+need+' funded from '+source+' stock';break;
      }
      case 'buy':requireOpen('trade');note=globalThis.VacancyShop.buy(s,p,key);break;
      case 'trade':{
        requireOpen('trade');const h=period(s);
        if(t.tradeAt!==h){t.tradeAt=h;t.tradeCount=0;}
        if(t.tradeCount>=tradeLimit(s))throw Error('The supply exchange reopens at the next refill.');
        spend(rate(s));t.tradeCount++;s.colony.supplies++;note='Traded scrap for one shared supply';break;
      }
      case 'kit':{
        requireOpen('armory');
        if(key==='make'&&!p.items.includes(kit)){spend(5);p.items.push(kit);p.kitUses=maxUses(s,p);note='Issued a new field kit';}
        else if(key==='repair'&&p.items.includes(kit)&&level(s,'armory')>=2&&p.kitUses<maxUses(s,p)){spend(1);p.kitUses=maxUses(s,p);note='Restored the field kit';}
        else if(key==='fit'&&p.items.includes(kit)&&!p.fitted&&level(s,'armory')>=3){spend(3);p.fitted=true;p.kitUses=maxUses(s,p);note='Fitted two additional kit uses';}
        else throw Error('This field kit service is unavailable.');
        break;
      }
      case 'store':
        requireOpen('armory');
        if(!equipment.includes(key)||!p.items.includes(key)||t.rack.length>=level(s,'armory')+1)throw Error('The item or a free rack is unavailable.');
        t.rack.push({name:key,uses:key===kit?p.kitUses:0,fitted:key===kit&&!!p.fitted});
        p.items=p.items.filter(v=>v!==key);
        if(key===kit){p.kitUses=0;p.fitted=false;}
        note='Deposited '+key;break;
      case 'claim':{
        requireOpen('armory');
        const i=t.rack.findIndex(v=>v.name===key);
        if(i<0||p.items.includes(key))throw Error('That item cannot be issued right now.');
        const [item]=t.rack.splice(i,1);
        p.items.push(key);
        if(key===kit){p.kitUses=item.uses;p.fitted=item.fitted;}
        note='Withdrew '+key;break;
      }
      case 'invite':{
        requireOpen('housing');
        const guest=availableResidents(s).find(g=>g.id===key);
        if(!guest||p.support)throw Error('Choose an available companion.');
        p.support={...guest,stat:guest.strength,until:period(s)+2};note=guest.name+' agreed to help';break;
      }
      case 'hire':
        requireOpen('bar');
        if(!t.offer||p.support||t.offer.until<=period(s))throw Error('The visitor has left.');
        spend(t.offer.fee);p.support=t.offer;t.offer=null;note=p.support.name+' reserved for one expedition';break;
      case 'release':release(s,p);note='Released the escort';break;
      default:throw Error('Unknown town service.');
    }
    if(p.escortRefund)refund(p);
    log(s,p.name,note);
  }
  globalThis.VacancyWorld={log,decisions,signedBy,brief,fieldReport,reportText,facilities,goods,place,level,open,broken,damage,repairCost,capacity,period,projectCost,projectKey,rumorLimit,rate,tradeLimit,kit,equipment,maxUses,availableResidents,claim,init,refill,relocate,missions,campMissions,visible,resolve,deliver,bill,charge,bonus,release,finish,roadSign,freightPlan,splitFreight,act};
})();
