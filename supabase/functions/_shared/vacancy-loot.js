// Personal effects stay in the survivor's pack. Installed gear belongs to the motel.
(() => {
  'use strict';
  const healthCap=4, skillCap=4;
  const items={
    mint:{name:'Peppermint tin',kind:'energy',energy:1,price:2,desc:'Restore 1 energy.'},
    coffee:{name:'Diner coffee',kind:'energy',energy:2,price:3,desc:'Restore 2 energy.'},
    meal:{name:'Packed lunch',kind:'energy',energy:3,price:5,desc:'Restore 3 energy.'},
    tonic:{name:'Road tonic',kind:'energy',energy:4,price:6,desc:'Restore 4 energy.'},
    bandage:{name:'First aid roll',kind:'heal',price:2,desc:'Recover 2 health.'},
    map:{name:'Route notes',kind:'buff',price:4,desc:'+1 to your skill on every check of your next risky mission.'},
    padding:{name:'Quilted lining',kind:'buff',price:3,desc:'Prevent one wound on your next risky mission.'},
    sling:{name:'Watchman’s sling',kind:'gear',bonus:2,desc:'Pledge for +2 on a watch or raid. Reusable.'},
    lantern:{name:'Keeper’s lantern',kind:'gear',bonus:3,price:35,desc:'Legendary · Pledge for +3 on a watch or raid. Reusable.'},
    winch:{name:'Yard winch',kind:'fixture',desc:'Install at the depot to speed up future shifts for everyone.'},
    bell:{name:'Night bell',kind:'fixture',desc:'Install at the office for +1 to future defenses with volunteers.'}
  };
  for(const [id,item] of Object.entries(items))item.art=id;
  const provisions=['mint','coffee','meal','tonic','bandage','map','padding'];
  const equipment=['sling','winch','bell'];
  function init(s){
    // Existing whole skill credits retain their value when converted to quarter steps.
    for(const p of s.survivors){
      if(p.maxEnergy==null){p.maxEnergy=4;p.points=(p.points||0)*4;}
      p.health??=healthCap;
      p.pack??={};
      p.prepared??={};
    }
    s.colony.town.fixtures??={};
    // Keep finds on their own stream so they cannot change the next expedition roll.
    s.lootSeed??=(s.rng^0x53b4ec01)>>>0;
    return s;
  }
  function next(s){
    s.lootSeed=(Math.imul(s.lootSeed,1664525)+1013904223)>>>0;
    return s.lootSeed/4294967296;
  }
  function canGive(p,id){
    if(!Object.hasOwn(items,id))return false;
    return (p.pack?.[id]||0)<(['gear','fixture'].includes(items[id].kind)?1:9);
  }
  function give(p,id){
    if(!canGive(p,id))return false;
    p.pack??={};
    p.pack[id]=(p.pack[id]||0)+1;
    return true;
  }
  function useReason(s,p,id){
    const item=items[id];
    if(!Object.hasOwn(items,id)||!p?.pack?.[id])return 'This item is no longer in your pack.';
    if(p.condition!=='Ready')return 'Return to the motel first.';
    if(item.kind==='gear')return 'Choose this gear when you pledge.';
    // Six Fronts lets a crew use portable supplies on the road. Fixtures
    // still need a free installer. Keep the old rules for unopened colonies.
    if(!s.fronts||item.kind==='fixture'){
      if(globalThis.VacancyFronts?.onWatch(s,p))return 'Leave your defensive post before installing a fixture.';
      if(globalThis.VacancyRaids.busy(s,p.id)||Object.values(s.runs).some(r=>r.crew.some(row=>row.playerId===p.id)||r.assistants.includes(p.id)))return 'Finish or leave your assignment first.';
    }
    if(item.kind==='energy'&&p.energy>=p.maxEnergy)return 'Energy full';
    if(item.kind==='heal'&&p.health>=healthCap)return 'Health full';
    if(item.kind==='buff'&&p.prepared[id])return 'Already packed';
    if(item.kind==='fixture'){
      if(s.colony.displaced)return 'Settle at a motel first.';
      if(s.colony.town.fixtures[id])return 'Already installed';
      if(id==='winch'&&!globalThis.VacancyWorld.open(s,'depot'))return 'Reopen the depot first.';
    }
    return '';
  }
  function use(s,p,id,record){
    const why=useReason(s,p,id);
    if(why)throw Error(why);
    const item=items[id];
    if(item.kind==='energy')p.energy=Math.min(p.maxEnergy,p.energy+item.energy);
    if(item.kind==='heal')p.health=Math.min(healthCap,p.health+2);
    if(item.kind==='buff')p.prepared[id]=true;
    if(item.kind==='fixture'){
      s.colony.town.fixtures[id]=true;
      const story=id==='winch'?'Bob hauls the first crate up the ramp without waking the day crew.':'The desk clerk rings it twice. Even the crew out at the pool can hear it.';
      record(s,'town',item.name,'Installed',story,[id==='winch'?'Faster shifts':'Motel defense +1'],p.name+' donated it to the colony.',[p.name]);
    }
    if(!--p.pack[id])delete p.pack[id];
  }
  function scrap(p,amount,tokens,reason=''){
    const grant=Math.min(amount,99-p.salvage);
    if(grant>0){p.salvage+=grant;tokens.push(p.name+(reason?' · '+reason:'')+' · +'+grant+' scrap');}
  }
  function find(s,p,tokens,won){
    const chance=next(s);
    if(chance>=(won ? .60 : .35))return;
    const pool=chance<(won ? .12 : .05)?equipment.filter(id=>!s.colony.town.fixtures[id]&&canGive(p,id)):[];
    const options=pool.length?pool:provisions.filter(id=>canGive(p,id));
    if(!options.length){scrap(p,1,tokens);return;}
    const id=options[Math.floor(next(s)*options.length)];
    give(p,id);
    tokens.push(p.name+' · Found '+items[id].name);
    return id;
  }
  const outside=m=>m.tier>1||!!m.signature;
  const weak=p=>p.health<=1;
  const power=(p,stat)=>p.stats[stat]+Number(!!p.prepared.map)-Number(weak(p));
  const describe=(p,stat)=>p.name+' '+stat+' '+p.stats[stat]+(p.prepared.map?' + notes 1':'')+(weak(p)?' − wound 1':'');
  // Check the crew that actually travelled. Camp helpers and withdrawn seats
  // never count. Roles can share a stat while doing different jobs.
  const partnerJob=m=>m.tier===2&&m.difficulty>0&&m.minCrew===1&&m.maxCrew===2;
  const partners=(m,crew)=>partnerJob(m)&&crew.length===2&&
    crew[0].playerId!==crew[1].playerId&&crew[0].role!==crew[1].role&&
    crew.every(row=>m.roles.some(role=>role.id===row.role));
  function finish(s,r,m,result,returnFailed,tokens){
    const finds=[];
    if(!outside(m)||result.outcome==='Closed')return finds;
    const won=result.outcome!=='Failure';
    const bonus=partners(m,r.crew)&&!returnFailed&&
      ['Costly success','Clean success','Exceptional success'].includes(result.outcome);
    for(const row of r.crew){
      const p=s.survivors.find(v=>v.id===row.playerId);
      if(m.difficulty&&(!won||returnFailed)){
        if(row.padded)tokens.push(p.name+' · lining prevented a wound');
        else if(p.health>0){p.health--;tokens.push(p.name+' · −1 health');}
      }
      if(won&&r.pace?.bonus)scrap(p,r.pace.bonus,tokens);
      if(bonus)scrap(p,1,tokens,'Teamwork');
      const id=find(s,p,tokens,won);
      if(id)finds.push({playerId:p.id,id,keyNo:p.keyNo,tokenIndex:tokens.length-1});
    }
    return finds;
  }
  // A quarter adds a 1-in-4 chance to pick up the next whole point on a check.
  // The die and its sub-face come from the same draw, preserving whole-number rolls.
  function checkedRoll(s,points,die){
    const roll=die(s),part=points%1;
    const sub=Math.floor(s.rng/4294967296*24)%4;
    const credit=Math.floor(points)+Number(sub<part*4);
    return {roll,credit,total:roll+credit,rounding:part?' (quarter roll → '+credit+')':''};
  }
  globalThis.VacancyLoot={healthCap,skillCap,items,init,canGive,give,scrap,useReason,use,find,outside,weak,power,describe,partnerJob,partners,finish,checkedRoll};
})();
