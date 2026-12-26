// A station slip is local to an open mission drawer. Merely looking at it
// never holds a seat. The server compares the signed offer to its own copy.
(() => {
  'use strict';
  const E=window.ColonyEngine;
  const job={intake:'Intake',brace:'Gate',lookout:'Lookout'};
  const pct=check=>Math.round(check.odds*100)+'%';

  function partner(s,p,m,duty,time){
    const other=s.survivors.filter(q=>q.id!==p.id&&q.condition==='Ready');
    const free=other.filter(q=>!E.canJoin(s,q.id,m.id));
    if(free.length)return {available:true,text:'You need a partner. '+E.keyName(free[0])+
      (free.length>1?' and '+(free.length-1)+' more can':' can')+' sign up now. No partner, no charge.'};
    if(!other.length)return {available:false,text:'It takes two survivors to cross. Another club member needs to check in first.'};
    const times=other.map(q=>duty.entry(q).job?.ends??E.nextRefill(s.minute,s));
    return {available:false,text:'Nobody else is free with '+m.energy+' energy. Check again at '+time(Math.min(...times))+'.'};
  }

  function marginal(s,m,checks){
    if(!s.runs[m.id]?.crew.length||!checks.length)return '';
    const before=E.forecast(s,m.id).checks;
    if(before.length!==checks.length)return '';
    const required=s.runs[m.id].crew.length<m.minCrew;
    const text=checks.map((check,i)=>{
      const old=before[i],label=i?'Home':'Job';
      const points=check.points-old.points;
      if(!points&&check.target===old.target)return label+' unchanged';
      const delta=points?(points>0?' +':' ')+points+' skill':'';
      return label+' '+pct(old)+' → '+pct(check)+delta;
    }).join(' · ');
    const same=checks.every((check,i)=>check.points===before[i].points&&check.target===before[i].target);
    return '<p class="seat-gain">'+(required?'With you the crew can leave. ':same&&m.tier===3?
      'Optional seat. You spend '+m.energy+' energy for personal rewards. Neither roll improves. ':
      'With your help · ')+text+(m.id==='ferry'||m.faction?(E.freightQuote(s,m,2).cap?' · +1 county crate on success':' · +1 supply on success'):'')+'</p>';
  }

  function slip(s,p,m,roles,review,help,{esc,time,trigger}){
    const crew=s.runs[m.id]?.crew||[];
    const quote=review.role&&E.station(s,p.id,m.id,review.role);
    const stale=review.role&&(!quote||quote.action.crossing!==review.crossing);
    const checked=quote&&!stale;
    const options=roles.map(r=>
      '<button type="button" data-action="cross-role" data-id="'+r.id+'" aria-pressed="'+
      Boolean(checked&&r.id===review.role)+'"><b>'+job[r.id]+'</b><small>'+r.stat+' '+p.stats[r.stat]+'</small></button>').join('');
    let body='<section class="crossing-slip"><h3>Choose your role</h3>'+
      '<div class="crossing-options">'+options+'</div>';
    if(!checked){
      if(stale)body+='<p role="alert">The crew, odds or timing changed. Choose again.</p>';
      body+='<p>The intake worker risks being stranded. If that seat stays empty, the first volunteer takes the risk.</p>'+
        '<p>Intake and gate handle the cargo. The lookout only helps on the way back.</p>';
    }else{
      const {risk,checks,action,depart,back}=quote;
      const endangered=s.survivors.find(q=>q.id===risk.playerId);
      const label=esc(E.keyName(endangered))+(action.exposed?' (you)':'')+' · '+job[risk.role];
      const atRisk=risk.role==='intake'?'':' First volunteer until someone takes intake.';
      const stats=checks.map((c,i)=>'<span>'+(i?'Get home':m.id==='pump'?'Get filter':'Get crates')+
        ' <strong>'+pct(c)+'</strong></span>').join('');
      body+='<div id="crossing-terms" class="crossing-quote" aria-live="polite" aria-atomic="true">'+
        '<p class="crossing-danger"><b>At risk · '+label+'</b>'+atRisk+
        ' If the crossing fails, another survivor must finish a rescue within 24 hours or this survivor is lost.</p>'+
        '<div class="crossing-odds">'+stats+'</div>'+
        (help?'<p>'+esc(help.text)+'</p>':marginal(s,m,checks))+
        '<p>Odds include costly wins and change with the crew. Either failure can cost 1 health each and adds 1 notoriety.</p>'+
        '<p><b>'+m.energy+' energy each · '+m.supplyCost+' shared supplies per trip</b><br>Withdraw before '+esc(time(depart))+
        ' for a full refund. Due back '+esc(time(back))+'.</p></div>'+
        '<button type="button" class="btn" data-action="cross-sign" data-id="'+m.id+'" aria-describedby="crossing-terms">'+
        (action.exposed?'I accept the risk · ':'Join as ')+job[review.role]+'</button>';
    }
    body+=trigger('mission','Back to assignment',{id:m.id,cls:'btn secondary'})+'</section>';
    return {title:m.name,kicker:'Mortal risk · Pumping station',body};
  }
  window.VacancyCrossing={partner,marginal,slip};
})();
