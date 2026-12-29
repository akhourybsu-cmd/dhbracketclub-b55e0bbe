// Personal keys stay with the member. Only the kitchen and the guestbook are shared.
// This module runs for quotes in the game and for authoritative actions in vacancy-state.
(() => {
  'use strict';

  const data=()=>globalThis.VacancySpareData;
  const world=()=>globalThis.VacancyWorld;
  const today=s=>Math.floor(globalThis.ColonyCalendar.civil(s.minute,s)/1440)+1;
  const midnight=s=>globalThis.ColonyCalendar.next(s.minute,s,1440);
  const assert=(ok,why)=>{if(!ok)throw Error(why);};
  const create=()=>({
    rooms:0,duties:0,people:[],jobs:[],reports:[],memorial:[],alumni:[],
    ticket:false,radio:false,note:false,safeWalks:0,coat:false,parcel:false,
  });
  const state=p=>p?.staff||create();
  function init(s){
    s.staff??={kitchen:null,stays:{}};
    for(const p of s.survivors){
      if(p.staff?.returns)refundGoods(p);
      // Older stays may already be underway. Only share the return minute.
      for(const job of p.staff?.jobs||[]){
        if(job.guestId && s.staff.stays[job.post]===job.guestId)
          (s.staff.guestSlips??={})[job.post]=job.ends;
      }
    }
    return s;
  }
  function report(s,b,title,text){
    b.reports.unshift({minute:s.minute,title,text});
    b.reports.length=Math.min(b.reports.length,data().tune.limits.retainedReports);
  }

  function status(s,p){
    const b=state(p);
    const reason=!p||p.condition!=='Ready'?'Your survivor must be ready to give an order.':
      s.colony.displaced?'Resettle the motel first.':
      !world().open(s,'housing')?'Restore water service to reopen Housing.':'';
    const busy=p&&(globalThis.VacancyRaids?.busy(s,p.id)||Object.values(s.runs).some(r=>
      r.crew.some(v=>v.playerId===p.id)||r.assistants.includes(p.id)));
    const home=reason||(busy?'Come home from your assignment first.':'');
    const capacity=reason?0:Math.min(b.rooms,world().level(s,'housing'));
    const reopens=b.reopens>s.minute?b.reopens:null;
    const free=Math.max(0,capacity-b.people.length-(reopens?b.closedRooms:0));
    return {reason,home,capacity,free,reopens};
  }
  function nextKey(s,p){
    const b=state(p),offer=data().tune.keys[b.rooms]||null,missing=[];
    if(!offer)return {number:null,offer,missing,reason:'All three rooms are fitted.'};
    if((p?.level||0)<offer.level)missing.push('level');
    if(world().level(s,'housing')<offer.housing)missing.push('housing');
    if(b.duties<offer.duties)missing.push('duties');
    if((p?.salvage||0)<offer.scrap)missing.push('scrap');
    return {number:b.rooms+1,offer,missing,reason:status(s,p).home||(missing.length?'Meet the new room requirements first.':'')};
  }

  // Each of the six named applicants has a unique story. A new hire may share
  // their trade and portrait, but never replaces a name in the memorial.
  function applicants(s,p){
    const b=state(p),date=today(s),pool=data().chapter.people;
    const shown=b.pinned?[b.pinned]:[];
    const names=data().tune.recurringNames;
    const hired=[...b.people,...b.memorial,...b.alumni];
    const anchor=b.firstDay??date;
    const start=((date-anchor)%2)*3;
    for(let slot=0;slot<3;slot++){
      const person=pool[start+slot];
      if(shown.some(w=>w.portrait===person.id))continue;
      if(b.people.some(w=>w.portrait===person.id))continue;
      let name=person.name;
      if(b.named?.includes(person.id)){
        const n=date*3+slot;
        for(let i=0;i<names.first.length*names.last.length;i++){
          const j=n+i;
          name=names.first[j%names.first.length]+' '+names.last[(Math.floor(j/names.first.length)+j*7)%names.last.length];
          if(![...shown,...hired].some(w=>w.name===name))break;
        }
      }
      const id='w'+(date*3+slot);
      if(b.takenToday?.includes(id))continue;
      shown.push({id,name,trade:person.trade,portrait:person.id,apprenticeships:person.apprenticeships,history:0});
    }
    return shown;
  }
  function availableAt(s,w){
    const since=w.lastAt==null?0:w.lastAt+data().tune.limits.elapsedGapMinutes;
    return Math.max(s.minute,since,w.restUntil||0,w.lastDay===today(s)?midnight(s):0);
  }

  const posts={
    supper:{name:'Keep supper warm',trade:'Cook',times:[60,90],place:'Diner',open:'bar',
      detail:'One covered plate pays one missing supply at midnight. No pantry surplus.'},
    radio:{name:'Trace the call',trade:'Radio operator',times:[60,90],place:'Motel office',open:'news',
      detail:'Save the call from Mile 9 for the North Road.'},
    walk:{name:'Walk the route',trade:'Scout',times:[90,120],place:'North Road',field:true,
      detail:'Find the ticket and keep one route note for safer field work.'},
    repair:{name:'Sort the tool cart',trade:'Mechanic',times:[90,120],place:'Garage',open:'depot',
      detail:'Restore one charge to a worn scouting tool.'},
    recover:{name:'Cover a recovery',trade:'Nurse',times:[60,90],place:'Clinic',
      detail:'Shorten one staff injury by up to six hours. Each injury can be treated once.'},
    hold:{name:'Hold a parcel',trade:'Porter',times:[60,90],place:'Receiving',open:'trade',
      detail:'Set aside a parcel hold for the next North Road exchange.'},
    parcel:{name:'A case in the rain',trade:'Scout',times:[90,120],place:'Mile 9',field:true,
      detail:'One chance to recover a paper greenhouse. Nobody can be hurt.'},
    safe:{name:'Take the marked road',trade:'Scout',times:[120,150],place:'Bus lot',field:true,
      detail:'Recover the coat over two safe trips on different dates.'},
    pair:{name:'Send two people',trade:'Scout',times:[120,150],place:'Bus lot',field:true,
      detail:'Recover the coat in a pair. Only the lead can be hurt. Both return.'},
    solo:{name:'Go alone',trade:'Scout',times:[120,150],place:'Bus lot',field:true,
      detail:'One trip for the coat. The person you send could die.'},
  };
  function postsFor(s,p){
    const all={...posts};
    const stays=globalThis.VacancyStays?.offers(s,p)||{};
    for(const [id,offer] of Object.entries(stays))all[id]={...offer,times:[60,90],place:'Guest room',
      detail:'Help the current guest with one request.'};
    return all;
  }
  function risk(kind,note=false){
    if(kind==='parcel')kind='uncertain';
    assert(['safe','uncertain','pair','solo'].includes(kind)&&typeof note==='boolean','Choose a field posting.');
    const lost=Number(kind==='solo'),empty=kind==='uncertain'?2-Number(note):0;
    const injured=kind==='solo'||kind==='pair'?2-Number(note):0;
    return {lost,empty,injured,success:12-lost-empty-injured};
  }
  function result(kind,note,draw){
    assert(Number.isInteger(draw)&&draw>=1&&draw<=12,'Invalid field draw.');
    for(const [outcome,faces] of Object.entries(risk(kind,note))){
      if(draw<=faces)return outcome;
      draw-=faces;
    }
  }
  const red=post=>post==='solo'||post==='pair';
  function timing(s,p,w,post,info=postsFor(s,p)[post]){
    assert(info,'That posting has closed.');
    const specialist=w.trade===info.trade||w.second===info.trade;
    let minutes=info.times[specialist?0:1],tool=null;
    const has=key=>globalThis.VacancyMarket?.has(p,key);
    if(!specialist&&post==='supper'&&has('carrier')){
      tool='carrier';minutes=60;
    }else if(['walk','hold'].includes(post)&&has('cart')){
      tool='cart';minutes=Math.max(30,minutes-20);
    }else if((red(post)||post==='parcel')&&!state(p).note&&has('pencil'))tool='pencil';
    return {minutes,tool};
  }
  const duration=(s,p,w,post)=>timing(s,p,w,post).minutes;

  // Build the whole order without mutating the save. All payment amounts,
  // specialists, deadlines and chances are recalculated on the host.
  function plan(s,p,rows){
    const b=state(p),desk=status(s,p),used={food:0,water:0},orders=[];
    assert(!desk.reason,desk.reason);
    assert(Array.isArray(rows)&&rows.length>0&&rows.length<=3,'Choose one to three duties.');
    const options=postsFor(s,p);
    // Spend only the simulated tool charges while quoting. Two cart jobs may
    // share the last charge, but only the first can get the time saving.
    const preview={staff:{repair:b.repair,note:b.note},market:{locker:(p.market?.locker||[]).map(item=>({...item}))}};
    let stayCount=0;
    const booked=new Set(b.jobs.flatMap(j=>j.partner?[j.id,j.partner]:[j.id]));
    const filled=new Set(b.jobs.map(j=>j.post));
    let field=b.jobs.some(j=>posts[j.post]?.field);
    function assign(id,pay){
      const person=b.people.find(w=>w.id===id);
      assert(person,'Choose one of your people.');
      assert(!booked.has(id),'Choose a different person for each duty.');
      assert(availableAt(s,person)<=s.minute,person.name+' needs more rest.');
      assert(pay==='food'||pay==='water','Choose food or water from your own pack.');
      assert(Number.isInteger(p.goods[pay])&&++used[pay]<=p.goods[pay],'You need another '+pay+' crate for this plan.');
      booked.add(id);
      assert(booked.size<=desk.capacity,'Housing has fewer active rooms. Leave one person off duty.');
      return person;
    }
    for(const row of rows){
      assert(row&&typeof row==='object'&&!Array.isArray(row),'Check the duty list.');
      const {id,post,pay}=row;
      assert(typeof post==='string'&&Object.hasOwn(options,post),'Choose an open posting.');
      const info=options[post];
      assert(!filled.has(post),'Choose a different duty for each person.');
      filled.add(post);
      if(info.open)assert(world().open(s,info.open),'Reopen '+world().place(info.open).name+' first.');
      if(info.field){
        assert(!field,'Only one staff party can take the road.');
        field=true;
      }
      const w=assign(id,pay),{minutes,tool}=timing(s,preview,w,post,info);
      if(row.tool!==undefined)assert(row.tool===tool,'The tools in your locker changed. Review the plan again.');
      if(tool)globalThis.VacancyMarket.use(preview,tool);
      const job={id,post,pay,starts:s.minute,ends:s.minute+minutes,day:today(s),name:info.name,tool};
      if(red(post)){
        assert(!desk.home,desk.home);
        assert(b.rooms>=2&&b.safeWalks>=3,data().copy.redLocked.body);
        if(post==='pair'){
          assign(row.partner,row.extra);
          job.partner=row.partner;job.extra=row.extra;
        }else assert(row.name===w.name,'Confirm the solo risk by name.');
        job.withdrawUntil=s.minute+data().tune.risk.redWithdrawMinutes;
        job.ends+=data().tune.risk.redWithdrawMinutes;
        job.refundable=true;
      }
      if(red(post)||post==='parcel'){
        job.note=!!b.note||tool==='pencil';
        if(row.note!==undefined)assert(row.note===job.note,'The odds have changed. Check the posting again.');
      }
      if(['solo','pair','safe'].includes(post))assert(!b.coat,'The coat is already in the register.');
      if(post==='safe')assert(b.lotDay!==today(s),'Return on a different date for the coat.');
      if(post==='parcel')assert(!b.parcel,'The trip to the shelter is already written up.');
      if(post==='supper'){
        assert(!s.staff?.kitchen,'Another cook has the kitchen tonight.');
        assert(job.ends<=midnight(s),'Supper would be ready after midnight.');
      }
      if(post==='radio')assert(!b.radio,'The recording is already under your key.');
      if(post==='walk')assert(!b.note||b.safeWalks<3,'You already have a route note. Use it before another walk.');
      if(post==='hold'){
        assert(!b.hold,'Your last parcel is still on hold.');
        assert(!s.north?.ending&&(p.north?.swaps||0)<data().tune.contact.exchangesLifetime,'No trades remain on North Road.');
        assert(!s.north?.deadline||s.north.deadline>job.ends+data().tune.contact.quoteMinutes,'There is no time to extend the price.');
      }
      if(post==='repair')assert(!b.repair&&globalThis.VacancyMarket?.canRepair(p),'No scouting tool needs a charge.');
      if(post==='recover'){
        const injured=b.people.filter(v=>!v.treated&&v.restUntil>job.ends+120).sort((a,z)=>z.restUntil-a.restUntil)[0];
        assert(injured,'Nobody needs more nursing.');
        job.patient=injured.id;
      }
      if(info.guestId!=null){
        assert(row.guestId===info.guestId&&!s.staff.stays[post],'The guest’s request has changed.');
        assert(++stayCount<=globalThis.VacancyStays.remaining(s),'The guest needs fewer errands.');
        job.guestId=info.guestId;
      }
      orders.push(job);
    }
    return {orders,used,left:{food:p.goods.food-used.food,water:p.goods.water-used.water}};
  }

  const party=job=>job.partner?[job.id,job.partner]:[job.id];
  const person=(b,id)=>b.people.find(w=>w.id===id);
  function dispatch(s,p,target){
    let rows;
    try{rows=JSON.parse(target);}catch{throw Error('Review the duty list again.');}
    const b=p.staff,{orders,left}=plan(s,p,rows);
    for(const row of rows){
      const keys=['id','post','pay','tool'];
      if(red(row.post)||row.post==='parcel'){
        assert(typeof row.note==='boolean','Review the field odds first.');
        keys.push('note');
      }
      if(row.post==='solo')keys.push('name');
      if(row.post==='pair')keys.push('partner','extra');
      if(row.post==='stay0'||row.post==='stay1')keys.push('guestId');
      assert(Object.keys(row).every(k=>keys.includes(k)),'Review the assignment details again.');
    }
    Object.assign(p.goods,left);
    // A cancelled red order may be replaced within the same server minute.
    // Its original withdrawal button must not cancel the replacement.
    b.signing=b.lastSigned===s.minute?b.signing+1:0;
    b.lastSigned=s.minute;
    for(const job of orders){
      job.token=job.id+':'+job.starts+(b.signing?':'+b.signing:'');
      if(job.tool)job.payment=globalThis.VacancyMarket.use(p,job.tool);
      if(job.note&&!job.tool)b.note=false;
      if(job.post==='supper')s.staff.kitchen={ready:false,expires:midnight(s)};
      if(job.guestId){
        s.staff.stays[job.post]=job.guestId;
        (s.staff.guestSlips??={})[job.post]=job.ends;
      }
      for(const id of party(job)){
        const w=person(b,id);
        // At sign-off both availability limits have already elapsed. Only
        // red postings can reverse the stamps, before their hidden draw.
        w.lastDay=job.day;
        w.lastAt=job.starts;
      }
      b.jobs.push(job);
    }
  }

  // Other systems can check room for withheld goods. Should a full pack
  // still arrive from a legacy run, defer just the excess until a slot opens.
  function capacity(p,key){
    let slots=data().tune.market.existingGoodsCapPerKind;
    for(const job of p.staff?.jobs||[]){
      if(job.refundable)slots-=Number(key===job.pay)+Number(key===job.extra);
    }
    return slots;
  }
  function refundGoods(p){
    const b=p.staff;
    if(!b.returns)return;
    for(const key of ['food','water']){
      const room=globalThis.VacancyNorth?.capacity(p,key)??20;
      const take=Math.min(b.returns[key],Math.max(0,room-p.goods[key]));
      p.goods[key]+=take;b.returns[key]-=take;
    }
    if(!b.returns.food&&!b.returns.water)delete b.returns;
  }
  function withdraw(s,p,target){
    const b=p.staff;
    const job=b.jobs.find(j=>j.token===target);
    assert(job,'There is no matching duty to call back.');
    const w=person(b,job.id);
    if(red(job.post)){
      assert(job.refundable&&s.minute<job.withdrawUntil,'The party has already left.');
      b.returns??={food:0,water:0};
      b.returns[job.pay]++;
      if(job.extra)b.returns[job.extra]++;
      refundGoods(p);
      if(job.tool)globalThis.VacancyMarket.refund(p,job.tool,job.payment);
      if(job.note&&!job.tool)b.note=true;
      for(const id of party(job)){
        const member=person(b,id);
        delete member.lastDay;delete member.lastAt;
      }
    }
    if(job.post==='supper')s.staff.kitchen=null;
    if(job.guestId){
      delete s.staff.stays[job.post];
      delete s.staff.guestSlips?.[job.post];
    }
    b.jobs.splice(b.jobs.indexOf(job),1);
    report(s,b,w.name+' · Called back',red(job.post)?
      'The party stayed home. All provisions and shifts returned.':'Today’s shift and crate have been used.');
  }

  function act(s,p,a){
    assert(p&&p.id===a.playerId&&s.survivors.includes(p),'Choose your own survivor.');
    assert(typeof a.target==='string'&&a.target.length<=512,'Review the staff register again.');
    init(s);
    p.staff??=create();
    const b=p.staff,{op,target}=a;
    if(op==='withdraw')return withdraw(s,p,target);
    if(op==='dispatch')return dispatch(s,p,target);
    const desk=status(s,p);
    if(op==='pin'){
      assert(p.condition!=='Lost','Choose a successor first.');
      b.firstDay??=today(s);
      const candidate=applicants(s,p).find(w=>w.id===target);
      assert(target===''||candidate,'That interview has closed.');
      b.pin=target;b.pinned=candidate||null;
      return;
    }
    assert(!desk.home,desk.home);
    if(op==='key'){
      const {number,offer,reason}=nextKey(s,p);
      assert(!reason,reason);
      assert(target===String(number),'The next room has changed. Check the price again.');
      p.salvage-=offer.scrap;b.rooms=number;b.firstDay??=today(s);
      report(s,b,'Room 0'+number+' fitted',offer.scrap?offer.scrap+' personal scrap paid.':'Your first staff key is free.');
    }else if(op==='hire'){
      assert(desk.free>0,'Wait for an open staff room.');
      const candidate=applicants(s,p).find(w=>w.id===target);
      assert(candidate,'That applicant has left. Check the current list.');
      if(b.hiredOn!==today(s)){b.takenToday=[];b.hiredOn=today(s);}
      b.takenToday.push(candidate.id);
      b.named??=[];
      if(!b.named.includes(candidate.portrait))b.named.push(candidate.portrait);
      if(b.pin===target){b.pin='';b.pinned=null;}
      b.people.push(candidate);
      report(s,b,candidate.name+' signed in',candidate.trade+' · Signing and rest days are free.');
    }else if(op==='transfer'||op==='train'){
      const w=b.people.find(worker=>worker.id===(op==='train'?target.split(':')[0]:target));
      assert(w&&availableAt(s,w)<=s.minute&&!b.jobs.some(j=>party(j).includes(w.id)),'Choose someone free and rested.');
      if(op==='transfer'){
        b.people.splice(b.people.indexOf(w),1);
        b.alumni.unshift({...w,minute:s.minute});
        b.alumni.length=Math.min(b.alumni.length,30);
        report(s,b,w.name+' transferred','Their room stays fitted. No scrap changed hands.');
      }else{
        const second=w.apprenticeships.find(t=>w.id+':'+t===target);
        assert(!w.second&&w.history>=6&&second,'A second trade opens after six successful duties.');
        w.second=second;
        report(s,b,w.name+' learned a second trade',w.trade+' · '+w.second);
      }
    }else throw Error('Choose a staff action.');
  }

  function plate(s){return !!s.staff?.kitchen?.ready&&s.staff.kitchen.expires>=s.minute;}
  function usePlate(s){if(s.staff)s.staff.kitchen=null;}

  // A private stream keeps these draws independent of survivor expeditions.
  // Neither the next face nor a departed party's sealed result is sent down.
  function draw(s){
    s.staffSeed??=(s.rng^0xe81cba93)>>>0;
    s.staffSeed=(Math.imul(s.staffSeed,1664525)+1013904223)>>>0;
    return 1+Math.floor(s.staffSeed/4294967296*12);
  }
  const drawId=(p,j)=>p.id+':'+j.starts;
  function finish(s,p,job){
    const b=p.staff,w=person(b,job.id),{post}=job;
    const {inn,tune}=data();
    let success=true,text;
    switch(post){
      case 'supper':
        s.staff.kitchen.ready=true;
        text='A plate is warm until midnight. It covers one missing supply.';break;
      case 'radio':
        b.radio=true;text='The call from Mile 9 is on tape. Listen at the desk.';break;
      case 'walk':
        b.safeWalks++;b.ticket=true;b.note=true;
        text='A matching ticket and a route note are under your key. One note fits in the register.';break;
      case 'hold':
        b.hold=true;text='Your next North Road quote can be held for one more day.';break;
      case 'repair':{
        const tool=globalThis.VacancyMarket.repair(p);
        if(!tool)b.repair=true;
        text=tool?tune.stock.find(item=>item.id===tool).name+' · Restored one charge.':'A spare charge is ready for your next tool use.';break;
      }
      case 'recover':{
        const patient=person(b,job.patient);
        patient.restUntil=Math.max(s.minute+tune.risk.minimumRestAfterCare,patient.restUntil-tune.risk.careLimit);
        patient.treated=true;
        text=patient.name+' can leave the cot sooner.';break;
      }
      case 'safe':
        b.safeWalks++;
        if(b.lotDay==null){b.lotDay=job.day;text=inn.red.first;}
        else{b.coat=true;text=inn.red.second;}
        break;
      case 'parcel':
        success=result(post,job.note,draw(s))==='success';
        b.parcel=true;b.greenhouse=success;
        text=success?inn.parcel.success:inn.parcel.empty;break;
      case 'solo':case 'pair':{
        const key=drawId(p,job);
        const outcome=result(post,job.note,s.staffDraws[key]);
        delete s.staffDraws[key];
        success=outcome==='success';
        if(outcome==='lost'){
          b.memorial.unshift({...w,minute:s.minute});
          b.memorial.length=Math.min(b.memorial.length,30);
          b.people.splice(b.people.indexOf(w),1);
          b.closedRooms=b.reopens>s.minute?b.closedRooms+1:1;
          b.reopens=midnight(s);
          text=inn.red.lost+' Their room reopens at midnight.';
        }else if(outcome==='injured'){
          w.restUntil=s.minute+tune.risk.restMinutes;w.treated=false;
          text=inn.red.hurt+' Allow 24 hours of rest.';
        }else{
          b.coat=true;text=inn.red.success;
        }
        break;
      }
      case 'stay0':case 'stay1':
        text=globalThis.VacancyStays.finish(s,p,post,job.guestId);
        delete s.staff.stays[post];
        delete s.staff.guestSlips?.[post];
        break;
    }
    if(success){
      for(const id of party(job)){
        const worker=person(b,id);
        worker.history++;b.duties++;
        if([3,6,10].includes(worker.history))(worker.memoriesAt??={})[worker.history]=s.minute;
        if(worker.history===3)text+=' '+worker.name+' has a memory to share.';
        if(worker.history===6)text+=' '+worker.name+' can learn a second trade.';
        if(worker.history===10)text+=' '+worker.name+' earned a service patch.';
      }
    }
    report(s,b,w.name+' · '+job.name,text);
  }

  function next(s){
    let due=Infinity;
    for(const p of s.survivors){
      for(const job of p.staff?.jobs||[])due=Math.min(due,job.refundable?job.withdrawUntil:job.ends);
    }
    return due;
  }
  function tick(s){
    for(const p of s.survivors){
      const b=p.staff;
      if(!b)continue;
      for(const job of [...b.jobs]){
        if(job.refundable&&s.minute>=job.withdrawUntil){
          s.staffDraws??={};
          s.staffDraws[drawId(p,job)]=draw(s);
          delete job.refundable;
        }
        if(job.ends<=s.minute){
          finish(s,p,job);
          b.jobs.splice(b.jobs.indexOf(job),1);
        }
      }
    }
  }
  globalThis.VacancyStaff={init,state,status,nextKey,applicants,availableAt,posts,postsFor,plan,duration,
    risk,result,act,plate,usePlate,next,tick,capacity};
})();
