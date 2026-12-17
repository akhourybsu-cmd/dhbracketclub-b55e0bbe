// Recommendations are quotes over the signed-in survivor, never commands.
// The pack, shift and staff screens still own all choices and confirmations.
(() => {
  'use strict';
  const E=window.ColonyEngine, W=window.VacancyWorld, L=window.VacancyLoot;
  const D=window.VacancyDesk, A=window.VacancyStaff;
  const {amount}=window.VacancyPack;
  const campJobs=['cistern','clinic','garden','pantry','meal'].map(id=>E.MISSIONS.find(m=>m.id===id));
  const action=(priority,art,title,why,route,id,label)=>({
    priority,group:'survivor',title,why,art,next:{action:route,id,label}
  });
  const pack=(priority,art,title,why,id)=>action(priority,art,title,why,'my-character','pack:'+id,'Check pack');
  const staff=(priority,title,why)=>action(priority,'users',title,why,'spare','staff','My people');

  function recovery(s,p,list,low){
    if(!low&&p.health>L.healthCap-2)return;
    const shop=s.colony.town.shop;
    const cart=shop?.rotation===Math.floor(s.minute/60)&&W.level(s,'trade')>=2&&W.open(s,'trade')
      ?shop.stock.map(id=>L.items[id]).filter(i=>i?.price<=p.salvage&&L.canGive(p,i.art)):[];
    const refill=E.clock(E.nextRefill(s.minute,s),s);
    const wounded=L.weak(p),roll=cart.find(i=>i.kind==='heal');
    if(p.health<=L.healthCap-2&&!L.useReason(s,p,'bandage')){
      list.push(pack(wounded?85:53,'plus','Use a first aid roll','Restore 2 health from your pack.'+
        (wounded?' This clears the −1 penalty on risky shifts.':''),'bandage'));
    }else if(wounded){
      if(roll)list.push(action(85,'plus','Find first aid','The trader has a first aid roll for '+roll.price+
        ' scrap. Use it from your pack to clear the −1 penalty.','hub-place','trade','See the cart'));
      else list.push(action(72,'plus','Check your recovery','You regain 1 health at '+refill+
        '. Risky shifts take a −1 penalty until you reach 2 health.','clock','','Check the clock'));
    }
    if(!low)return;
    // Prefer the strongest provision that fits. If all would spill, waste the least.
    const gap=p.maxEnergy-p.energy;
    const food=Object.values(L.items).filter(i=>i.energy&&!L.useReason(s,p,i.art));
    const best=food.filter(i=>i.energy<=gap).sort((a,b)=>b.energy-a.energy)[0]||
      food.sort((a,b)=>a.energy-b.energy)[0];
    if(best){
      list.push(pack(80,'lightning',best.name,'Recover '+amount(Math.min(best.energy,gap))+
        ' energy now or wait for the refill at '+refill+'.',best.art));
    }else{
      const offer=cart.filter(i=>i.energy).sort((a,b)=>a.price-b.price)[0];
      if(offer&&!list.some(row=>row.next.action==='hub-place')){
        list.push(action(80,'lightning','Pick up a provision',offer.name+' costs '+offer.price+
          ' scrap. Use it from your pack for '+amount(Math.min(offer.energy,gap))+' energy.','hub-place','trade','See the cart'));
      }else if(!list.some(row=>row.next.action==='clock')){
        list.push(action(49,'clock','Check the next refill','You have '+amount(p.energy)+' energy. Your next refill is at '+refill+
          (p.tired?' with 1 less energy from fatigue.':'.'),'clock','','See schedule'));
      }
    }
  }

  function equipment(s,p,short){
    if(!L.useReason(s,p,'winch'))return pack(65,'tool','Fit the yard winch',
      'It shortens new shifts for everyone while Bob’s depot is working.','winch');
    if(!L.useReason(s,p,'bell'))return pack(64,'shield','Hang the night bell',
      'It adds 1 to future watches with volunteers at the gate.','bell');
    if(short||L.weak(p)||s.colony.awareness>=window.VacancyRaids.threshold-1||s.colony.town.defense)return;
    const id=['map','padding'].find(key=>!L.useReason(s,p,key));
    if(id&&E.MISSIONS.some(m=>m.difficulty&&m.minCrew===1&&!E.canJoin(s,p.id,m.id))){
      return pack(48,id==='map'?'map':'shield','Prepare '+L.items[id].name.toLowerCase(),
        window.VacancyPack.description(id)+' Pack it before signing up.',id);
    }
  }

  function training(s,p){
    if(p.points){
      const choices=E.STATS.some(stat=>p.stats[stat]<L.skillCap)?'a skill or your maximum energy':'your maximum energy';
      return action(75,'users','Spend your training '+(p.points===1?'point':'points'),
        'Level '+p.level+' · '+p.points+(p.points===1?' point':' points')+' ready. Spend 1 to add ¼ to '+choices+'.',
        'my-character','training','Choose an upgrade');
    }
    // The job earns practice in the refill period when it finishes. A job
    // booked at 11:59 can still count after this morning’s XP was spent.
    if(!p.lastActive)return;
    const m=campJobs.find(job=>{
      if(E.canJoin(s,p.id,job.id))return false;
      const pace=window.VacancyPace.plan(s,job);
      const at=s.runs[job.id]?.endsAt??s.minute+pace.window+pace.duration;
      return p.lastCampPractice!==W.period({...s,minute:at});
    });
    if(m){
      const promote=p.xp===5;
      return action(promote?73:51,'lightning',promote?'One XP to level '+(p.level+1):'Earn 1 XP at camp',
        'Finish “'+m.name+'” '+(promote?'to refill your energy and earn a training point.':
          'to reach '+(p.xp+1)+'/6 XP. Your first camp shift after each refill counts.'),
        'mission',m.id,'Review the shift');
    }
  }

  function people(s,p,short){
    if(!window.VacancySpareUI.enabled(s,p))return;
    const status=A.status(s,p);
    if(status.reason)return;
    const book=A.state(p);
    if(!status.home&&status.free&&A.applicants(s,p).length)return staff(67,'Give out a spare key',
      'You have a room ready. Hiring is free. Each duty costs 1 food or water from your pack.');
    const key=A.nextKey(s,p);
    if(!key.reason)return staff(66,book.rooms?'Fit another staff room':'Set up your first staff room',
      (key.offer.scrap?'The next key costs '+key.offer.scrap+' scrap.':'Your first key is free.')+
      ' Staff can work while you’re out on a shift.');
    // Non-hazardous staff duties can be arranged by radio during a shift.
    const pay=p.goods.food?'food':p.goods.water?'water':null;
    if(!pay)return;
    const posts=[];
    if(short&&!s.staff?.kitchen)posts.push(['supper','A hot supper covers 1 missing supply tonight.']);
    if(!s.north?.ending&&!p.north?.stop&&!book.radio&&!book.ticket)posts.push(['radio','Find the shelter on North Road without searching the map.']);
    if(window.VacancyMarket.canRepair(p))posts.push(['repair','Restore a charge to a worn scouting tool.']);
    for(const [post,reason] of posts){
      for(const worker of book.people){
        if(A.availableAt(s,worker)>s.minute||book.jobs.some(j=>j.id===worker.id||j.partner===worker.id))continue;
        // Use the same preview as the planner for posted duties, kitchen
        // hours, paid crates, room capacity, tools and simultaneous jobs.
        try { A.plan(s,p,[{id:worker.id,post,pay}]); }
        catch { continue; }
        return staff(post==='supper'?82:57,A.posts[post].name,reason+' '+worker.name+' can do it for 1 '+pay+'.');
      }
    }
  }

  function list(s,p){
    if(p?.condition!=='Ready'||s.colony.displaced)return [];
    const rows=[],free=window.VacancyNorth.free(s,p);
    const low=free&&E.availableEnergy(s,p.id)<1,short=E.night(s).short>0;
    if(free){
      recovery(s,p,rows,low);
      rows.push(training(s,p),equipment(s,p,short));
    }
    rows.push(people(s,p,short));
    if(D.open(s,p)){
      const {minutes}=D.quote(s,p);
      const stamps=p.desk?.stamps||[],oneLeft=stamps.length===D.kinds.length-1;
      const {supply,scrap}=D.rewards(s,p);
      if(minutes)rows.push(action(78,'clock','Bring your crew back sooner',
        'File a desk puzzle to cut up to '+minutes+(minutes===1?' minute':' minutes')+' from this shift. No energy needed.',
        'desk','','Front desk'));
      else if(oneLeft||!free||low||(short&&supply)){
        const page=(p.desk?.cards||0)<12;
        const prize=supply?'The first full card today earns the motel 1 supply.':
          scrap?'A full card earns you 1 scrap this refill.':page?'Finish the card to uncover another page of the red suitcase.':
          'Practice only. No more rewards this refill.';
        rows.push({...action(short&&supply?81:!supply&&!scrap&&!page?8:oneLeft?58:45,'board',oneLeft?'One stamp to go':'Work the front desk',
          stamps.length+'/3 stamps. '+prize,'desk','','See the puzzles'),kind:!supply&&!scrap&&!page?'Practice':''});
      }
    }
    if(!free||low){
      const paid=window.VacancyPatch.payable(s,p);
      rows.push({...action(paid?57:7,'radio','Connect the switchboard',
        'Light every socket for '+(paid?'1 scrap.':'practice.')+' No energy needed. It won’t shorten a shift.',
        'patch','','Open switchboard'),kind:paid?'':'Practice'});
    }
    return rows.filter(Boolean).sort((a,b)=>b.priority-a.priority);
  }
  window.VacancySurvivorActions={list};
})();
