// The short work order pinned to the counter is a view of the regular
// assignment. Keep the original button and booking checks for local work.
// The full briefing owns every risky choice, pledge and crossing consent.
(() => {
  'use strict';
  const illustrations={
    pantry:'<path fill="#cf8f48" d="M24 7l9 4 11-4-5 12c12 12 16 33 6 36H18c-12-3-4-24 8-36z"/>'+
      '<path fill="#f7d087" stroke="none" d="M28 21c-7 11-11 22-9 30l17 1-3-30z"/>'+
      '<path d="M24 18h17m-14 2-6 6m17-6 6 8"/><path fill="#f5e3ad" d="M17 31h30l2 15H15z"/>'+
      '<path d="M32 43v-8m-5 0 5 4 5-4m-10 4 5 4 5-4"/>',
    garden:'<path fill="#638b52" d="M33 27Q33 8 10 11q3 19 23 16M34 22Q34 6 55 6q-2 18-21 16"/>'+
      '<path stroke="#afc273" d="m46 13-12 9m-14-4 12 8"/><path d="m32 26 3-7m-1 3-2 16"/>'+
      '<path fill="#764735" d="m9 39 8-7 7 1 6-4 12 4 6-1 8 7z"/>'+
      '<path fill="#bf7348" d="M8 38h48v17H8z"/><path stroke="#f1b56e" d="M10 41h44"/><path d="M8 47h48M17 38v17m30-17v17"/>',
    cistern:'<path d="M10 25C7 2 57 2 54 25"/><path stroke="#c27544" stroke-width="5" d="M27 8h11"/>'+
      '<path fill="#72999b" d="m10 24 6 28q16 7 32 0l6-28z"/><path fill="#aed9cf" stroke="none" d="m15 26 5 25 7 2-1-27z"/>'+
      '<ellipse cx="32" cy="24" rx="22" ry="6" fill="#295866"/>'+
      '<path stroke="#a1dfde" d="M17 25q5-3 12 0t16 0"/><path d="M15 47q17 6 34 0"/>',
    meal:'<path fill="#bb583c" d="M8 29h48l-4 20-6 6H18l-6-6z"/><path fill="#f5985e" stroke="none" d="m13 31 4 18 6 4-3-22z"/>'+
      '<path d="M9 34h-6m52 0h6M22 23V18h10v4"/><path fill="#67857a" d="M6 30q20-17 46-5z"/>'+
      '<path stroke="#c4e0cd" stroke-width="3" d="M29 9q6-4 1-7m13 15q6-3 1-6t1-7m8 19q-3-3 2-7"/>',
    clinic:'<path fill="#efd79e" d="M14 24h36v30H14z"/><path fill="#bb5737" d="M5 27 32 7l27 20-5 6-22-16-22 16z"/>'+
      '<path stroke="none" fill="#a44335" d="M28 27h8v7h7v8h-7v7h-8v-7h-7v-8h7z"/>',
    install:'<path fill="#db754e" d="M13 11h9v8h-9z"/><path fill="#658377" d="M42 11h9v8h-9z"/>'+
      '<path fill="#5e8176" d="M9 22h46v31H9z"/><path fill="#e69957" d="M7 18h50v8H7z"/>'+
      '<path fill="#ffd386" d="M34 27 23 40h8l-2 10 12-14h-9z"/><path stroke="#ffe2bb" d="M14 34h7m-3.5-3v6M43 34h7"/>'
  };
  function artwork(m,fieldArt,goodsArt){
    const picture=illustrations[m.id==='depot'?'install':m.id];
    if(!picture)return m.delivery?goodsArt(m.delivery):fieldArt(m.id==='ferry'?'ferry':m.tier===3?'pump':'crate');
    return '<svg aria-hidden="true" viewBox="0 0 64 64" stroke="#162b26" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" fill="none">'+picture+'</svg>';
  }

  const routines=new Set(['pantry','garden','meal','clinic','install','cistern']);
  function benefit(m,s,backAt,time,brief){
    const E=window.ColonyEngine;
    switch(m.id){
      case 'pantry':return brief.result;
      case 'garden':return s.colony.garden?'Second bed · +1 supply each midnight.':'First of two beds for a nightly supply.';
      case 'meal':return 'No crossing fatigue for crews leaving after supper, before '+time(E.nextRefill(backAt,s))+'.';
      case 'clinic':return 'Patch the leak · +1 shelter (up to 5).';
      case 'install':return 'Get the van running. Faster shifts and +1 crate on ferry trades.';
      case 'cistern':return '+1 supply per worker'+(s.colony.lastHaul!==E.day(backAt,s)?' · +1 for the first haul.':'.');
      case 'rescue':return brief.result;
      default:return window.VacancyBriefing.benefit(s,m);
    }
  }

  function panel(m,{
    state,who,st,role,esc,icon,trigger,fieldArt,goodsArt,time,duration,depart,backAt,
    joinReason,mine,helping,cr,roles,original,brief=window.VacancyBriefing.brief(state,who,m,st,backAt,time)
  }){
    const E=window.ColonyEngine;
    const active=st.phase==='active',locked=st.phase==='locked',signed=mine||helping;
    const canPick=who&&!active&&!locked&&!signed&&!joinReason;
    const local=routines.has(m.id)&&m.tier===1&&!m.difficulty&&!m.supplyCost;
    const before=local&&canPick?E.night(state):null;
    const after=before&&E.quoteNight(state,{missionId:m.id,playerId:who.id,role});
    const warning=after&&(after.short>before.short||after.shelter<before.shelter);
    const label=locked?'Locked':active?signed?'Your shift':'On shift':signed?'Signed up':
      st.phase==='recruiting'?cr.length+' / '+m.maxCrew+' signed up':local?'Camp shift':'Assignment';
    const detail=locked?st.reason:benefit(m,state,backAt,time,brief);
    let note='';
    if(!locked){
      if(warning)note='The motel risks a shortage tonight. Check the bill before signing.';
      else if(active||signed){
        const lead=state.survivors.find(p=>p.id===cr[0]?.playerId);
        note=helping?'Supporting from camp':signed&&!active?'Withdraw before '+time(depart)+' for a refund.':
          (lead?.name||'Crew')+(cr.length>1?' + '+(cr.length-1)+' more':'')+' on duty';
      }else if(!local){
        note=m.energy+' energy'+(m.supplyCost?' · '+m.supplyCost+' shared '+(m.supplyCost===1?'supply':'supplies'):'')+
          (m.tier===3?' · Stranding risk':m.difficulty?' · Injury risk':'');
      }else if(canPick)note='You · '+brief.personal;
    }
    const line=(caption,value)=>'<span><small>'+caption+'</small>'+esc(value)+'</span>';
    const times=locked?'':'<div class="order-times">'+line(active?'Started':'Starts',time(depart))+
      line(active?'Left':'Shift',duration(active?backAt-state.minute:backAt-depart))+
      line(local?'Ends':'Back',time(backAt))+'</div>';
    const chooser=local&&canPick&&!warning&&roles.length>1?
      '<div class="order-roles" role="group" aria-label="Pick a job · same rewards">'+roles.map(r=>
        '<button type="button" data-action="role" data-id="'+esc(r.id)+'" aria-pressed="'+(role===r.id)+'">'+
        (role===r.id?icon('check'):'')+esc(r.name)+'</button>').join('')+'</div>':'';
    const body='<div class="walk-order"><div class="order-paper"><div class="order-sketch">'+artwork(m,fieldArt,goodsArt)+'</div>'+
      '<div class="order-copy">'+esc(detail)+(note?'<small>'+esc(note)+'</small>':'')+'</div>'+times+'</div>'+chooser+'</div>';

    let action='',more='Details';
    if(active){
      const site=window.VacancyStreet.siteFor(m);
      if(!state.colony.displaced&&window.VacancyStreet.print(state,site)&&window.VacancyShiftWatch.roster(state,site,m.id).length)
        action=trigger('inspect-site','Watch crew',{icon:'users',cls:'btn inspect-site'});
    }else if(warning)more='Review tonight’s bill';
    else if(!local&&!locked)more=m.difficulty?'Review roles & risks':'Review assignment';
    else if(!locked&&mine)action=trigger('leave','Withdraw',{id:m.id,cls:'btn secondary',label:'Withdraw before departure'});
    else if(!locked)action=original.foot;
    const details=trigger('walk-details',more,{icon:'board',cls:action?'btn secondary order-more':'btn'});
    return {title:original.title,kicker:m.location+' · '+label,body,foot:details+action};
  }
  window.VacancyWalkShift={panel};
})();
