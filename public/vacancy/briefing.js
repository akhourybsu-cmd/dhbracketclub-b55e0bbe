// Read-only language for the posted job, the sign-up slip and the return.
// r may be a saved crew with a frozen pace, a new preview, or a locked job.
(() => {
  'use strict';
  const E=window.ColonyEngine, W=window.VacancyWorld;
  const packGoods={cistern:'water',waterway:'water',meal:'food',pantry:'food',garden:'food',ferry:'food',depot:'parts',pump:'parts',install:'parts'};
  const cargo=m=>packGoods[m.id] || 'materials';
  const practice=(s,p,at)=>p?.lastCampPractice!==Math.floor(window.ColonyCalendar.civil(at,s)/720);
  function benefit(s,m){
    if(m.delivery)return 'Restore '+m.delivery;
    if(m.signature)return W.place(m.signature).name+' upgrade';
    if(m.line)return m.stage?'Finish the call':'Open two routes';
    return ({
      pantry:'Lower upkeep',garden:s.colony.garden?'Finish the garden':'Plant the first bed',
      meal:'Prevent fatigue',clinic:'Repair shelter',install:'Extra ferry cargo',depot:'Van battery',
      ferry:'Shared supplies',pump:'Filter + supplies',spillway:'Shared supplies',rescue:'Bring someone home',
      waterway:'Water delivery',cistern:'Water + supplies',resettle:'New shelter'
    })[m.id] || (m.faction?'Supplies + scrap':m.location);
  }
  // One return for the whole motel per club day. Dispatch can straddle
  // midnight, and another crew or a staff member can finish first.
  function guestbook(s,p,m,back){
    if(!window.VacancySpareUI.enabled(s,p))return '';
    const letter=window.VacancyStays.current(s);
    if(!letter||s.stays.credits.length>=2||!letter.humanIds.includes(m.line&&m.stage?'night-line-ending':m.id))return '';
    const note=s.stays.lastHuman===E.day(back,s)
      ? 'Another crew already helped today. This shift won’t count twice.'
      : 'The first crew to finish a listed job successfully each day earns one errand for the motel.';
    return 'Guestbook · '+letter.title+' · '+note;
  }
  const L=window.VacancyLoot;
  const basePay=(s,m)=>(m.line?m.energy:m.tier)+window.VacancyPace.plan(s,m).bonus+
    ((m.line&&window.VacancyLine.signal(s,m).extra)||0);

  // Joining from the clipboard and from the board must show the same seat,
  // odds and last legal minute. An expiring county lead can close early.
  function openSeat(s,p,m){
    const run=s.runs[m.id];
    if(!p||run?.phase!=='recruiting'||run.crew.length!==1||!L.partnerJob(m))return null;
    const first=run.crew[0],lead=s.survivors.find(v=>v.id===first.playerId);
    const role=m.roles.find(v=>v.id!==first.role);
    if(!lead||!role||E.canJoin(s,p.id,m.id,role.id)||
      !L.partners(m,[first,{playerId:p.id,role:role.id}]))return null;
    const {last,open}=E.windowFor(s,m.id);
    if(!open)return null;
    const percent=fc=>Math.round(fc.checks[0].odds*100)+'%';
    const before=percent(E.forecast(s,m.id)),after=percent(E.forecast(s,m.id,p.id,role.id));
    const odds=before===after?'Chance stays '+after:'Chance '+before+' → '+after;
    const bonus=p.salvage+basePay(s,m)<99;
    return {lead,role,last,odds,bonus};
  }
  function brief(s,p,m,r,back,clock){
    const c=s.colony, people=r.crew.length, day=E.day(back,s);
    const practiceText=practice(s,p,back)?'The first camp shift or assist you finish after each refill earns 1 XP.':'You’ve earned your camp XP for this refill. The next one is available at '+clock(E.nextRefill(s.minute,s))+'.';
    const joining=r.phase==='open'||r.phase==='recruiting';
    const team=people+Number(!!p && joining && !E.canJoin(s,p.id,m.id));
    const who=s.survivors.find(v=>v.id===r.targetId) || s.survivors.filter(v=>v.condition==='Stranded').sort((a,b)=>a.rescueBy-b.rescueBy)[0];
    const pair=Number(team>1);
    const quote=m.id==='ferry'||m.faction?E.freightQuote(s,m,team):null;
    const freight=quote?.cap?quote.cap+' to the motel · '+(quote.min-quote.cap)+'–'+(quote.max-quote.cap)+' to county freight.':'';
    let why=m.description, result=m.reward, risk='', extra='';
    switch(m.id){
      case 'cistern':
        why='Strain the rainwater from the courtyard barrels for the diner.';
        result='+1 supply per worker'+(c.lastHaul!==day?' and +1 for the first haul of the day.':'.');
        extra=practiceText;
        break;
      case 'pantry':{
        why='Rain gets under the pantry door. A dry sack of flour means one less supply to find.';
        const before=E.night(s);
        const sameNight=back<=before.midnight;
        const after=joining&&p?E.quoteNight(s,{missionId:m.id,playerId:p.id}):null;
        const saved=after&&before.due>after.due;
        result=!sameNight?'The seal helps tomorrow night. It’s too late for tonight’s bill.':
          after&&!saved?after.crates.length<before.crates.length?
            'Bob can keep a stored crate in reserve. Tonight’s bill stays the same.':
            after.base>before.base?'The seal covers the extra mouth at dinner. Tonight’s bill stays the same.':
            'Tonight’s bill won’t drop. The minimum before crates is 1 supply.':
          'A dry pantry cuts upkeep by 1, down to a minimum of 1 before crates.';
        break;
      }
      case 'garden':
        why='The pool is empty. Bob wants to grow vegetables in the shallow end.';
        result=c.garden>=2?'Both beds are growing. The garden adds 1 supply every midnight.':
          c.garden?'Finish the second bed. The motel gets 1 supply every midnight.':'Plant bed 1 of 2. Finish both to earn 1 supply every midnight.';
        break;
      case 'meal':
        why='Pack a hot supper for the crew crossing the catwalk.';
        result='Crews leaving for the station or spillway after supper and before '+clock(c.wellFedUntil>s.minute?c.wellFedUntil:E.nextRefill(back,s))+' avoid fatigue on a costly crossing.';
        extra='A cook with a spice tin also earns the motel 1 extra supply once a day.';
        break;
      case 'clinic':
        why='Rain is dripping onto the recovery beds. Patch the roof before the next storm.';
        result=c.shelter>=5?'The roof is sound.':'Restore 1 shelter. The motel has '+c.shelter+' of 5 now.';
        break;
      case 'depot':
        why='The van won’t start. There may be a working battery at the county depot.';
        result='Bring the battery to the garage. Fit it on a separate shift to shorten trips and carry 1 extra crate for the motel or county on successful ferry trades.';
        risk='A costly success adds 1 notoriety, just like a failure.';
        extra='On an exceptional trip, the battery tester gets a pocket lamp for the catwalk.';
        break;
      case 'install':
        why=c.battery?'The depot crew brought back a battery. The van still needs it fitted.':c.van?'The van is back on the road.':'The van needs a working battery from the county depot.';
        result='The van shortens future shifts and adds 1 crate for the motel or county to every successful ferry trade.';
        break;
      case 'ferry':{
        const price=quote;
        why=price.light?'Bob booked a light load. Finish a county visit for a full order on the next booking.':
          'The ferry operator offers provisions for help unloading. One survivor can make the deal.';
        result=freight||price.min+'–'+price.max+' shared supplies with this crew.'+(pair?' Includes +1 for two workers.':' A second worker adds 1.')+(c.van?' Includes +1 for the van.':'');
        risk='A failed trade also costs 1 ferry trust.';
        extra='With two nights of base upkeep in stock, repeat orders are lighter. A successful county visit resets the order. A clean or exceptional trade earns 1 trust. At 3 trust the operator makes the deal easier.';
        break;
      }
      case 'pump':case 'spillway':{
        const pump=m.id==='pump';
        why=pump?'A marsh beast nests below the pumps. Get the filter out, then cross the catwalk.':'The filter is working. At low tide you can reach the sealed crates beyond the intake.';
        result=pump?'Recover the filter and 3 or 5 supplies. This opens the spillway.':'Bring back 6 supplies, or 9 on an exceptional haul.';
        const exposed=r.crew.find(v=>v.role==='intake') || r.crew[0];
        const name=s.survivors.find(v=>v.id===exposed?.playerId)?.name;
        risk='A failed crossing strands '+(name&&r.phase==='active'?name:'the intake worker (or the first volunteer if that role is empty)')+', even if the crew gets the cargo. Another survivor must finish a rescue within 24 hours or they’re lost.';
        extra='A costly haul adds 1 notoriety. A costly crossing takes 1 energy per worker, now or at refill. A hot meal at departure protects the crew. A first-aid pouch protects its owner. An exceptional crossing earns the survivor at risk a storm lantern.';
        break;
      }
      case 'rescue':{
        if(who&&r.phase==='locked'){
          why=who.name+' is still cut off beyond the catwalk.';
          result='There isn’t enough time for another rescue. Check the crew register at '+clock(who.rescueBy)+'.';
          break;
        }
        why=who?.condition==='Stranded'?who.name+' is cut off beyond the catwalk. Follow the crew’s marks.':'If the catwalk gives way, another survivor can follow the crew’s marks.';
        result=who?.condition==='Stranded'?'Get back by '+clock(who.rescueBy)+' to save '+who.name+'. No roll required.':'A rescue must finish within 24 hours of the failed crossing.';
        extra='One other survivor can make the trip alone and earn 2 XP. This shift uses no prepared gear.';
        break;
      }
      case 'resettle':
        why='The rooms are no longer safe. Move everyone to the next motel.';
        result='Start with 3 shelter and 3 extra supplies. You keep your pack and county records.';
        risk='The old buildings, installed fixtures, stored crates, garden and filter stay behind. The new town starts at level 1.';
        break;
      default:
        if(m.delivery){
          why='A missed delivery closed '+window.VacancyHandbook.services(m.delivery)+'. Pick up a '+m.delivery+' crate from the overflow shed.';
          result='The first crate clears the shortage. If a donation gets there first, Bob stores this crate or holds it until there’s room.'+(W.broken(s,'depot')&&['parts','materials'].includes(m.delivery)?' The depot still needs repairs.':'');
        }else if(m.signature){
          const building=W.place(m.signature);
          why='Bob tracked down the '+building.signature+' at the salvage yard.';
          result='Bring back the last part for '+building.name+'. Finish funding the upgrade at Bob’s depot.';
        }else if(m.faction){
          result=(freight||((2+pair)+'–'+(4+pair)+' shared supplies.'))+' '+(m.id==='waterway'?'Deliver water to the tanks.':m.id==='lead-town-0'?'Bring the passenger list to the bar.':'Build standing with '+m.location+'.');
          extra='Clean and exceptional visits also earn 1 favor for the motel.';
        }else if(m.line){
          result=window.VacancyLineUI.reward(s,m)+'.';
          const retry=p&&!window.VacancyLine.canPractice(s,p,m);
          const marks=window.VacancyRaids.threshold;
          const riskNote=c.awareness===marks-1?'One miss brings a patrol to the gate.':
            c.awareness>=marks?'A miss adds another mark while the patrol is out.':
            'A miss adds 1 notoriety. At '+marks+' the patrol comes.';
          const practiceNote=retry?'You’ve practiced this part. Another miss gives no XP.':
            p?.health===0?'At zero health, a miss gives no XP.':'Only your first miss on this part earns 1 XP.';
          const covered=p?.prepared?.padding||r.crew.find(row=>row.playerId===p?.id)?.padded;
          risk=riskNote+(covered?' Your lining prevents a wound.':p?.health?' You also lose 1 health.':'')+
            (p?.health<=1?' At 1 health or less, your roll loses 1. Rest until noon or midnight, or use first aid.':'');
          extra='Success earns '+m.energy+' XP. '+practiceNote;
        }
    }
    const key=cargo(m), base=basePay(s,m);
    const teamed=L.partners(m,r.crew)||!!openSeat(s,p,m);
    const scrap=base+Number(teamed);
    const full=p && p.goods[key]>=window.VacancyNorth.packLimit(p,key);
    const cash=p?Math.min(99-p.salvage,scrap):scrap;
    const personal=(full?'Pack full for '+key+' · no extra crate':'+1 '+key+' crate')+' · '+(cash?'+'+cash+' scrap':'Scrap full')+
      (cash>base?' (includes 1 for teamwork)':teamed?' · At the 99 scrap limit':'');
    if(freight){
      result+=' Every '+W.freightPlan(s,E.availableSupplies(s)).loadSize+' crates earn 1 favor.';
      extra='On repeat trips, the first booking sets the split. Keep '+quote.reserve+
        ' supplies free for county freight. See the Journal. '+extra;
    }
    // A successful return can also stock Six Fronts. The common yard
    // has a capacity per material, separate from the survivor's pack.
    const fronts=window.VacancyFronts, f=s.fronts;
    const material=m.tier>=2?'steel':m.id==='pantry'?'food':m.id==='garden'?'wood':null;
    const yard=f&&fronts&&material&&!c.displaced?fronts.labels[material]+
      (f.stock[material]>=fronts.cap(f)?' storage full':' +1 if there’s room'):'';
    return {why,result,risk,extra,freight,personal,key,practiceText,yard,guest:guestbook(s,p,m,back)};
  }
  // Keep the saved objective result intact. The return is a separate roll.
  function crossing(r){
    if(!['pump','spillway'].includes(r.missionId))return '';
    return r.tokens?.find(t=>t.startsWith('Return · '))?.slice('Return · '.length)||'';
  }
  function rescueTarget(s,r){
    if(crossing(r)!=='Failure')return;
    return s.survivors.find(p=>p.condition==='Stranded'&&p.rescueBy===r.minute+1440);
  }
  window.VacancyBriefing={benefit,brief,crossing,rescueTarget,openSeat};
})();
