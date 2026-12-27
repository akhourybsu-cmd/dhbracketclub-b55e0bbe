// A station is a local lens on a room. It carries no inventory, timers or
// command payloads. Each time the club syncs we read the latest state again.
(() => {
  'use strict';
  const E=window.ColonyEngine,W=window.VacancyWorld,rooms=window.VacancyWalkRooms;
  function shell(s,p,d,{esc,icon,trigger,selection,notice,nested,sound,updating}){
    const {slot,room}=p.station;
    const label=rooms.titles[room]||'Motel grounds';
    const stations=room?'<nav class="walk-switch" aria-label="'+esc(label)+' stations">'+
      rooms.actions(room,s).map((item,i)=>
        '<button type="button" data-action="walk-switch" data-id="'+i+'"'+selection(slot===i)+'>'+
        icon(item.icon)+'<span>'+esc(item.label)+'</span></button>').join('')+'</nav>':'';
    const back=nested?trigger('panel-back','Back',{icon:'chevron',cls:'walk-previous'}):'';
    return '<div class="scrim walk-window'+(updating?' updating':'')+'">'+
      '<section class="drawer walk-sheet" data-panel="'+esc(p.kind)+'" data-item="'+esc(p.id)+'" role="dialog" aria-modal="true" aria-labelledby="drawer-title">'+
      '<div class="walk-lens"><div data-counter-view="'+(slot<0?1:slot)+'" data-street-scene="Motel grounds" aria-hidden="true"></div>'+
      '<div class="walk-horizon">'+back+trigger('close','Walk',{icon:'chevron',label:'Close and keep walking',cls:'drawer-close'})+
      '<span>'+esc(label)+'</span>'+sound+'</div>'+stations+'</div>'+
      '<header class="drawer-head"><div><p class="eyebrow">'+esc(d.kicker)+'</p>'+
      '<h2 id="drawer-title" tabindex="-1">'+esc(d.title)+'</h2></div></header>'+
      '<div class="drawer-body">'+d.body+'</div>'+
      '<footer class="drawer-foot">'+(notice?'<p class="notice" role="alert">'+esc(notice)+'</p>':'')+(d.foot||'')+
      '</footer></section></div>';
  }
  function panel(s,me,p,t){
    const {esc,trigger,icon,attr,fieldArt,goodsArt,occupation,time,clock,duration,phaseText,
      missionIcons,shiftTime,currentId,duty,chargeText,unread,priority}=t;
    const {kind,id,station}=p;
    const details=label=>trigger('walk-details',label,{icon:'chevron'});
    const go=(target,label,art)=>trigger('nav',label,{id:target,icon:art});
    const stub=(action,key,art,name,info,extra='')=>
      '<button class="walk-stub" type="button" data-action="'+action+'"'+attr(key)+'>'+art+
      '<span><strong>'+esc(name)+'</strong><small>'+esc(info)+'</small></span>'+extra+icon('chevron')+'</button>';
    const rack=items=>'<div class="walk-rack">'+items.join('')+'</div>';
    const card=(art,name,info)=>'<div class="walk-pass">'+art+'<span><strong>'+esc(name)+'</strong><small>'+esc(info)+'</small></span></div>';
    const c=s.colony;
    if(kind==='desk'){
      return t.front().counter?.()||{kicker:'Office',title:'Front desk',body:card(fieldArt('journal'),'The keys are behind the desk.',
        me?'Check the Crew register to see who can work.':'Sign the register to take a desk job.'),
        foot:me?go('survivors','Crew register','users'):trigger('create','Create survivor',{icon:'plus'})};
    }
    if(kind==='walk-service'&&!station.contact)return window.VacancyWalkService.panel(s,me,id,t);
    if(kind==='place'||(kind==='walk-nav'&&id==='board')){
      const board=kind==='walk-nav';
      const candidates=t.missions.filter(m=>(board||t.pin(m)===id)&&(!m.line||s.runs[m.id]));
      const rank=m=>{
        const run=s.runs[m.id];
        if(run?.crew.some(v=>v.playerId===currentId)||run?.assistants.includes(currentId))return 0;
        if(m.id==='rescue'&&s.survivors.some(v=>v.condition==='Stranded'))return 1;
        if(priority?.action==='mission'&&priority.id===m.id)return 2;
        if(run)return run.phase==='recruiting'?3:5;
        return E.status(s,m.id).phase==='open'?4:6;
      };
      const jobs=candidates.sort((a,b)=>rank(a)-rank(b)).slice(0,3);
      const rows=jobs.map(m=>{
        const st=E.status(s,m.id);
        const timing=st.phase==='locked'?'':st.departsAt!=null?
          (st.phase==='active'?' · Back '+time(st.endsAt):' · Leaves '+time(st.departsAt)):
          ' · '+duration(shiftTime(m))+' · '+m.energy+' energy';
        return stub('mission',m.id,fieldArt(missionIcons[m.id]||'board'),m.name,phaseText(st)+timing);
      });
      if(!rows.length)rows.push(card(fieldArt('board'),'No local jobs','New work is posted at the office.'));
      return {kicker:board?'Office · Pinned today':rooms.titles[id]+' · Jobs',title:board?'The noticeboard':'Work nearby',
        body:rack(rows),foot:board?go('board','All assignments','board'):details('All jobs & services')};
    }
    if(kind==='walk-nav'&&id==='journal'){
      const slips=[...new Map([...unread,...s.reports].map(r=>[r.id,r])).values()].slice(0,2);
      const rows=slips.map(r=>stub('report',r.id,fieldArt(missionIcons[r.missionId]||'journal'),r.title,
        (unread.some(item=>item.id===r.id)?'New · ':'')+clock(r.minute)+' · '+r.outcome));
      rows.unshift(stub('story','now',fieldArt('journal'),'The story so far',t.directions().now.title));
      if(!slips.length)rows.push(card(fieldArt('board'),'First page','Crews leave their reports here when they get back.'));
      return {kicker:unread.length?unread.length+' unread':'Motel office',title:'The daybook',body:rack(rows),
        foot:go('journal','Open journal','journal')};
    }
    if(kind==='walk-nav'&&id==='survivors'){
      const crew=s.survivors.map(person=>({person,job:duty.entry(person)}));
      const rank=({person,job})=>person.condition==='Stranded'?0:person.id===currentId?1:job.job?2:3;
      const rows=crew.sort((a,b)=>rank(a)-rank(b)).slice(0,3).map(({person,job})=>
        stub('character',person.id,occupation(person.background),person.name,job.status+' · '+(job.timing||job.place)));
      if(me?.condition==='Ready'&&rows.length<3){
        rows.push(stub('my-character','pack',fieldArt('bag'),'Your pack',chargeText(me)+' energy · '+me.salvage+' scrap'));
        if(rows.length<3)rows.push(stub('my-character','training',fieldArt('plus'),'Training',
          me.points?me.points+' unspent '+(me.points===1?'point':'points'):'Level '+me.level+' · '+me.xp+'/6 XP'));
      }
      if(!rows.length)rows.push(card(fieldArt('users'),'No one checked in','The register is open.'));
      return {kicker:'Clinic · '+crew.length+' on file',title:'Rounds',body:rack(rows),foot:go('survivors','Full roster','users')};
    }
    if(kind==='ledger'){
      const bill=E.night(s);
      if(id==='stores'){
        const crates=W.goods.map(k=>'<div>'+goodsArt(k)+'<b>'+esc(k)+'</b><span>'+c.town.stock[k]+' / '+W.capacity(s,k)+'</span></div>');
        return {kicker:'Bob’s depot · Shared stock',title:'Crate count',
          body:'<div class="walk-crates">'+crates.join('')+'</div>',foot:details('Open stores')};
      }
      const cost=bill.short?'Short by '+bill.short:bill.base?'Covered tonight':'No upkeep';
      const warning=bill.damage?'Shelter is at risk tonight.':bill.short?'Bring supplies before midnight.':bill.left+' supplies left after upkeep.';
      return {kicker:'Motel rounds · Shelter '+c.shelter+' / 5',title:cost,
        body:card(fieldArt('home'),c.supplies+' shared supplies',warning),foot:details('Check the bill')};
    }
    if(kind==='character'){
      const person=s.survivors.find(v=>v.id===id);
      if(!person)return null;
      const job=duty.entry(person);
      const health=person.condition==='Ready'?' · '+chargeText(person)+' energy':'';
      return {kicker:'Room key · '+job.status,title:person.name,body:card(occupation(person.background),
        person.background+' · Level '+person.level+health,job.timing||job.note||job.place),foot:details('Survivor file')};
    }
    if(kind==='walk-service'||kind==='spare'){
      const staff=kind==='spare';
      if(staff&&!window.VacancySpareUI.enabled(s,me))return null;
      const people=staff?window.VacancyStaff.state(me).people:W.availableResidents(s);
      const worker=people.find(v=>(staff?'staff':'guest')+v.id===station.contact);
      return {kicker:staff?'On staff':'Motel guest',title:worker?.name||'Back inside',
        body:card(occupation(worker?.trade||worker?.background),staff?'Staff register':'Housing',
          people.length+(staff?' on staff':' in the guest list')),
        foot:staff?details('Staff & duties'):trigger('hub-place','Visit housing',{id,icon:'home'})};
    }
    return null;
  }
  window.VacancyWalkSheet={panel,shell};
})();
