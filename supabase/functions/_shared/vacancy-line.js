// The motel switchboard. A channel advances on successful returns only. Signing
// up reserves one route via the existing crew record, so a withdrawal is free.
(() => {
  'use strict';
  const calls=globalThis.VacancyCalls, W=globalThis.VacancyWorld;
  const channels=['Local','County','After dark'];
  const decks=channels.map((_,i)=>calls.filter((_,n)=>n%channels.length===i));
  const rewards={water:'1 water crate',food:'1 food crate',materials:'1 materials crate',parts:'1 parts crate',
    favor:'1 favor',quiet:'−1 notoriety or a favor if all marks are in use'};
  const marks=[
    {name:'Clear skies',detail:'One extra supply for a clean or exceptional trip.',clean:true},
    {name:'Crossed wires',stat:'Intelligence'},
    {name:'Late freight',detail:'Two crew bring home an extra supply on success.',pair:true},
    {name:'High water',stat:'Dexterity'},
    {name:'Open channel',stat:'Charisma'},
    {name:'Rush order',detail:'Target +1. Each survivor earns 1 more scrap on success.',rush:true},
    {name:'Heavy freight',stat:'Strength'},
    {name:'Radio silence',stat:'Composure'}
  ];
  const roles={Intelligence:'Study the clues',Strength:'Move the gear',Charisma:'Talk to locals',Dexterity:'Find a way in',Composure:'Keep watch'};
  const byId=new Map(calls.map(c=>[c.id,c]));
  const jobs=new Map();
  for(const [channel,deck] of decks.entries())for(const call of deck){
    const site=globalThis.VacancyCounty.find(f=>f.id===call.faction);
    jobs.set(call.id,[call.first,...call.routes].map(([name,lead,help,description,,reward],stage)=>{
      const energy=stage&&channel===2?2:1;
      return {
        id:'line-'+call.id+'-'+stage,line:call.id,stage,channel,name,tier:2,location:site.place,
        duration:(stage?[26,36,52]:[12,19,28])[channel],window:[3,6,10][channel],
        energy,supplyCost:0,minCrew:1,maxCrew:2,difficulty:(stage?[6,6,7]:[5,6,6])[channel],
        roles:[{id:'lead',name:roles[lead],stat:lead},{id:'help',name:roles[help],stat:help}],
        description:stage?description:call.intro,
        reward:stage?rewards[reward]+' · '+energy+' scrap each':'Open two routes · 1 scrap each',
        risk:'Failure costs 1 health and adds 1 notoriety. The call stays open.'
      };
    }));
  }
  const missions=[...jobs.values()].flat();

  // Each set of eight calls uses every story on its line once. Odd strides
  // permute the eight stops. An even offset prevents a repeat across sets.
  function at(channel,cleared){
    const deck=decks[channel],lap=Math.floor(cleared/deck.length);
    return deck[((cleared%deck.length)*(1+2*(lap%4))+2*lap)%deck.length];
  }
  // One bit per caller, per circuit. Recover the old fixed order in an
  // existing circuit without changing the current assignment or any stamps.
  function advance(line,channel){
    const slot=line.channels[channel], deck=decks[channel], n=deck.length;
    const bit=call=>1<<deck.indexOf(call);
    if(slot.heard==null){
      slot.heard=0;
      for(let i=slot.cleared-slot.cleared%n;i<slot.cleared;i++)slot.heard|=bit(at(channel,i));
    }
    slot.heard|=bit(byId.get(slot.call));
    slot.cleared++;
    if(slot.cleared%n===0)slot.heard=0;
    const start=slot.cleared-slot.cleared%n;
    const count=call=>line.album[call.id]?.ends.filter(Boolean).length||0;
    const remaining=deck.map((_,i)=>at(channel,start+i))
      .filter(call=>!(slot.heard&bit(call))&&call.id!==slot.call);
    slot.call=remaining.sort((a,b)=>count(a)-count(b))[0]?.id||at(channel,slot.cleared).id;
  }
  function init(s){
    s.colony.line??={channels:channels.map((_,i)=>({call:at(i,0).id,cleared:0,branch:false,misses:0})),album:{}};
    return s;
  }
  function visible(s,m){
    const slot=s.colony.line.channels[m.channel];
    if(slot.call!==m.line||slot.branch!==Boolean(m.stage))return false;
    // Both jobs are previews until the first actual commitment. A second
    // survivor can join that crew, never start the other ending in parallel.
    return !m.stage||!s.runs[jobs.get(m.line)[3-m.stage].id];
  }
  function signal(s,m){
    const slot=s.colony.line.channels[m.channel],deck=decks[m.channel];
    const lap=Math.floor(slot.cleared/deck.length);
    const stamp=(deck.indexOf(byId.get(m.line))+lap+m.channel)%marks.length;
    const mark=marks[stamp];
    const detail=mark.stat?'+1 with a crew member at '+mark.stat+' 2 or higher.':mark.detail;
    const veteran=Number(lap>0&&m.channel>0&&m.stage>0);
    return {stamp,mark,detail,clues:slot.misses,extra:veteran+Number(!!mark.rush),veteran};
  }
  function modifiers(s,m,crew){
    const {mark,clues,extra}=signal(s,m);
    const boost=Number(!!mark.stat&&crew.some(row=>row.p.stats[mark.stat]>=2));
    return {points:clues+boost,target:extra,notes:[
      ...(clues?['trail +'+clues]:[]),...(boost?[mark.name+' +1']:[])
    ]};
  }
  // Both return routes share a single unresolved stage. The retry trail is
  // communal. Practice on a miss belongs to each volunteer once per stage.
  function canPractice(s,p,m){
    return !s.colony.line.channels[m.channel].failedKeys?.includes(p.keyNo);
  }
  function failureXP(s,p,m){
    if(!p.health||!canPractice(s,p,m))return 0;
    (s.colony.line.channels[m.channel].failedKeys??=[]).push(p.keyNo);
    return 1;
  }
  function resolve(s,r,m,check,tokens){
    const line=s.colony.line,slot=line.channels[m.channel],call=byId.get(m.line);
    const {mark,stamp,extra}=signal(s,m),outcome=check.outcome;
    const why=mark.name+' · '+check.why;
    if(outcome==='Failure'){
      slot.misses=Math.min(3,slot.misses+1);
      // Engine applies the same wound and notoriety rules as other field jobs.
      tokens.push('Trail +'+slot.misses+' on retry');
      return {outcome,why,story:call.caller+' calls back after the crew turns around. “I’ll keep the line open. Try again when you’re ready.”'};
    }
    slot.misses=0;
    delete slot.failedKeys;
    if((mark.pair&&r.crew.length>1)||(mark.clean&&outcome!=='Costly success')){
      s.colony.supplies++;
      tokens.push(mark.name+' · +1 shared supply');
    }
    if(extra)for(const row of r.crew)globalThis.VacancyLoot.scrap(s.survivors.find(p=>p.id===row.playerId),extra,tokens);
    if(!m.stage){
      slot.branch=true;
      if(line.album[m.line])tokens.push('Replay · First trip');
      tokens.push('Two routes open');
      return {outcome,why,story:call.first[3]};
    }
    const [, , , ,story,reward]=call.routes[m.stage-1];
    const favor=()=>{s.colony.town.favors++;tokens.push('+1 favor');};
    if(reward==='favor'||(reward==='quiet'&&!globalThis.VacancyRaids.extraMarks(s)))favor();
    else if(reward==='quiet'){s.colony.awareness--;tokens.push('Notoriety −1');}
    else tokens.push(rewards[reward]+' · '+W.deliver(s,reward));
    const entry=line.album[m.line]??={ends:[0,0],stamps:0};
    const newEnding=entry.ends[m.stage-1]===0;
    entry.ends[m.stage-1]++;
    entry.stamps|=1<<stamp;
    tokens.push(newEnding?'Postcard · '+m.name:'Return visit · '+m.name);
    if(newEnding&&entry.ends.every(Boolean)){tokens.push('Both endings found');favor();}
    slot.branch=false;
    advance(line,m.channel);
    if(slot.cleared%decks[m.channel].length===0){
      tokens.push(channels[m.channel]+' circuit complete');
      favor();
    }
    return {outcome,why,story};
  }
  globalThis.VacancyLine={init,channels,decks,marks,missions,visible,signal,modifiers,resolve,canPractice,failureXP,
    story:id=>byId.get(id),jobs:id=>jobs.get(id)};
})();
