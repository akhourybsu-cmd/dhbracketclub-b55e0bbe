// Shared by the colony host and the local practice table. Only the host rolls for a club.
(() => {
  'use strict';
  const W=globalThis.VacancyWorld,L=globalThis.VacancyLoot;
  const threshold=4, watchMinutes=360, raidMinutes=60, cooldown=1440;
  const bases=[
    ['bandit-0','Intelligence',8,4],
    ['bandit-2','Dexterity',10,6],
    ['regime-0','Strength',12,9]
  ].map(([id,stat,target,loot])=>{
    const {name,place}=globalThis.VacancyCounty.find(f=>f.id===id);
    return {id,name,place,stat,target,loot};
  });
  const home={name:'Motel watch',place:'Motel',stat:'Composure',target:8};
  const events=s=>[s.colony.town.defense,s.colony.town.raid].filter(Boolean);
  const member=(event,id)=>event?.crew.find(row=>row.playerId===id);
  const busy=(s,id)=>events(s).find(event=>member(event,id));
  const reserved=(s,id)=>events(s).some(event=>event.crew.some(row=>row.support===id));
  function watch(s,record){
    const c=s.colony,t=c.town;
    if(c.displaced||t.defense||c.awareness<threshold)return;
    t.defense={...home,bell:!!t.fixtures.bell,id:'watch-'+(++s.seq),mode:'defense',endsAt:s.minute+watchMinutes,crew:[]};
    record(s,'defense','Tracks at the motel','Incoming raid',
      'Someone followed the last crew home. The night clerk needs volunteers at the gate.',
      ['6 hours to defend','No energy needed'],'Four marks of notoriety drew the patrol.');
    s.reports[0].eventId=t.defense.id;
  }
  function reason(s,p,event){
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
  const gearOptions=p=>W.equipment.filter(item=>p.items.includes(item)&&(item!==W.kit||p.kitUses>0))
    .map(item=>({id:item===W.kit?'kit':item,name:item,bonus:item===W.kit?2:1}))
    .concat(['sling','lantern'].filter(id=>p.pack?.[id]).map(id=>({id,name:L.items[id].name,bonus:L.items[id].bonus})));
  const effect=(p,event,stat)=>p.stats[stat]+Number(event.stat===stat);
  const best=(p,event)=>Object.keys(p.stats).reduce((a,b)=>effect(p,event,a)>=effect(p,event,b)?a:b,event.stat);
  function contribution(s,event,p,a){
    const row=member(event,p.id);
    if(!Object.hasOwn(p.stats,a.stat))throw Error('Choose a survivor stat.');
    const gear=a.gear&&gearOptions(p).find(g=>g.id===a.gear);
    if(a.gear&&!gear)throw Error('That equipment is unavailable.');
    const ally=a.support&&helpers(s,p,row).find(g=>g.id===a.support);
    if(a.support&&!ally)throw Error('That companion is already booked or unavailable.');
    if(a.favor!==undefined&&(a.favor!=='yes'||(!row?.favor&&!s.colony.town.favors)))throw Error('No favor available.');
    const points=effect(p,event,a.stat)+(gear?gear.bonus:0)+(ally?1+Number((ally.stat||ally.strength)===a.stat):0)+(a.favor?2:0);
    return {playerId:p.id,name:p.name,stat:a.stat,points,
      ...(gear?{gear:gear.id}:{}),...(ally?{support:ally.id,ally:ally.name}:{}),...(a.favor?{favor:'yes'}:{})};
  }
  function forecast(event,preview){
    const points=event.crew.reduce((n,row)=>n+(preview?.playerId===row.playerId?0:row.points),preview?.points||0)+Number(!!event.bell&&!!(event.crew.length||preview));
    const need=event.target-points;
    return {points,need,odds:Math.max(0,Math.min(6,7-need))/6};
  }
  function act(s,a,free,record){
    const c=s.colony,t=c.town,p=s.survivors.find(v=>v.id===a.playerId);
    if(a.verb==='launch'){
      const base=bases.find(b=>b.id===a.target);
      const error=launchReason(s,p,base,free);
      if(error)throw Error(error);
      c.supplies--;
      const event=t.raid={...base,id:'raid-'+(++s.seq),baseId:base.id,mode:'raid',endsAt:s.minute+raidMinutes,crew:[]};
      event.crew.push(contribution(s,event,p,{stat:best(p,event)}));
      (t.raidedUntil??={})[base.id]=s.minute+cooldown;
      record(s,'raid','Raid · '+base.name,'Crew forming',p.name+' marked '+base.place+' on the county map.',
        ['−1 shared supply','1 hour to join'],'The base will stay on alert for 24 hours.',[p.name]);
      s.reports[0].eventId=event.id;
      return;
    }
    const event=events(s).find(v=>v.id===a.target);
    if(!event||event.endsAt<=s.minute)throw Error('That watch has closed. Check the journal.');
    const error=reason(s,p,event);
    if(error)throw Error(error);
    const old=member(event,p.id);
    if(a.verb==='withdraw'){
      if(!old)throw Error('You haven’t joined this crew.');
      event.crew.splice(event.crew.indexOf(old),1);
      if(old.favor)t.favors++;
      if(p.support&&old.support===p.support.id&&p.support.until<=W.period(s))W.release(s,p);
    }else if(a.verb==='pledge'){
      const row=contribution(s,event,p,a);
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
      const details=[row.stat,row.gear==='kit'?'kit −1':L.items[row.gear]?.name||row.gear,row.ally,row.favor&&'favor −1'].filter(Boolean);
      tokens.push(row.name+' · '+details.join(' + ')+' · '+row.points+' pts');
    }
  }
  function lootLoss(c,free){
    const losses=[];
    const lose=(pile,k,n,label)=>{
      if(n<=0)return;
      const taken=Math.ceil(n/3);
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
  function resolve(s,event,free,die,record){
    const c=s.colony,t=c.town,defending=event.mode==='defense';
    if(!defending&&!event.crew.length){
      delete t.raid;
      record(s,'raid',event.name,'Called off','Everyone withdrew. No one left the motel.',['No loot','No added notoriety'],'The opening supply was already spent.');
      s.reports[0].eventId=event.id;
      return;
    }
    const {points}=forecast(event),{roll,rounding,total}=L.checkedRoll(s,points,die),won=total>=event.target;
    const tokens=event.bell&&event.crew.length?['Night bell +1']:[];
    const finds=[];
    consume(s,event,tokens);
    let story;
    if(defending){
      c.awareness=Math.max(0,c.awareness-threshold);
      story=won?'The truck turns back at the gate. Every crate is accounted for.':'The truck gets past the gate. The crew takes stock at first light.';
      if(won)tokens.unshift('All stores safe');
      else{
        const losses=lootLoss(c,free);
        tokens.unshift(...(losses.length?losses:['No unreserved stores left']));
        if(!W.broken(s,'depot')&&die(s)<=3&&W.damage(s,'depot')){
          tokens.unshift('Depot broken · repair for '+W.repairCost(s,'depot'));
          story+=' Bob finds the loading doors torn off their hinges.';
        }
      }
    }else{
      story=won?'The crew comes home from '+event.place+' with a truckload of provisions.':'The gate stays shut. Word of the raid reaches the patrol.';
      if(won){c.supplies+=event.loot;tokens.unshift('+'+event.loot+' shared supplies');}
      else{c.awareness++;tokens.unshift('Notoriety +1');}
      tokens.push('1 energy per raider');
      for(const row of event.crew){
        const p=s.survivors.find(v=>v.id===row.playerId);
        const id=L.find(s,p,tokens,won);
        if(id)finds.push({playerId:p.id,id});
      }
    }
    delete t[event.mode];
    record(s,event.mode,defending?'Defense · Motel':'Raid · '+event.name,won?(defending?'Held the gate':'Raid won'):'Failure',
      story,tokens,points+' crew'+rounding+' + roll '+roll+' = '+total+' vs '+event.target+'.',event.crew.map(v=>v.name));
    s.reports[0].eventId=event.id;
    if(finds.length)s.reports[0].finds=finds;
  }
  function cancel(s,record){
    for(const event of events(s)){
      s.colony.town.favors+=event.crew.filter(v=>v.favor).length;
      delete s.colony.town[event.mode];
      record(s,event.mode,event.name,'Called off','The camp was evacuated. The crew stood down.',['Pledges released'],'The colony was displaced.');
      s.reports[0].eventId=event.id;
    }
  }
  globalThis.VacancyRaids={threshold,watchMinutes,raidMinutes,bases,home,events,member,busy,reserved,watch,reason,launchReason,helpers,gearOptions,effect,best,contribution,forecast,act,resolve,cancel};
})();
