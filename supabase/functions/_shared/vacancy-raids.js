// The host resolves the roll. The club frame uses these same rules for previews.
(() => {
  'use strict';
  const W=globalThis.VacancyWorld,L=globalThis.VacancyLoot;
  const threshold=4, watchMinutes=360, raidMinutes=60, cooldown=1440;
  // The regular crew can share with the county only above two protected
  // reserves. A guest or a returning player always restores the full haul.
  const repeatDays=5,repeatWins=2;
  const bases=[
    ['bandit-0','Intelligence',8,4,2],
    ['bandit-2','Dexterity',10,6,2],
    ['regime-0','Strength',12,9,3]
  ].map(([id,stat,target,loot,keep])=>{
    const {name,place}=globalThis.VacancyCounty.find(f=>f.id===id);
    return {id,name,place,stat,target,loot,keep};
  });
  const home={name:'Motel watch',place:'Motel',stat:'Composure',target:8};
  // Unlike a county supply run, the municipal archive stays with the motel
  // after its journal pages rotate out. Existing clubs need no save migration.
  const yardId='yard-17';
  const archive=s=>s.colony.town.yard??{won:false,files:{}};
  const atYard=event=>event?.baseId===yardId;
  function sites(s){
    const config=globalThis.VacancySpareData?.tune.yard;
    if(s.north?.yard!==true||!config)return bases;
    const {stat,target,rewardOnce}=config;
    return [...bases,{id:yardId,name:'Yard 17',place:'Municipal Return Yard',stat,target,loot:archive(s).won?0:rewardOnce}];
  }
  // Use the same quote for the site, a prospective volunteer and the final roll.
  // Only human crew members count. The two most recent wins on each survivor
  // survive Journal rollover, without inferring activity from an older save.
  function haul(s,site,playerId){
    const base=bases.find(b=>b.id===(site.baseId||site.id));
    const loot=site.loot||0;
    const launched=site.mode==='raid';
    const free=globalThis.ColonyEngine.availableSupplies(s)-Number(!launched);
    const plan=W.freightPlan(s,free),reserve=2*plan.reserve;
    const limit=(launched?site.haulLimit:base?.keep)||loot;
    const eligible=!!base&&limit<loot&&plan.ready&&free>=reserve;
    const ids=new Set((site.crew||[]).map(row=>row.playerId));
    if(playerId)ids.add(playerId);
    const roll=site.endsAt??s.minute+raidMinutes;
    const regular=ids.size>0&&[...ids].every(id=>{
      const wins=s.survivors.find(p=>p.id===id)?.raidWins||[];
      return wins.filter(at=>at>roll-repeatDays*1440&&at<roll).length>=repeatWins;
    });
    const supplies=eligible&&regular&&ids.size>=2?limit:loot;
    return {loot,supplies,crates:loot-supplies,regular,reserve,eligible,limit};
  }
  function openFiles(s,route){
    const {files}=archive(s);
    return [0,1,2].filter(i=>!Object.hasOwn(files,route*3+i));
  }
  // Fill gaps first. Two members on the same route get different accounts
  // while there are enough unopened files to go around.
  function nextFile(s,event,route){
    const remaining=openFiles(s,route);
    return remaining.find(i=>!event.trails.some(t=>t.route===route&&t.variant===i&&member(event,t.playerId)))??remaining[0]??0;
  }
  const events=s=>[s.colony.town.defense,s.colony.town.raid].filter(Boolean);
  const member=(event,id)=>event?.crew.find(row=>row.playerId===id);
  const busy=(s,id)=>events(s).find(event=>member(event,id));
  const reserved=(s,id)=>events(s).some(event=>event.crew.some(row=>row.support===id));
  function watch(s,record){
    const c=s.colony,t=c.town;
    // An existing watch or crew can take a route without resetting its clock.
    for(const event of events(s))event.trails??=[];
    if(s.fronts?.attack||c.displaced||t.defense||c.awareness<threshold)return;
    t.defense={...home,perimeter:t.levels.perimeter||1,bell:!!t.fixtures.bell,id:'watch-'+(++s.seq),mode:'defense',endsAt:s.minute+watchMinutes,crew:[],trails:[]};
    record(s,'defense','Tracks at the motel','Incoming raid',
      'Someone followed the last crew home. The night clerk needs volunteers at the gate.',
      ['6 hours to defend','No energy needed'],'Four marks of notoriety drew the patrol.');
    s.reports[0].eventId=t.defense.id;
    s.reports[0].site='defense';
  }
  function reason(s,p,event){
    if(globalThis.VacancyFronts?.onWatch(s,p))return 'Leave your defensive post first.';
    if(s.colony.displaced)return 'Rebuild the camp first.';
    if(!p||p.condition!=='Ready')return 'Choose a ready survivor.';
    if(Object.values(s.runs).some(r=>r.crew.some(row=>row.playerId===p.id)||r.assistants.includes(p.id)))return 'Finish or leave your assignment first.';
    const other=busy(s,p.id);
    if(other&&other!==event)return 'You’re already with '+other.name+'.';
    if(event?.mode!=='defense'&&p.energy<1)return 'You need 1 energy to raid.';
    return '';
  }
  function launchReason(s,p,base,free){
    const t=s.colony.town;
    if(!base)return 'Choose a county base.';
    if(base.id===yardId){
      if(s.north?.yard!==true)return 'Follow North Road to the return yard first.';
      if(archive(s).won&&Object.keys(archive(s).files).length===globalThis.VacancySpareData.tune.yard.files)return 'Every file is back at the motel.';
    }
    if(t.defense)return 'Defend the motel first.';
    if(t.raid)return 'The county crew is already out.';
    if(t.raidedUntil?.[base.id]>s.minute)return 'This base is on alert.';
    if(free<1)return 'Set aside 1 shared supply.';
    return reason(s,p);
  }
  function helpers(s,p,row){
    const choices=W.open(s,'housing')?W.availableResidents(s):[];
    if(p.support)choices.unshift(p.support);
    // Keep an already booked resident selectable while revising the pledge.
    const own=s.colony.town.guests.find(g=>g.id===row?.support);
    if(own&&!choices.some(g=>g.id===own.id))choices.push(own);
    return choices;
  }
  const yardGearNames=id=>globalThis.VacancySpareData?.tune.stock.find(item=>item.id===id)?.name;
  const gearLabel=id=>id==='kit'?'Field kit':L.items[id]?.name||yardGearNames(id)||id;
  const gearOptions=(p,event)=>W.equipment.filter(item=>p.items.includes(item)&&(item!==W.kit||p.kitUses>0))
    .map(item=>({id:item===W.kit?'kit':item,name:item,bonus:item===W.kit?2:1}))
    .concat(['sling','lantern'].filter(id=>p.pack?.[id]).map(id=>({id,name:L.items[id].name,bonus:L.items[id].bonus})))
    .concat(atYard(event)?(globalThis.VacancyMarket?.yardGear(p)??[]).map(id=>({id,name:gearLabel(id),bonus:1})):[]);
  const effect=(p,event,stat)=>p.stats[stat]+Number(event.stat===stat);
  const best=(p,event)=>Object.keys(p.stats).reduce((a,b)=>effect(p,event,a)>=effect(p,event,b)?a:b,event.stat);
  function contribution(s,event,p,a){
    const row=member(event,p.id);
    if(!Object.hasOwn(p.stats,a.stat))throw Error('Choose a survivor stat.');
    const gear=a.gear&&gearOptions(p,event).find(g=>g.id===a.gear);
    if(a.gear&&!gear)throw Error('That equipment is unavailable.');
    const ally=a.support&&helpers(s,p,row).find(g=>g.id===a.support);
    if(a.support&&!ally)throw Error('That companion is already booked or unavailable.');
    if(a.favor!==undefined&&(a.favor!=='yes'||(!row?.favor&&!s.colony.town.favors)))throw Error('No favor available.');
    const points=effect(p,event,a.stat)+(gear?gear.bonus:0)+(ally?1+Number((ally.stat||ally.strength)===a.stat):0)+(a.favor?2:0);
    return {playerId:p.id,name:p.name,stat:a.stat,points,
      ...(gear?{gear:gear.id}:{}),...(ally?{support:ally.id,ally:ally.name}:{}),...(a.favor?{favor:'yes'}:{})};
  }
  // One side trip per survivor per event, independent of the editable pledge.
  // Leaving benches a trip, so withdrawing cannot redraw an encounter or a coin.
  const trail=(event,id)=>event.trails?.find(v=>v.playerId===id);
  function mixer(key){
    let code=2166136261;
    for(let i=0;i<key.length;i++)code=Math.imul(code^key.charCodeAt(i),16777619);
    code=Math.imul(code^(code>>>16),0x7feb352d);
    code=Math.imul(code^(code>>>15),0x846ca68b);
    return (code^(code>>>16))>>>0;
  }
  function challenge(trip,choice){
    const kinds=['relay','cargo','signal'];
    const slot=(trip.seed%3+choice*(1+((trip.seed>>>8)%2)))%3;
    return {kind:kinds[slot],seed:mixer(trip.seed+'/'+choice)};
  }
  function explore(s,event,p,a){
    if(!member(event,p.id))throw Error('Join the crew before taking a route.');
    if(!['0','1','2'].includes(a.route))throw Error('Unknown route.');
    const route=Number(a.route),trip=trail(event,p.id);
    if(a.verb==='explore'){
      if(trip)throw Error('You already chose a route for this crew.');
      const seed=mixer([s.colony.established,event.id,event.endsAt,p.id,route].join('/'));
      const variant=atYard(event)?nextFile(s,event,route):mixer('scene/'+seed)%3;
      event.trails.push({playerId:p.id,route,seed,variant});
      return;
    }
    if(!trip||trip.route!==route||!['0','1'].includes(a.choice))throw Error('Choose a path on your route.');
    if(trip.points)throw Error('You already finished this route.');
    const choice=Number(a.choice),task=challenge(trip,choice);
    if(typeof a.answer!=='string'||!/^[0-9]{1,48}$/.test(a.answer)||
      !globalThis.VacancyRaidPuzzles.valid(task.kind,task.seed,a.answer))throw Error('Check your puzzle before sending it.');
    // The private roll state is never sent to the browser. Domain separation
    // keeps the gamble from drawing or revealing the next mission die.
    const heads=mixer('crossing/'+s.rng+'/'+trip.seed)>=0x80000000;
    trip.choice=choice;
    trip.points=atYard(event)?2:route!==0?1:choice===0?2:heads?3:1;
  }
  function activeTrails(event){
    const joined=new Set(event.crew.map(v=>v.playerId));
    return (event.trails||[]).filter(v=>v.points&&joined.has(v.playerId));
  }
  const sweep=trips=>new Set(trips.map(v=>v.route)).size===3;
  function forecast(event,preview){
    const crew=preview?[...event.crew.filter(row=>preview.playerId!==row.playerId),preview]:event.crew;
    const paths=new Map((event.trails||[]).map(t=>[t.playerId,t.points||0]));
    const points=crew.reduce((n,row)=>n+row.points+(paths.get(row.playerId)||0),crew.length?Number(!!event.bell)+Number(event.mode==='defense'&&event.perimeter>=4):0);
    const need=event.target-points;
    return {points,need,odds:Math.max(0,Math.min(6,7-need))/6};
  }
  // Confirm the terms shown on the button. Reading a report or adding more
  // supplies above the reserve shouldn't invalidate another phone's preview.
  function booking(s,site,p,proposal,issued=s.minute){
    const live=!!site.mode;
    const pledge=row=>row?[row.stat,row.points,row.gear,row.support,row.favor]:null;
    const q=haul(s,site,p.id);
    const split=q.regular&&(q.eligible||site.haulLimit)?[q.limit,q.eligible,q.crates,q.reserve]:null;
    return issued+'/'+JSON.stringify([p.keyNo,site.id,site.target,site.loot,
      live?site.endsAt:s.colony.town.raidedUntil?.[site.id],
      pledge(live&&member(site,p.id)),pledge(proposal),live?forecast(site).points:null,
      live?forecast(site,proposal).points:proposal.points,split]);
  }
  function checkBooking(s,site,p,proposal,a){
    // Pre-update clients have no preview token. The server always calculates
    // the real contribution and settlement, including on a revision retry.
    if(a.booking===undefined)return;
    const issued=Number(a.booking.split('/')[0]);
    if(!Number.isSafeInteger(issued)||issued>s.minute||s.minute-issued>=raidMinutes||
       a.booking!==booking(s,site,p,proposal,issued)){
      throw Error('The plan changed or expired. Review the odds and rewards, then try again.');
    }
  }
  function act(s,a,free,record){
    const c=s.colony,t=c.town,p=s.survivors.find(v=>v.id===a.playerId);
    if(a.verb==='launch'){
      const base=sites(s).find(b=>b.id===a.target);
      const error=launchReason(s,p,base,free);
      if(error)throw Error(error);
      const first=contribution(s,{...base,crew:[]},p,{stat:best(p,base)});
      checkBooking(s,base,p,first,a);
      // Never divert a load promised in full on launch (including legacy trips).
      const quote=haul(s,base,p.id);
      c.supplies--;
      const event=t.raid={...base,id:'raid-'+(++s.seq),baseId:base.id,mode:'raid',endsAt:s.minute+raidMinutes,crew:[],trails:[]};
      if(quote.eligible)event.haulLimit=quote.limit;
      event.crew.push(first);
      (t.raidedUntil??={})[base.id]=s.minute+cooldown;
      record(s,'raid','Raid · '+base.name,'Crew forming',p.name+' marked '+base.place+' on the county map.',
        ['−1 shared supply','1 hour to join'],'The base will stay on alert for 24 hours.',[p.name]);
      s.reports[0].eventId=event.id;
      s.reports[0].site=event.baseId||'defense';
      return;
    }
    const event=events(s).find(v=>v.id===a.target);
    if(!event||event.endsAt<=s.minute)throw Error('That watch has closed. Check the journal.');
    const error=reason(s,p,event);
    if(error)throw Error(error);
    const old=member(event,p.id);
    if(a.verb==='explore'||a.verb==='solve')return explore(s,event,p,a);
    if(a.verb==='withdraw'){
      if(!old)throw Error('You haven’t joined this crew.');
      event.crew.splice(event.crew.indexOf(old),1);
      if(old.favor)t.favors++;
      if(p.support&&old.support===p.support.id&&p.support.until<=W.period(s))W.release(s,p);
    }else if(a.verb==='pledge'){
      const row=contribution(s,event,p,a);
      checkBooking(s,event,p,row,a);
      if(old?.support&&old.support!==row.support&&p.support?.id===old.support&&p.support.until<=W.period(s))W.release(s,p);
      t.favors+=Number(!!old?.favor)-Number(!!row.favor);
      if(old)event.crew[event.crew.indexOf(old)]=row;
      else event.crew.push(row);
    }else throw Error('Unknown raid action.');
  }
  function consume(s,event,tokens){
    for(const row of event.crew){
      const p=s.survivors.find(v=>v.id===row.playerId);
      if(event.mode==='raid')p.energy--;
      if(row.gear==='kit')p.kitUses--;
      if(row.support&&p.support?.id===row.support)delete p.support;
      const details=[row.stat,row.gear==='kit'?'kit −1':gearLabel(row.gear),row.ally,row.favor&&'favor −1'].filter(Boolean);
      tokens.push(row.name+' · '+details.join(' + ')+' · '+row.points+' pts');
    }
  }
  function lootLoss(c,free,level){
    const losses=[];
    const lose=(pile,k,n,label)=>{
      if(n<=0)return;
      const taken=Math.ceil(n/(k==='supplies'&&level>=2?4:3));
      pile[k]-=taken;losses.push('−'+taken+' '+label);
    };
    lose(c,'supplies',free,'shared supplies');
    for(const k of W.goods){
      for(const key of ['stock','overflow']){
        const pile=c.town[key];
        lose(pile,k,pile[k],k+(key==='overflow'?' in overflow':''));
      }
    }
    return losses;
  }
  // A patrol already at the motel owns its four marks until the watch rolls.
  const extraMarks=s=>Math.max(0,s.colony.awareness-(s.colony.town.defense?threshold:0));
  function payTrails(s,trips,won,tokens){
    const c=s.colony;
    for(const trip of trips){
      const p=s.survivors.find(v=>v.id===trip.playerId);
      const reward=trip.route*2+trip.choice;
      if(reward===2&&won){
        c.supplies++;
        tokens.push(p.name+' · +1 shared supply');
      }
      if(reward===3){
        if(p.salvage>=99)tokens.push(p.name+' · Scrap full');
        else L.scrap(p,1,tokens);
      }
      if(reward===4){
        if(extraMarks(s)>0){
          c.awareness--;
          tokens.push(p.name+' · Notoriety −1');
        }else tokens.push(p.name+' · No tracks left to clear');
      }
      if(reward===5&&won){
        c.town.favors++;
        tokens.push(p.name+' · +1 favor');
      }
    }
    if(won&&sweep(trips)){
      c.supplies+=2;
      tokens.push('All three routes · +2 shared supplies');
    }
  }
  function fileAccounts(s,event,trips,won,tokens){
    const t=s.colony.town,book=t.yard??={won:false,files:{}};
    if(won&&!book.won){
      book.won=true;book.wonAt=s.minute;
      s.colony.supplies+=event.loot;
      tokens.unshift('+'+event.loot+' shared supplies · First win');
    }else if(!won){
      s.colony.awareness++;
      tokens.unshift('Notoriety +1');
    }
    // A checked route contributes its account even on a failed roll, but
    // only for a raider who stayed on the crew. Keep the first decision.
    for(const trip of trips){
      const index=trip.route*3+trip.variant;
      if(Object.hasOwn(book.files,index))continue;
      book.files[index]=trip.choice;
      (book.filedAt??={})[index]=s.minute;
      tokens.push('Filed · '+globalThis.VacancySpareData.yard.routes[trip.route].encounters[trip.variant].title);
    }
    tokens.push('1 energy per raider','Archive · '+Object.keys(book.files).length+'/9');
    return won?globalThis.VacancySpareData.yard.won:globalThis.VacancySpareData.yard.lost;
  }
  function resolve(s,event,free,die,record){
    const c=s.colony,t=c.town,defending=event.mode==='defense';
    if(!defending&&!event.crew.length){
      delete t.raid;
      record(s,'raid',event.name,'Called off','Everyone withdrew. No one left the motel.',['No loot','No added notoriety'],'The opening supply was already spent.');
      s.reports[0].eventId=event.id;
      s.reports[0].site=event.baseId||'defense';
      return;
    }
    const {points}=forecast(event),{roll,rounding,credit,total}=L.checkedRoll(s,points,die),won=total>=event.target;
    const tokens=event.bell&&event.crew.length?['Night bell +1']:[];
    if(defending&&event.perimeter>=4&&event.crew.length)tokens.push('Gatehouse +1');
    const finds=[];
    consume(s,event,tokens);
    const trips=activeTrails(event);
    let story;
    if(defending){
      c.awareness=Math.max(0,c.awareness-threshold);
      story=won?'The truck turns back at the gate. Every crate is accounted for.':'The truck gets past the gate. The crew takes stock at first light.';
      if(won)tokens.unshift('All stores safe');
      else{
        const losses=lootLoss(c,free,event.perimeter);
        tokens.unshift(...(losses.length?losses:['No unreserved stores left']));
        if(!W.broken(s,'depot')&&die(s)<=(event.perimeter>=3?2:3)&&W.damage(s,'depot')){
          tokens.unshift('Depot broken · repair for '+W.repairCost(s,'depot'));
          story+=' Bob finds the loading doors torn off their hinges.';
        }
      }
    }else if(atYard(event)){
      story=fileAccounts(s,event,trips,won,tokens);
    }else{
      story=won?'The crew comes home from '+event.place+' with a truckload of provisions.':'The gate stays shut. Word of the raid reaches the patrol.';
      if(won){
        const reward=haul(s,event);
        if(reward.crates)event.freightCap=reward.supplies;
        const supplies=W.splitFreight(s,event,event.loot,tokens);
        c.supplies+=supplies;
        if(event.freight)event.freight.supplies=supplies;
        tokens.unshift('+'+supplies+' shared supplies');
        if(event.crew.length>=2)for(const row of event.crew){
          const survivor=s.survivors.find(p=>p.id===row.playerId);
          survivor.raidWins=[...survivor.raidWins||[],event.endsAt].slice(-repeatWins);
        }
      }
      else{c.awareness++;tokens.unshift('Notoriety +1');}
      tokens.push('1 energy per raider');
      for(const row of event.crew){
        const p=s.survivors.find(v=>v.id===row.playerId);
        const id=L.find(s,p,tokens,won);
        if(id)finds.push({playerId:p.id,id,keyNo:p.keyNo,tokenIndex:tokens.length-1});
      }
    }
    delete t[event.mode];
    if(!atYard(event))payTrails(s,trips,won,tokens);
    record(s,event.mode,defending?'Defense · Motel':'Raid · '+event.name,won?(defending?'Held the gate':'Raid won'):'Failure',
      story,tokens,points+' crew'+rounding+' + roll '+roll+' = '+total+' vs '+event.target+'.',event.crew.map(v=>v.name));
    linkCrew(s,event);
    if(event.freight)s.reports[0].freight=event.freight;
    s.reports[0].raidResult={roll,points,credit,total,target:event.target,
      trails:trips.map(({playerId,route,variant,choice,points})=>({
        name:member(event,playerId).name,route,variant,choice,points
      }))};
    if(finds.length)s.reports[0].finds=finds;
  }
  function linkCrew(s,event){
    s.reports[0].eventId=event.id;
    s.reports[0].site=event.baseId||'defense';
    s.reports[0].crewKeys=event.crew.map(row=>s.survivors.find(p=>p.id===row.playerId)?.keyNo??null);
  }
  function cancel(s,record){
    for(const event of events(s)){
      const returned=event.crew.filter(v=>v.favor).length;
      s.colony.town.favors+=returned;
      delete s.colony.town[event.mode];
      const tokens=['Pledges released'];
      if(returned)tokens.push(returned+(returned===1?' shared favor returned':' shared favors returned'));
      record(s,event.mode,event.name,'Called off','The camp was evacuated. The crew stood down.',tokens,'The colony was displaced.',event.crew.map(v=>v.name));
      linkCrew(s,event);
    }
  }
  globalThis.VacancyRaids={repeatDays,repeatWins,haul,booking,threshold,watchMinutes,raidMinutes,bases,sites,archive,openFiles,atYard,yardId,home,events,member,busy,reserved,watch,reason,launchReason,helpers,gearOptions,gearLabel,effect,best,contribution,forecast,trail,activeTrails,extraMarks,sweep,challenge,act,resolve,cancel};
})();
