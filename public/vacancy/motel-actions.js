// Advice on the office board opens previews only. Read the current bill and
// the crew's actual shift quote each time the club sends a new snapshot.
(() => {
  'use strict';
  const E=window.ColonyEngine,W=window.VacancyWorld;
  const jobs=new Map(E.MISSIONS.map(m=>[m.id,m]));
  const counters={food:'food',water:'water',materials:'depot',parts:'armory'};
  const art={water:'wave',food:'meal',materials:'crate',parts:'tool',cistern:'wave',
    pantry:'meal',garden:'leaf',meal:'meal',ferry:'ferry',pump:'pump',spillway:'pump'};
  const supplies=n=>n+(n===1?' supply':' supplies');
  const task=(priority,title,why,icon,action,id,label)=>({
    priority,group:'motel',title,why,art:icon,next:{action,id,label}
  });
  const shift=(priority,id,why,title=jobs.get(id).name)=>task(priority,title,why,
    art[jobs.get(id).delivery||id]||'tool','mission',id,'Review shift');
  const town=(priority,id,title,why,icon)=>task(priority,title,why,icon,'hub-place',id,'Visit '+W.place(id).name);
  const can=(s,p,id)=>!E.canJoin(s,p.id,id);
  function end(s,id){
    if(s.runs[id])return s.runs[id].endsAt;
    const pace=window.VacancyPace.plan(s,jobs.get(id));
    return s.minute+pace.window+pace.duration;
  }

  function tonight(s,p,b,midnight,key,free){
    const critical=b.damage&&s.colony.shelter===1;
    const priority=critical?95:b.damage?91:88;
    const warning='Short by '+supplies(b.short)+'. '+(critical?'The last room is at risk. ':b.damage?'We could lose 1 shelter. ':'');
    const check=()=>task(free?priority:82,'Check tonight’s bill',warning+
      (s.survivors.length>1?'See who can make a delivery before midnight.':'Check what Bob can use at midnight.'),
      'crate','ledger','tonight','Check motel status');
    if(!free)return check();
    if(key)return town(priority,counters[key],'Bring 1 '+key+' crate',warning+
      (s.colony.town.short.includes(key)?'Reopen storage and save 1 supply tonight.':'A crate from your pack covers 1 supply tonight.'),art[key]);
    // The engine settles completed shifts before charging the midnight bill.
    const inTime=id=>can(s,p,id)&&end(s,id)<=midnight;
    const help=id=>inTime(id)&&E.quoteNight(s,{missionId:id,playerId:p.id}).short<b.short;
    const c=s.colony,t=c.town;
    if(help('cistern')){
      const q=E.quoteNight(s,{missionId:'cistern',playerId:p.id});
      return shift(priority,'cistern',warning+'With you, '+(q.short?'we’ll still need '+supplies(q.short):'tonight’s bill is covered')+'.');
    }
    if(c.garden===1&&help('garden'))return shift(priority,'garden',warning+
      'The second bed earns 1 supply every midnight, starting tonight.','Finish the pool garden');
    if(help('pantry'))
      return shift(priority,'pantry',warning+'Seal the storeroom door to take 1 supply off tonight’s bill.');
    if(p.items.includes('Spice tin')&&help('meal')&&c.cookSupplyDay!==E.day(end(s,'meal'),s))
      return shift(priority,'meal',warning+'Your spice tin earns the motel 1 supply with this meal.');
    const trades=t.tradeAt===W.period(s)?t.tradeCount:0;
    if(W.open(s,'trade')&&trades<W.tradeLimit(s)&&p.salvage>=W.rate(s))
      return town(priority,'trade','Trade for supplies',warning+'Exchange '+W.rate(s)+' of your scrap for 1 shared supply.','crate');
    if(critical&&inTime('clinic'))return shift(priority,'clinic',
      'We’re down to the last room. Restore 1 shelter before the shortfall costs us the motel.');
    return check();
  }

  function development(s,p,b){
    const c=s.colony,t=c.town;
    if(can(s,p,'install'))return shift(66,'install','The battery is dry. The van shortens new shifts and carries 1 extra crate for the motel or county on successful ferry trades.');
    if(can(s,p,'garden'))return shift(62,'garden',c.garden?
      'One bed left. With both growing, the garden earns 1 supply every midnight.':
      'Turn the empty pool into a garden. Two shifts earn the motel 1 supply every midnight.',c.garden?'Finish the pool garden':'Plant the first bed');
    // Keep risky jobs off the shortlist when one more mark could bring the patrol.
    if(t.defense||c.awareness>=window.VacancyRaids.threshold-1||window.VacancyLoot.weak(p))return;
    const affordable=id=>can(s,p,id)&&(s.runs[id]||b.left>=jobs.get(id).supplyCost);
    if(affordable('depot'))return shift(56,'depot','The van needs a battery. This trip costs the crew 1 shared supply and can draw patrols.');
    if(c.van&&c.trust<3&&can(s,p,'ferry'))return shift(49,'ferry',E.ferryQuote(s).light?
      'Light load. Finish a county visit for a full order on the next booking.':
      'The van carries extra supplies. A clean trade builds trust. At 3 trust, deals get easier.');
    const site=c.filter?'spillway':'pump';
    if(affordable(site)&&(s.runs[site]?.crew.length||s.survivors.some(v=>v.id!==p.id&&can(s,v,site))))
      return shift(44,site,(c.filter?'Bring back supplies from the tunnel.':'Recover the filter to open the spillway.')+
        ' Take a partner. A failed crossing can strand a survivor.');
  }

  function construction(s,p,b){
    const t=s.colony.town;
    const source=p.salvage?'1 personal scrap':b.free&&b.left?'1 spare supply':null;
    if(W.broken(s,'depot')){
      const {paid,cost}=t.damage.depot;
      if(source)return town(78,'depot','Repair Bob’s depot',paid+' of '+cost+' paid. Chip in '+source+' to help reopen storage and building projects.','tool');
      return;
    }
    if(b.short)return;
    const sites=s.fronts?[...W.facilities,W.place('perimeter')]:W.facilities;
    const active=sites.filter(v=>t.work[v.id]&&!t.pending[v.id]);
    const missing=active.find(v=>t.levels[v.id]===4&&!t.found[v.id]&&can(s,p,'fetch-'+v.id));
    if(missing)return shift(65,'fetch-'+missing.id,'Bob needs this for the last upgrade at '+missing.name+'.');
    if(!source)return;
    const project=active.find(v=>t.levels[v.id]<4||t.found[v.id]||t.work[v.id]<W.projectCost(s,v.id)-1);
    if(project)return town(56,'depot','Help finish '+project.name,
      t.work[project.id]+' of '+W.projectCost(s,project.id)+' paid. Contribute '+source+' at the depot.','tool');
    if(Object.values(t.work).some(Boolean))return;
    if(t.levels.trade===1&&W.open(s,'trade'))
      return town(46,'trade','Build the cart yard','Start with '+source+'. Level 2 unlocks the hourly cart and cheaper supply trades.','crate');
    const storage=t.levels.food+t.levels.water;
    if(storage<5&&W.open(s,'water')&&W.open(s,'food')){
      const place=t.levels.food<t.levels.water?'food stores':'water tanks';
      return town(45,'depot','Expand the '+place,'Food and water levels add up to '+storage+'. At 5, Bob cuts upkeep by 1, down to a minimum of 1.','crate');
    }
  }

  function list(s,p){
    const c=s.colony,t=c.town;
    if(c.displaced||p?.condition!=='Ready')return [];
    const b=E.night(s),free=window.VacancyNorth.free(s,p);
    const midnight=window.ColonyCalendar.next(s.minute,s,1440);
    const crates={};
    if(free)for(const k of W.goods)if(p.goods[k])crates[k]=window.VacancyMotel.previewDelivery(s,k);
    const cover=W.goods.find(k=>crates[k]?.covered);
    const rows=[];
    function add(row){
      if(row&&!rows.some(r=>r.next.action===row.next.action&&r.next.id===row.next.id))rows.push(row);
    }
    if(b.short)add(tonight(s,p,b,midnight,cover,free));
    if(!free)return rows;

    let recovery=false;
    for(const key of t.short){
      const services=W.facilities.filter(v=>v.supply===key&&!W.broken(s,v.id)).map(v=>v.name).join(' and ');
      const id='service-'+key;
      // Donating now would only open the counter. Let the crew restore it
      // first if Bob can still count this kind of crate and there's time
      // for a separate donation. Suggest one such route at a time.
      if(b.short&&!cover&&crates[key]&&can(s,p,id)&&end(s,id)<midnight){
        const q=E.quoteNight(s,{missionId:id,playerId:p.id});
        if(q.short===b.short&&!q.crates.includes(key)){
          if(!recovery)add(shift(80,id,'Keep your '+key+' crate. Finish this shift first, then donate it at '+
            W.place(counters[key]).name+' before midnight to '+(q.short===1?'cover the last supply.':'cut the shortage by 1.')));
          recovery=true;
          continue;
        }
      }
      if(crates[key])add(town(crates[key].clearsAtMidnight?41:77,counters[key],'Deliver 1 '+key+' crate',
        'Reopen '+services+' now. '+(crates[key].clearsAtMidnight?
          'Keep the crate if you can wait for tonight’s paid bill.':crates[key].covered?
            'This also saves 1 supply tonight.':'The crate reopens service but won’t lower tonight’s bill.'),art[key]));
      else if(can(s,p,id)&&end(s,id)<=midnight)add(shift(77,id,'Check the overflow sheds to reopen '+services+'.'));
    }
    if(c.shelter<=2&&can(s,p,'clinic')&&(!b.damage||end(s,'clinic')<=midnight))
      add(shift(76,'clinic','Shelter is down to '+c.shelter+' of 5. Patching the roof restores 1.'));
    if(W.broken(s,'depot'))add(construction(s,p,b));
    if(rows.length)return rows.sort((a,b)=>b.priority-a.priority);

    const first=window.VacancyGuidance.firstJob(s,p);
    if(first){
      const after=E.quoteNight(s,{missionId:first,playerId:p.id});
      if(after.short>b.short)return [task(88,'Wait for midnight',
        'Starting now would leave the motel short by '+supplies(after.short)+'. Check the clock before your first shift.',
        'clock','clock','','See the clock')];
      return [shift(81,first,first==='cistern'?
        'The diner needs clean water. One safe shift earns shared supplies, even if you work alone.':
        'Start with a safe shift at the motel. '+jobs.get(first).description)];
    }
    if(cover&&!b.plate)add(town(59,counters[cover],'Share 1 '+cover+' crate',
      'You can keep this crate or donate it to save 1 shared supply at midnight.',art[cover]));
    add(development(s,p,b));
    add(construction(s,p,b));
    if(can(s,p,'clinic'))add(shift(40,'clinic','Shelter is at '+c.shelter+' of 5. Patch the roof to restore 1.'));
    return rows.sort((a,b)=>b.priority-a.priority);
  }

  window.VacancyMotelActions={list};
})();
