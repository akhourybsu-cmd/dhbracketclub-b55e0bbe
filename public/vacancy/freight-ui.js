// The county book is reconstructed from one lifetime cargo count. Reading
// another copy of a receipt never credits the route or awards a second favor.
(() => {
  'use strict';
  const E=window.ColonyEngine,W=window.VacancyWorld;
  const plan=s=>W.freightPlan(s,E.availableSupplies(s));
  const plates=['terminal','diamond','mercy','vale'];
  const waybill='<svg viewBox="0 0 64 46" aria-hidden="true"><path d="M3 30h57M6 32v7h51v-7M10 29V11l10-5 26 1v22M46 15h8l6 8v7" stroke="currentColor" stroke-width="2" fill="none"/><path fill="currentColor" d="M14 14h27v12H14zM49 18h4l4 5h-8Z"/><g stroke="currentColor" stroke-width="3" fill="#102228"><circle cx="16" cy="35" r="6"/><circle cx="49" cy="35" r="6"/></g></svg>';
  function link(s){
    const q=plan(s);
    if(!q.visible)return '';
    return '<button type="button" class="cargo-ticket" data-action="freight">'+waybill+
      '<span><b>County freight</b><small>'+q.stops[q.stop].place+' · '+q.packed+' / '+q.loadSize+' packed</small></span></button>';
  }
  function receipt(s,r){
    if(!r.freight)return '';
    const f=r.freight,q=plan(s),stop=q.stops[f.stop];
    const first=f.sent<q.loadSize*(q.stops.length+1);
    const packed=f.sent%q.loadSize,carry=f.delivered&&packed?' · '+packed+' rolled forward':'';
    const split=Number.isInteger(f.supplies)?'<small>Raid haul · '+f.supplies+' to motel · '+f.amount+' to county freight</small>':'';
    return '<button type="button" class="cargo-ticket" data-action="freight" data-id="'+(f.delivered?f.stop:'route')+'">'+waybill+
      '<span><b>'+stop.place+(f.delivered?(first?' · Read reply':' · Reread letter'):' · Freight')+'</b>'+split+'<small>'+
      (f.delivered?'Delivered · Motel earned 1 favor'+carry:packed+' / '+q.loadSize+' packed after this load')+'</small></span></button>';
  }
  function panel(s,p,id,{esc}){
    const q=plan(s);
    // If another crew spends the reserve while this drawer is open, keep the
    // reader in place and explain why the confirmation disappeared.
    if(!s.colony.freight)return;
    const dest=q.stops[q.stop],done=Math.min(q.deliveries,q.stops.length);
    const reason=q.reason||(!p?'Sign the register to send supplies.':
      p.condition!=='Ready'||window.VacancyRaids.busy(s,p.id)||Object.values(s.runs).some(r=>r.crew.some(v=>v.playerId===p.id)||r.assistants.includes(p.id))?
        'Come back when you’re free to load the truck.':'');
    const notes=q.stops.slice(0,done).map((stop,i)=>
      '<details class="cargo-note" data-project="reply-'+i+'"'+(id===String(i)?' open':'')+'><summary>'+stop.place+'</summary>'+
      '<p>'+stop.letter+'</p></details>');
    // Keep the selected reply above the fold on short phones. Receipt links
    // retain the original stop index even after the truck starts a new lap.
    const selected=notes.findIndex((_,i)=>id===String(i));
    if(selected>0)notes.unshift(...notes.splice(selected,1));
    const label=q.cost+' shared supplies';
    const order=reason?'<p class="cargo-fine cargo-pause" tabindex="-1" role="status">'+esc(reason)+'</p>':
      '<details class="cargo-order" data-project="stock-'+q.target+'"><summary>Send from stock · '+label+'</summary>'+
      '<p>One truck a day for the whole motel. This leaves '+(q.free-q.cost)+' available after pledges. Once loaded, the crates stay on the truck.</p>'+
      '<button type="button" class="btn" data-action="hub-command" data-id="freight" data-target="'+q.target+'">Spend '+label+'</button></details>';
    const header='<div class="cargo-banner"><svg class="'+plates[q.stop]+'" viewBox="0 0 240 120" aria-hidden="true"><use href="assets/freight.svg#'+plates[q.stop]+'"/></svg><span>Next stop</span><strong>'+dest.place+'</strong>'+
      '<b>'+q.packed+' / '+q.loadSize+' crates</b></div>'+
      '<div class="cargo-boxes" aria-hidden="true">'+Array.from({length:q.loadSize},(_,i)=>'<i class="'+(i<q.packed?'loaded':'')+'"></i>').join('')+'</div>';
    const letters=notes.length?'<section class="cargo-mail"><h3>Replies · '+done+' of '+q.stops.length+'</h3>'+notes.join('')+'</section>':'';
    const highlight=selected!==-1;
    return {kicker:'Bob’s depot · '+q.sent+' crates packed',title:'County freight',body:
      (highlight?letters:'')+header+
      '<p class="cargo-explain">Every '+q.loadSize+' crates earn a favor for raids or gate defense. Each stop writes back on its first delivery. Leftovers go to the next stop.</p>'+
      '<p class="cargo-fine">Keep '+q.reserve+' supplies free. When the motel is secure, repeat ferry trips, county jobs and frequent group raids can pack extra cargo here. Check the split before signing up.</p>'+
      order+(highlight?'':letters),foot:''};
  }
  window.VacancyFreightUI={link,receipt,panel};
})();
