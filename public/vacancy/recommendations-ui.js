(() => {
  'use strict';
  const E=window.ColonyEngine;
  const tabs=[['all','All'],['motel','Motel'],['survivor','Survivor'],['stories','Stories']];
  const clipboard='<svg class="action-clip" viewBox="0 0 50 52" aria-hidden="true">'+
    '<g stroke="#221d14" stroke-width="2" stroke-linejoin="round" transform="rotate(-7 25 25)">'+
      '<rect x="7" y="6" width="35" height="42" rx="4" fill="#9f5e36"/>'+
      '<path fill="#f5dba2" d="M11 10h27v28l-6 6H11z"/><path fill="#c1a263" d="M32 44v-6h6z"/>'+
      '<path fill="#d19b4e" d="M16 13V7h4a5 5 0 0 1 10 0h4v6z"/>'+
      '<path fill="none" stroke="#435c48" stroke-linecap="round" d="m15 20 2 2 4-5m-6 11 2 2 4-5m4-5h8m-8 8h8m-17 8h11"/>'+
      '<circle cx="25" cy="7" r="1" fill="#362c1e"/></g></svg>';
  function link(items,{icon,compact=false}){
    const urgent=items[0].priority>=87;
    if(compact)return '<button type="button" class="recommendations-link'+(urgent?' urgent':'')+
      '" data-action="recommendations" aria-haspopup="dialog" aria-label="Goals · '+items.length+' recommended actions">'+
      clipboard+'<strong>Goals</strong><b>'+items.length+'</b></button>';
    return '<button type="button" class="recommendations-link'+(urgent?' urgent':'')+
      '" data-action="recommendations" aria-haspopup="dialog">'+clipboard+
      '<span><strong>Recommended actions</strong><small>'+(urgent?'Needs attention':'From the front desk')+
      '</small></span><b>'+items.length+'</b>'+icon('chevron')+'</button>';
  }
  function panel(s,p,items,filter,{esc,icon,fieldArt,duration}){
    const available=tabs.filter(([id])=>id==='all'||items.some(item=>item.group===id));
    const group=available.some(([id])=>id===filter)?filter:'all';
    const shown=items.filter(item=>group==='all'||item.group===group);
    const tabsMarkup=available.length>2?'<div class="motel-tabs action-tabs" role="group" aria-label="Filter recommendations">'+
      available.map(([id,label])=>'<button type="button" data-action="action-filter" data-id="'+id+
        '" aria-pressed="'+(id===group)+'">'+label+'</button>').join('')+'</div>':'';
    const bill=E.night(s);
    const supplies=s.colony.displaced?'Motel flooded':!bill.base?'No upkeep':bill.short?
      'Short by '+bill.short+(bill.short===1?' supply':' supplies'):'Tonight covered';
    const stats=p&&p.condition!=='Lost'?'<div class="action-vitals">'+
      '<span>'+fieldArt('crate')+esc(supplies)+'</span>'+
      '<span>'+fieldArt('lightning')+window.VacancyPack.amount(E.availableEnergy(s,p.id))+' energy</span>'+
      '<span>'+fieldArt('users')+p.xp+'/6 XP</span></div>':'';
    function card(item,i){
      const {title,why,art,next,priority}=item;
      const groupLabel=tabs.find(([key])=>key===item.group)[1];
      let cost='';
      if(item.assist)cost=duration(s.runs.depot.endsAt-s.minute)+' · 1 energy';
      else if(next.action==='mission'&&p&&!E.canJoin(s,p.id,next.id)){
        const m=E.MISSIONS.find(v=>v.id===next.id);
        const run=s.runs[next.id],pace=window.VacancyPace.plan(s,m);
        const mins=run?run.endsAt-s.minute:pace.window+pace.duration;
        cost=duration(mins)+' · '+m.energy+' energy'+(!run&&m.supplyCost?' · '+m.supplyCost+(m.supplyCost===1?' supply':' supplies'):'');
      }
      const street=window.VacancyStreet;
      const photo=i===0&&street&&next.action==='mission'?
        street.print(s,street.siteFor(E.MISSIONS.find(m=>m.id===next.id))):'';
      const badge=priority>=87?'Urgent':item.kind&&item.kind!=='First shift'?item.kind:i===0?'First pick':'';
      const badgeArt=next.action==='my-character'&&next.id.startsWith('pack:')?
        window.VacancyPack.art(next.id.slice(5)):fieldArt(art);
      return '<button type="button" class="recommendation-item'+(priority>=87?' urgent':'')+
        '" data-action="'+esc(next.action)+'" data-id="'+esc(next.id)+'">'+
        photo+'<span class="action-emblem">'+badgeArt+'</span><span class="action-detail">'+
        '<span class="action-category">'+(badge?'<b>'+esc(badge)+'</b>':'')+groupLabel+'</span>'+
        '<strong>'+esc(title)+'</strong><span class="action-why">'+esc(why)+'</span>'+
        '<span class="action-go">'+esc(next.label)+icon('chevron')+'</span>'+
        (cost?'<span class="action-cost">'+esc(cost)+'</span>':'')+'</span></button>';
    }
    // Leave the next two options in view. Players can browse every category
    // without treating the whole clipboard as an outstanding to-do list.
    const lines=shown.map(card);
    const folded=group==='all'&&lines.length>2;
    const extra=folded?'<details class="other-actions" data-project="more-actions"><summary>Other options · '+(lines.length-2)+
      '</summary>'+lines.slice(2).join('')+'</details>':'';
    const closeOut=group==='all'&&p?.condition==='Ready'&&!bill.short&&!s.colony.displaced&&items[0].priority<70?
      window.VacancyGuidance.finish(s,'Tonight’s bill is covered. You can leave the key with Bob.'):'';
    return {title:'Recommended actions',kicker:p?p.name+' · Level '+p.level:'Motel office',
      tabs:tabsMarkup,body:stats+(folded?lines.slice(0,2):lines).join('')+extra+closeOut};
  }
  window.VacancyRecommendationUI={link,panel};
})();
