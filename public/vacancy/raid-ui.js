(() => {
  'use strict';
  const R=window.VacancyRaids, W=window.VacancyWorld, E=window.ColonyEngine;
  const skillArt={Charisma:'users',Intelligence:'book',Strength:'tool',Dexterity:'compass',Composure:'shield'};
  const percent=plan=>Math.round(plan.odds*100)+'%';
  const stories=window.VacancyRaidStories;

  window.VacancyRaidUI=(s,p,ui,{esc,icon,trigger,fieldArt,clock,duration})=>{
    const paths=window.VacancyRaidPaths(s,p,ui,{esc,icon,trigger,duration});
    const c=s.colony,t=c.town,events=R.events(s);
    const eventById=id=>events.find(e=>e.id===id);
    const broken=W.broken(s,'depot');
    const perimeter=t.defense?.perimeter??(t.defense?1:t.levels.perimeter||1);
    const danger=(perimeter>=2?'A breach takes a quarter of free supplies and a third of each Town pile, rounded up.':
      'If the patrol gets in, it takes a third of each free stockpile, rounded up.')+
      (broken?' Repairs already paid for are safe.':perimeter>=3?' Bob’s depot has a 1 in 3 chance of breaking.':' There’s a 50% chance Bob’s depot breaks, too.')+
      (perimeter>=4?' Gatehouse · +1 with a volunteer.':'');
    function stakes(){
      // Loss is rounded separately for every supply, storage and overflow pile.
      // This is a current estimate. The host uses the balances at the deadline.
      const free=E.availableSupplies(s),taken=Math.ceil(free/(perimeter>=2?4:3));
      const losses=W.goods.map(k=>[k,Math.ceil(t.stock[k]/3)+Math.ceil(t.overflow[k]/3)]);
      const stock=[taken&&taken+' shared '+(taken===1?'supply':'supplies'),
        ...losses.map(([k,n])=>n&&n+' '+k)].filter(Boolean);
      const repair=broken?'Repair payments are safe.':'At today’s level, repairs cost '+W.repairCost(s,'depot')+' in scrap or shared supplies.';
      return guide('What could we lose?',(stock.length?'At current stock levels, a loss would cost '+stock.join(', ')+'.':'There’s no loose stock to take right now.')+
        ' The patrol checks each storage and overflow pile separately at the deadline. Personal packs are safe. '+repair);
    }
    const guide=(title,copy)=>'<details class="guide-chapter"><summary>'+icon('book')+esc(title)+icon('chevron')+'</summary><p>'+esc(copy)+'</p></details>';
    const rule='The crew shares one six-sided die. Add the roll to everyone’s points. Match or beat the target to win. Gold numbers win outright. A striped number wins if the crew’s fraction rounds up. Each quarter gives you a 25% chance to round up.';
    const clockwork='The roll is automatic, even offline. Read the result in the Journal.';
    const finds='Each raider also has a chance to find something for their own pack, even on a loss.';
    function crewStatus(event){
      const trip=R.trail(event,p?.id);
      if(R.member(event,p?.id)){
        if(trip?.points)return 'Route done · Awaiting roll';
        if(event.trails)return trip?'Continue your route':'Try a free side route';
        return 'On crew · Awaiting roll';
      }
      if(trip)return 'Rejoin to restore your route';
      if(!event.crew.length)return event.mode==='defense'?'No one on watch':'No crew · Join to keep the raid on';
      return event.crew.length+(event.crew.length===1?' volunteer':' volunteers');
    }
    const watch=()=>'<span class="watch-meter" aria-hidden="true">'+Array.from({length:R.threshold},(_,i)=>'<i class="'+(c.awareness>i?'lit':'')+'"></i>').join('')+'</span>';
    function tickets(directoryOnly=false){
      if(c.displaced)return [];
      const action=(id,symbol,title,sub,cls='',end='')=>'<button type="button" class="watch-ticket '+cls+'" data-action="raids" data-id="'+esc(id)+'">'+
        fieldArt(symbol)+'<span><strong>'+esc(title)+'</strong><small>'+esc(sub)+'</small></span>'+end+icon('chevron')+'</button>';
      const items=events.map(e=>{
        const defending=e.mode==='defense',joined=R.member(e,p?.id);
        return action(e.id,defending?'home':'map',defending?(joined?'On watch':'Defend the motel'):'Raid · '+e.name,
          duration(e.endsAt-s.minute)+' left · '+crewStatus(e),defending?'alarm':'outbound','<b class="watch-odds">'+percent(R.forecast(e))+'<small>to win</small></b>');
      });
      if(broken)items.push(trigger('hub-place','Depot closed · Repair '+t.damage.depot.paid+'/'+t.damage.depot.cost,{id:'depot',icon:'tool',cls:'btn depot-warning'}));
      if(!events.length&&!directoryOnly)items.push(action('','map','County raids','Notoriety '+c.awareness+'/'+R.threshold+' · '+t.favors+(t.favors===1?' favor':' favors'),c.awareness>=3?'high':'',watch()));
      return items;
    }
    function banner(directoryOnly=false){
      return c.displaced?'':'<div class="watch-board">'+tickets(directoryOnly).join('')+'</div>';
    }
    function pin(){
      return '<button type="button" class="map-pin raid-pin" data-action="raids" style="--px:.26;--py:.35"><span class="pin-dot">'+icon('shield')+'</span><span class="pin-label">County bases</span></button>';
    }
    const crest=id=>id===R.yardId?'<b class="yard-stamp" aria-hidden="true">17</b>':
      '<svg class="raid-crest" viewBox="0 0 64 64" aria-hidden="true"><use href="assets/outposts.svg#'+esc(id)+'"/></svg>';
    const cover=(site,label,active=false)=>'<div class="raid-cover'+(active?' raid-clock':'')+'">'+paths.picture(site)+'<strong>'+label+'</strong></div>';
    function intro(site){
      const story=stories[site];
      if(!story)return '';
      const question=site===R.yardId?' The roll call tells us who got home. Which way did they walk?':'';
      return '<p class="report-story">'+esc(story.intro+question)+'</p>';
    }
    // A live invitation can change the destination of a load. Quote both
    // crews without treating a preview as a saved pledge.
    const loadLabel=(home,crates)=>home+' to motel · '+crates+' to county freight';
    function sharing(q,title,home=q.supplies){
      return '<details class="guide-chapter raid-quote"><summary>'+icon('crate')+
        '<span><small>'+esc(title)+'</small>'+esc(loadLabel(home,q.loot-home))+'</span>'+icon('chevron')+'</summary>'+
        '<p>Solo raiders bring it all home. Bob only shares a win if everyone on the crew has at least '+
        R.repeatWins+' group raid wins in the last '+R.repeatDays+' days when the die rolls. Gate watches and Yard 17 don’t count.</p>'+
        '<p>The motel needs a working depot, shelter 3 or better, no shortages and '+q.reserve+
        ' supplies free after launch and at the roll. Every '+W.freightPlan(s,E.availableSupplies(s)).loadSize+' freight crates earn a shared favor.</p></details>';
    }
    // Use the exact first pledge the host will create, without reserving it.
    function opening(base) {
      const free=E.availableSupplies(s),error=R.launchReason(s,p,base,free);
      if(error)return {free,error};
      const crew={...base,crew:[]};
      const preview=R.contribution(s,crew,p,{stat:R.best(p,base)});
      return {free,error,preview,plan:R.forecast(crew,preview)};
    }
    function directory(){
      const rows=R.sites(s).map(b=>{
        const remaining=(t.raidedUntil?.[b.id]||0)-s.minute;
        const active=t.raid?.baseId===b.id?t.raid:null;
        const closed=b.id===R.yardId&&paths.archiveComplete();
        const {plan}=opening(b);
        const note=active?'View crew · '+duration(active.endsAt-s.minute)+' left':closed?'Archive complete':remaining>0?'Reopens in '+duration(remaining):b.stat+' +1 here';
        const badge=plan?'<span class="site-chance'+(plan.odds?'':' needs-help')+'">Solo '+percent(plan)+'</span>':'';
        const q=b.id!==R.yardId&&R.haul(s,active||b,active?undefined:p?.id);
        const reward=!q?paths.archiveLabel():q.crates?loadLabel(q.supplies,q.crates):
          ((q.eligible||active?.haulLimit)&&q.regular?'Up to ':'Win ')+q.loot+' supplies';
        return '<button type="button" class="raid-site" data-action="raids" data-id="'+esc(active?.id||b.id)+'">'+
          paths.picture(b.id)+badge+'<span class="site-plate">'+crest(b.id)+'<span><strong>'+esc(b.name)+'</strong><small>'+esc(b.place)+'</small></span>'+icon('chevron')+'</span>'+
          '<span class="site-labels"><span>'+esc(note)+'</span><b>Target '+b.target+'</b><b>'+reward+'</b></span></button>';
      }).join('');
      return {title:'County raids',kicker:'Bellwether · Choose a base',body:
        (events.length||broken?banner(true):'')+
        '<div class="watch-ledger"><div>Notoriety '+(t.defense?c.awareness:c.awareness+'/'+R.threshold)+watch()+'</div><b>'+t.favors+(t.favors===1?' favor':' favors')+'</b></div>'+
        '<p class="trail-copy">'+(t.defense?'The patrol is here. Open the watch above to protect the motel.':
          t.raid?'One crew can raid at a time. Open the active raid above to help.':
          'Preview any base for free. Solo odds use your best skill. Add help after you start. At '+R.threshold+' notoriety the patrol comes here.')+'</p>'+
        '<div class="raid-sites">'+rows+'</div>'+
        guide('How raids work','Start a raid for 1 shared supply. You join with your strongest skill for that base. Everyone has an hour to sign up, add help or solve an optional puzzle. Each raider still signed up spends 1 energy at the roll. '+rule+' '+clockwork)+
        guide('Defending the motel','Failed or costly missions can also raise notoriety. At four marks you have six hours to join the watch for free. With nobody on watch the patrol gets in. '+danger+' Personal packs stay safe. The watch clears four marks either way.')};
    }
    function odds(event,preview,label='Win chance'){
      const plan=R.forecast(event,preview);
      const faces=[1,2,3,4,5,6].map(n=>'<i class="'+(n>=plan.need?'win':n+1>plan.need?'partial':'')+'">'+n+'</i>').join('');
      // Quarter points give the six a chance before they guarantee it.
      const shortfall=plan.need-6;
      const need=plan.need>=7?(shortfall-.75)+' more for a chance. Add '+shortfall+' '+(shortfall===1?'pt':'pts')+' to win on a 6':
        plan.need<=1?'All rolls win':
        !Number.isInteger(plan.need)?Math.round((1-plan.need%1)*100)+'% on a '+Math.floor(plan.need)+(plan.need<6?' · Higher wins':''):'Roll '+plan.need+' or higher';
      return '<div class="raid-forecast" aria-live="polite"><div><small>'+label+'</small><strong>'+percent(plan)+'</strong></div>'+
        '<div><b>'+plan.points+' pts + roll · Target '+event.target+'</b><div class="raid-die" aria-hidden="true">'+faces+'</div><small>'+need+'</small></div></div>';
    }
    // The first roll can be impossible even with a perfect die. Explain
    // what the player can actually do with this loadout before charging.
    function launchTip(base,plan){
      if(!plan)return '';
      if(plan.odds===1)return 'Every roll wins if you stay on the crew.';
      if(plan.odds)return 'Change skills or add help before the automatic roll.';
      const crew={...base,crew:[]};
      const withRoute=points=>R.forecast(crew,{playerId:p.id,points}).odds;
      const best=plan.points;
      if(withRoute(best+2))return 'For a chance, take the Crew route for +2 points or add help.';
      if(withRoute(best+3))return 'Solo, you need the Crew route’s +3 coin toss. Bring help for better odds.';
      const gear=R.gearOptions(p,crew).sort((a,b)=>b.bonus-a.bonus)[0];
      const allies=R.helpers(s,p);
      const possible=E.STATS.some(stat=>{
        const ally=allies.find(g=>(g.stat||g.strength)===stat)||allies[0];
        const pledge=R.contribution(s,crew,p,{stat,gear:gear?.id,support:ally?.id,favor:t.favors?'yes':undefined});
        return withRoute(pledge.points+3);
      });
      return possible?'Even the best side route falls short alone. Add help or ask another survivor to join.':
        'You can’t win alone with your current gear and helpers. Line up another survivor before spending a supply.';
    }
    function launch(base){
      const {free,error,preview,plan}=opening(base);
      const yard=base.id===R.yardId,spare=window.VacancySpareData;
      const closed=yard&&paths.archiveComplete();
      // A teammate can start this raid while our preview is still open.
      const active=t.raid?.baseId===base.id?t.raid:t.defense||t.raid;
      const q=!yard&&!active&&R.haul(s,base,p?.id);
      const share=q?.eligible&&q.regular;
      const prize=closed?'All nine accounts filed':yard?(base.loot?'First win · +'+base.loot+' supplies':'Archive only · No loot'):
        active?.baseId===base.id?'Raid underway':share?'Solo win · +'+q.loot+' shared supplies':'+'+base.loot+' shared supplies on a win';
      const wait=(t.raidedUntil?.[base.id]||0)-s.minute;
      const risk=yard?spare.copy[base.loot?'yard':'replay'].body+' Allow 24 hours between trips.':
        'Spend 1 shared supply now, even if you withdraw. A loss adds 1 notoriety'+
        (c.awareness===R.threshold-1?' and could bring the patrol home':'')+'. This base closes for 24 hours.';
      const witness=yard?'<details class="guide-chapter yard-witness"><summary>'+icon('radio')+'Witness account · Free'+icon('chevron')+'</summary>'+
        '<img src="assets/spare/sweeper.webp" alt="A yellow machine wheels away a rack of coats." loading="lazy">'+
        '<p>'+esc(spare.chapter.story.yard)+'</p><p>“'+esc(spare.homecoming.closing.witness)+'”</p></details>':'';
      const overview=cover(base.id,icon(yard?'book':'crate')+' '+prize);
      const context=intro(base.id)+(yard?witness+paths.archive():'');
      const back=trigger('raids','All bases',{cls:'btn secondary raid-directory'});
      if(closed)return {title:base.name,kicker:base.place,body:overview+context,foot:back};
      const tip=yard?(paths.allFiled()?'All nine files are in. Only the first win remains.':'Finish a missing file’s puzzle and stay for the roll. The motel keeps it even on a loss.'):
        launchTip(base,plan);
      const price=preview?'<div class="raid-cost" role="group" aria-label="Raid costs">'+
        '<span>'+icon('crate')+'<b>Shared supply</b>'+free+' → '+(free-1)+' now</span>'+
        '<span>'+icon('lightning')+'<b>1 energy</b>each at roll</span>'+
        '<span>'+icon('clock')+'<b>1 hour</b>Auto roll</span></div>':'';
      const warning=error?'<p class="notice">'+esc(error)+(wait>0?' Try again in '+esc(duration(wait))+'.':'')+'</p>':'';
      const advice=preview?'<p class="trail-copy">You join with <b>'+esc(preview.stat)+' +'+preview.points+'</b>. '+tip+'</p>':'';
      // An unavailable base has no live price. Keep the reason beside the
      // cover and avoid presenting a second charge when a crew already left.
      const same=active?.baseId===base.id;
      return {title:base.name,kicker:base.place,body:overview+warning+
        (preview?odds({...base,crew:[]},preview,'Solo chance')+advice+price:'')+
        (same?'<p class="trail-copy">The crew already paid to start. Joining costs 1 energy at the roll.</p>':
          '<p class="raid-risk">'+esc(risk)+'</p>')+
        (share?sharing(q,'Win with other regulars',q.limit):'')+context+
        guide('How to win','The crew has an hour to join. Each raider spends 1 energy at the roll. Withdraw beforehand to keep yours. '+rule+' '+clockwork+(yard?'':' '+finds)),
        foot:(active?trigger('raids',active.mode==='defense'?'View watch':'View raid crew',{id:active.id,icon:'users'}):
          !p?trigger('create','Create survivor'):trigger('raid-start',yard&&!base.loot?'Archive trip · 1 supply':'Start raid · 1 supply',
            {id:base.id,icon:'compass',disabled:!!error,booking:preview&&R.booking(s,base,p,preview)}))+back};
    }
    // Only the draft selection is local. Server state owns all reservations and scores.
    function selection(event){
      const row=R.member(event,p.id);
      const key=JSON.stringify([event.id,p.id,row]);
      if(ui.raidPick?.key!==key){
        const fields={stat:row?.stat||R.best(p,event)};
        for(const k of ['gear','support','favor'])if(row?.[k])fields[k]=row[k];
        ui.raidPick={key,fields};
      }
      return ui.raidPick.fields;
    }
    function toggle(field,id){
      const event=eventById(ui.drawer?.id);
      if(!p||!event)return;
      const draft=selection(event);
      if(field!=='stat'&&draft[field]===id)delete draft[field];
      else draft[field]=id;
    }
    function crewGuide(event,row,preview){
      const watch=event.mode==='defense',trip=R.trail(event,p.id);
      if(!row){
        if(trip)return 'Rejoin before the roll to restore your '+(trip.points?'route bonus.':'unfinished route.');
        if(!watch&&!event.crew.length)return 'The crew left. Join before the hour ends or the raid is called off. The opening supply is already spent.';
        return (watch&&!event.crew.length?'Without a volunteer the patrol gets in. ':'')+'Check your skill below, then join '+(watch?'the watch':'the raid')+'. You’re on duty until the roll unless you withdraw.';
      }
      if(preview)return 'Tap Update pledge to save. Until then your earlier pledge counts.';
      if(!R.forecast(event).odds){
        const maxRoute=trip?.points||!event.trails?0:R.atYard(event)?2:trip&&trip.route!==0?1:3;
        const help=R.forecast(event).need-maxRoute<7?'Try a side route, add support or ask another survivor to join.':'Add support or ask another survivor to join.';
        return 'Even a six falls short. '+help;
      }
      return clockwork;
    }
    function detail(id){
      const base=R.sites(s).find(b=>b.id===id);
      if(base)return launch(base);
      const event=eventById(id);
      if(!event)return directory();
      const defending=event.mode==='defense',row=R.member(event,p?.id);
      const error=R.reason(s,p,event),draft=!error&&selection(event);
      const choice=(field,id,label,value,symbol,hint='')=>
        '<button type="button" data-action="raid-'+field+'" data-id="'+esc(id)+'" aria-pressed="'+(draft[field]===id)+'">'+(field==='gear'&&window.VacancyLoot.items[id]?window.VacancyPack.art(id):icon(symbol))+
          '<span>'+esc(label)+(hint?'<small>'+esc(hint)+'</small>':'')+'</span><b>+'+value+'</b></button>';
      const crew=event.crew.map(v=>{
        const extra=R.trail(event,v.playerId)?.points||0;
        return '<li><button class="raid-person" type="button" data-action="character" data-id="'+esc(v.playerId)+'">'+icon('check')+'<span><b>'+esc(v.playerId===p?.id?'You':v.name)+'</b><small>'+
        esc([v.stat,R.gearLabel(v.gear),v.ally,v.favor&&'Favor',extra?'Side route +'+extra:''].filter(Boolean).join(' · '))+'</small></span><strong>+'+(v.points+extra)+'</strong>'+icon('chevron')+'</button></li>';
      }).join('');
      let preview,options='',foot='';
      if(draft){
        const allies=R.helpers(s,p,row),gear=R.gearOptions(p,event),favors=t.favors+Number(!!row?.favor);
        if(!allies.some(g=>g.id===draft.support))delete draft.support;
        if(!gear.some(g=>g.id===draft.gear))delete draft.gear;
        if(!favors)delete draft.favor;
        const plan=R.contribution(s,event,p,draft);
        const changed=plan.points!==row?.points||['stat','gear','support','favor'].some(key=>row?.[key]!==draft[key]);
        if(changed)preview=plan;
        const choices=E.STATS.map(stat=>choice('stat',stat,stat,R.effect(p,event,stat),skillArt[stat])).join('');
        let favorChoice='';
        if(favors){
          const without=draft.favor?R.contribution(s,event,p,{...draft,favor:undefined}):plan;
          const withFavor=draft.favor?plan:R.contribution(s,event,p,{...draft,favor:'yes'});
          const base=R.forecast(event,without),boost=R.forecast(event,withFavor);
          const impact=base.odds===1?'Already 100%':boost.odds===0?'Still 0% · Need more help':
            percent(base)+' → '+percent(boost)+' to win';
          favorChoice=choice('favor','yes','Call in a favor',withFavor.points-without.points,'radio',
            '1 shared · '+favors+' available · '+impact);
        }
        const group=(label,buttons)=>buttons?'<div role="group" aria-label="'+esc(label)+'"><span class="raid-pick-label">'+esc(label)+'</span>'+buttons+'</div>':'';
        const tools=gear.map(g=>choice('gear',g.id,g.id==='kit'?'Field kit':g.name,g.bonus,'bag',g.id==='kit'?'1 use at roll · '+p.kitUses+' left':'Reusable')).join('');
        const helpers=allies.map(g=>choice('support',g.id,g.name,1+Number((g.stat||g.strength)===draft.stat),'users',(g.stat||g.strength)+(g.id===p.support?.id?' · Uses escort':' · Resident'))).join('');
        const extras=group('One item',tools)+group('One helper',helpers)+group('One favor',favorChoice);
        options='<section class="raid-select"><h3>Pick one skill <small>'+esc(event.stat)+' +1 included</small></h3><div role="group" aria-label="Crew skill">'+choices+'</div></section>'+
          (extras?'<section class="raid-select raid-extras"><h3>Extra help <small>Optional · Tap again to remove</small></h3>'+extras+'</section>':'')+
          guide(extras?'How support works':'Where to find extra help',extras?
            'Choose one of each. Helpers add 1 point, or 2 if their skill matches yours. Saving reserves the helper and favor. Withdraw to release them. The roll spends pledged favors, kit charges and escorts, even on a loss. Residents return.':
            'Check the Trading Post for gear. Housing lets you ask a free resident. Clean or exceptional faction jobs earn shared favors.');
        const saved=R.forecast(event),proposed=R.forecast(event,preview);
        const cost=defending?'No energy cost':'1 energy held';
        const note=row?(changed?'Unsaved · '+percent(saved)+' → '+percent(proposed)+' to win':
          'On crew · '+cost+' · '+percent(saved)+' to win'):
          'Join for +'+(proposed.points-saved.points)+' pts · '+percent(saved)+' → '+percent(proposed)+' to win';
        const costs=[draft.gear==='kit'&&'1 kit use',draft.support&&draft.support===p.support?.id&&'escort',draft.favor&&'1 shared favor'].filter(Boolean);
        foot='<p class="foot-note pledge-status" role="status">'+note+(costs.length?'<small>'+(changed?'If saved · ':'')+'At the roll · '+costs.join(' + ')+'</small>':'')+'</p>'+
          trigger('raid-pledge',row?(changed?'Update pledge':'Pledge saved'):defending?'Join the watch':'Join raid · 1 energy',
            {id,icon:changed?'shield':'check',disabled:!changed,booking:changed&&R.booking(s,event,p,plan)})+
          (row?trigger('raid-withdraw','Withdraw',{id,cls:'btn quiet'}):'');
      }else if(!p)foot=trigger('create','Create survivor');
      else{
        const other=R.busy(s,p.id);
        foot=other&&other.id!==id?trigger('raids','View your crew',{id:other.id,icon:'users'}):
          trigger('my-character','Check your survivor',{icon:'users'});
      }
      let reward='',freight='';
      if(R.atYard(event))reward=event.loot?'First win earns '+event.loot+' supplies.':'Archive trip only. No loot.';
      else if(!defending){
        const current=R.haul(s,event);
        const joining=!row&&draft;
        const q=joining?R.haul(s,event,p.id):current;
        if(q.crates){
          freight=sharing(q,joining?'Win if you join':'Win with this crew');
          if(!current.crates)reward='Without you, a win brings all '+q.loot+' supplies home.';
        }else{
          reward=current.crates?'If you join, a win brings all '+q.loot+' supplies home.':'Win '+q.loot+' shared supplies.';
          if(current.crates)freight=sharing(current,'Win without you');
          else if(q.eligible&&q.regular)freight=sharing(q,'Win with other regulars',q.limit);
          else if(event.haulLimit&&q.regular){
            // A donation or repair can restore eligibility before the roll.
            const group=event.crew.length+Number(!!joining)>=2;
            reward='As things stand, a win brings all '+q.loot+' supplies home.';
            freight=sharing(q,group?'If the motel recovers by the roll':'If the motel recovers and another regular joins',q.limit);
          }
        }
      }
      const risk=defending?'Four notoriety marks drew the patrol. Watching costs no energy. '+danger:
        (reward?reward+' ':'')+'A loss adds 1 notoriety. Each raider still signed up spends 1 energy at the roll.';
      const timeLeft=duration(event.endsAt-s.minute)+' left';
      const post=defending?'defense':event.baseId;
      const brief='<details class="guide-chapter raid-brief" data-project="raid-brief-'+esc(event.id)+'"><summary>'+
        icon('book')+(defending?'Who’s at the gate?':'Why we’re here')+icon('chevron')+'</summary>'+intro(post)+'</details>';
      return {kicker:(defending?'Motel defense':'County raid')+' · '+timeLeft,title:defending?'Hold the gate':event.name,body:
        cover(post,icon('clock')+'Auto roll · '+esc(clock(event.endsAt)),true)+
        odds(event,preview,preview?(row?'If saved':'If you join'):'Win chance')+(event.bell?'<p class="shift-saving">'+window.VacancyPack.art('bell')+'Night bell · +1 with a volunteer</p>':'')+
        (error?'<p class="notice">'+esc(error)+'</p>':'')+
        (draft?'<p class="trail-copy">'+esc(crewGuide(event,row,preview))+'</p>':'')+
        paths.ticket(event)+freight+
        '<p class="raid-risk">'+esc(risk)+'</p>'+(defending?stakes():'')+
        options+
        '<section class="raid-roster"><h3>On duty · '+event.crew.length+'</h3>'+(crew?'<ul>'+crew+'</ul>':'<p>No one has pledged yet.</p>')+'</section>'+
        (event.trails?paths.bonus(event):'')+brief+guide('When the crew rolls',rule+' The Journal keeps the crew’s result.'+
          ' Only saved pledges count. Withdraw to release your pledge and pause your route. Rejoin to restore it.'+
          (defending?' The watch clears four marks, win or lose.':' If nobody stays, the crew stands down. The supply is spent and the base stays on alert.'+(R.atYard(event)?'':' '+finds)))+
        trigger('raids','County bases',{cls:'btn secondary',icon:'compass'}),foot};
    }
    return {banner,tickets,pin,detail,toggle,selection,eventById};
  };
})();
