// Courtyard encounters are snapshots, not presence or messages from other members.
// Keep the register, Housing, duty log and midnight bill as the sources of truth.
(() => {
  'use strict';
  const E=window.ColonyEngine,W=window.VacancyWorld;
  const trade=id=>E.BACKGROUNDS.find(b=>b.id===id);

  // A cut-paper version of the walker's oilskin, storm brim and headlamp.
  // The jacket follows the permanent room key, even if the register reorders.
  function portrait(coat,patch=''){
    return '<svg viewBox="0 0 84 94" aria-hidden="true" style="color:#'+coat.toString(16).padStart(6,'0')+'">'+
      '<path fill="#435e52" d="M0 0h84v94H0z"/><circle cx="65" cy="28" r="26" fill="#e3b577"/>'+
      '<path fill="#22382f" d="M0 41 23 29 66 43V33l18-7v68H0z"/>'+
      '<path stroke="#de9953" stroke-width="8" stroke-dasharray="5 4" d="M0 48h62m9-6h15"/>'+
      '<g stroke="#192825" stroke-width="2" stroke-linejoin="round">'+
      '<path fill="currentColor" d="M2 94l5-21 22-11 27-2 20 13 6 21z"/>'+
      '<path fill="#79462f" d="m11 71 8-4 9 27H17zm48 23 6-29 8 5-6 24z"/>'+
      '<path fill="#ffeab6" stroke="none" d="m5 79 7-4 2 6-10 4zm68-3 5 3 1 6-7-3z"/>'+
      '<path fill="#77432c" d="M22 36h42l-4 18-11 12-19-1-7-16z"/>'+
      '<path fill="#d38b56" d="M34 40l29-3-1 14-8 12-8 1-14-9q-9 0-6-10l6 2z"/>'+
      '<path fill="#f7bf77" stroke="none" d="M54 44l9-2-2 10-7 9-6 1 6-6z"/>'+
      '<path d="m37 45 9-1m11-1h5m-20 4v4m17-5v3m-12 8 7-1" stroke-width="2.6"/>'+
      '<path fill="currentColor" d="m12 40 12-9 6-16 15-6 14 4 7 16 11 6-14 5-35 3z"/>'+
      '<path fill="#233b34" d="m24 31 2-7 37-3 3 8z"/>'+
      '<path fill="#ffde8b" d="M40 20h16v11H40z"/><path stroke="#fff0c1" fill="none" d="m30 19 4-3 10-4m26 22-38 4"/>'+
      '<rect class="wc-light" x="43" y="22" width="10" height="6" fill="#fffac9" stroke="none"/>'+
      '<path fill="#384338" d="m20 62 6-7 20 11 18-9 1 11-19 13z"/>'+
      '<path fill="none" d="M46 80v14m-14-9h9m13-3h5"/>'+
      '</g></svg>'+patch;
  }
  const framed=art=>'<div class="wc-print" aria-hidden="true">'+art+'</div>';
  const memberPrint=(person,occupation)=>framed(portrait(window.VacancyShiftWatch.colourFor(person),occupation(person.background)));
  function slip(t,art,status,info,note){
    return '<div class="wc-slip">'+art+
      '<div class="wc-caption"><strong>'+t.esc(status)+'</strong><span>'+t.esc(info)+'</span></div>'+
      '<div class="wc-note">'+t.esc(note)+'</div></div>';
  }

  const kitNotes={
    mechanic:'The test meter adds 1 on a battery test or intake diagnosis.',
    medic:'The first-aid pouch prevents fatigue at the pumps.',
    guide:'The survey compass adds 1 when guiding a crew to the depot.',
    carpenter:'The folding rule adds 1 when bracing the pump intake.',
    cook:'A pinch from the spice tin earns the motel one extra supply a day for a hot meal.',
    dispatcher:'That hand radio adds 1 when bargaining at the ferry.'
  };
  function survivor(s,me,id,t){
    const person=s.survivors.find(v=>v.id===id);
    if(!person)return null;
    const own=person.id===me?.id, duty=t.duty.entry(person),work=trade(person.background);
    const identity=work?.name||person.background;
    const energy=person.condition==='Ready'?' · '+t.chargeText(person)+' energy':'';
    const kit=work&&person.items?.includes(work.item)?kitNotes[work.id]:'';
    const note=duty.job?[duty.job.title,duty.start,duty.timing].filter(Boolean).join(' · '):
      duty.timing?[duty.timing,duty.note].filter(Boolean).join(' · '):
      duty.note||(own&&person.points?'You have '+person.points+(person.points===1?' point':' points')+' to spend in Training.':kit||duty.place);
    return {kicker:(own?'Your survivor':'Club survivor')+' · Key '+person.keyNo+' · Level '+person.level,
      title:person.name,body:slip(t,memberPrint(person,t.occupation),
        duty.status,identity+energy,note),foot:t.details('Survivor file')};
  }

  function staff(s,me,key,t){
    if(!window.VacancySpareUI.enabled(s,me))return null;
    const A=window.VacancyStaff,book=A.state(me),w=book.people.find(v=>'staff'+v.id===key);
    const foot=t.details('Staff & duties'), kicker='Hired staff · Your register';
    if(!w)return {kicker,title:'Off the roster',body:t.card(t.fieldArt('journal'),'Staff register','Check the latest entries.'),foot};
    const job=book.jobs.find(j=>j.id===w.id||j.partner===w.id),free=A.availableAt(s,w);
    const status=job?job.name:free>s.minute?'Off duty':'Rested';
    const history=w.history||0,earned=window.VacancyStaffUI.memory(w);
    const benefit=window.VacancySpareData.chapter.people.find(v=>v.trade===w.trade)?.benefit;
    const heard=w.trade==='Radio operator'&&(me.north?.stop||book.ticket||s.north?.ending);
    const hint=heard?'You’ve already found the stop. The radio operator can still record the call.':
      s.north?.ending&&w.trade==='Porter'?'The North Road counter has closed. Check the register for other duties.':benefit;
    const note=job?'Duty ends '+t.time(job.ends):free>s.minute?'Free '+t.time(free):
      A.status(s,me).home||earned.scene||earned.memory||hint||'Choose a duty in the register.';
    const photo=window.VacancySpareData.art[w.portrait];
    const art=photo?'<img alt="" src="'+t.esc(photo.url)+'" style="object-position:'+(photo.focus||[50,50]).join('% ')+'%">':portrait(0x87a582);
    return {kicker,title:w.name,body:slip(t,framed(art),status,[w.trade,w.second,history+(history===1?' duty':' duties')].filter(Boolean).join(' · '),note),foot};
  }

  function guest(s,me,key,t){
    const person=W.availableResidents(s).find(g=>'guest'+g.id===key);
    const foot=t.trigger('hub-place','Visit housing',{id:'housing',icon:'home'}),kicker='Motel guest · Housing';
    if(!person)return {kicker,title:'Back inside',body:t.card(t.fieldArt('home'),'Away from the courtyard','Check Housing for available guests.'),foot};
    const note=!W.open(s,'housing')?'Restore water service to reopen Housing.':
      !me?'Sign the register to bring a guest along.':E.canReplace(s,me.id)?'Visit Housing to choose a successor.':
      me.condition!=='Ready'?'Your survivor must be ready to invite a companion.':
      me.support?'You already have a companion. Only one can travel with you.':
      person.name.split(' ')[0]+' adds +1 on '+person.strength+' checks. Gear and help share that +1.';
    return {kicker,title:person.name,body:slip(t,framed(portrait(0xae7864,t.occupation(person.background))),
      trade(person.background)?.name||person.background,person.strength+' · One risky trip',note),foot};
  }

  function rounds(s,t){
    const bill=E.night(s),c=s.colony;
    const hour=Math.floor(window.ColonyCalendar.civil(s.minute,s)/60)%24;
    const title=hour<6||hour>=17?'Night watch':'Desk runner';
    const cost=bill.short?'Short by '+bill.short:bill.base?'Covered tonight':'No upkeep';
    const note=bill.damage?'Another shortage will cost us shelter at midnight.':
      bill.short?'Bring supplies to the motel before midnight.':
      bill.base?'At this rate, we’ll have '+bill.left+' free '+(bill.left===1?'supply':'supplies')+' after midnight.':'Nothing due at midnight.';
    return {kicker:'Motel rounds · Shelter '+c.shelter+' / 5',title,
      body:slip(t,framed(portrait(0xca8a56)),cost,c.supplies+' shared '+(c.supplies===1?'supply':'supplies'),note),
      foot:t.details('Check the bill')};
  }
  function panel(s,me,p,t){
    if(p.kind==='character')return survivor(s,me,p.id,t);
    const key=p.station?.contact;
    if(!key)return null;
    if(p.kind==='spare')return staff(s,me,key,t);
    if(p.kind==='walk-service')return guest(s,me,key,t);
    if(p.kind==='ledger'&&key==='rounds')return rounds(s,t);
    return null;
  }
  window.VacancyWalkContact={panel,portrait:memberPrint};
})();
