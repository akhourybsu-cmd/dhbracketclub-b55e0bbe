(function () {
  'use strict';

  const E = window.ColonyEngine, briefings = window.VacancyBriefing;
  const P=window.VacancyPace, L=window.VacancyLoot, Pack=window.VacancyPack;
  const shiftTime=m=>{const pace=P.plan(state,m);return pace.window+pace.duration;};
  const chargeText=p=>Pack.amount(available(p))+'/'+Pack.amount(p.maxEnergy);
  const W=window.VacancyWorld, R=window.VacancyRaids;
  const patch=window.VacancyPatchUI, handbook=window.VacancyHandbook;
  const frontDesk=()=>window.VacancyDeskUI(state,actor(),{trigger,esc,icon,time,mission});
  const nightLine=()=>window.VacancyLineUI(state,actor(),{esc,trigger,icon,fieldArt,duration,shiftTime,time});
  const paths=()=>window.VacancyRaidPaths(state,actor(),ui,{esc,icon,trigger,duration});
  const raids=()=>window.VacancyRaidUI(state,actor(),ui,{esc,icon,trigger,fieldArt,clock,duration});
  const spare=window.VacancySpareUI;
  const registerLink=id=>spare.link(state,actor(),id,{esc,icon,time});
  const store = window.ColonyStore;
  const lamp=window.VacancyHomeUI?.({esc,icon,room:store?.roomId});
  const lampLink=(where,who)=>lamp?.link(state,actor(),where,who)||'';
  const arrival = window.VacancyArrival;
  const cinema = window.VacancyCinema;
  const fx = window.VacancyFeedback;
  const sound = window.VacancyAudio;
  const root = document.getElementById('app');
  const menus=window.VacancyMenus(root);
  const tiers = [
    { id: 1, name: 'Camp needs', short: 'Camp', icon: 'home' },
    { id: 2, name: 'Scouting', short: 'Scouting', icon: 'compass' },
    { id: 3, name: 'Flooded station', short: 'Station', icon: 'shield' }
  ];
  const places = {
    'Motel office': { x: 16, y: 21, icon: 'radio', note: 'The radio carries calls for help. Pick up the Night Line for a job, or open the Board to see every shift.' },
    'Clinic': { x: 80, y: 24, icon: 'plus', note: 'The clinic took over two guest rooms. A dry roof keeps the beds usable.' },
    'Courtyard': { x: 52, y: 37, icon: 'leaf', note: 'The rain barrels feed the diner. There’s room in the drained pool for two vegetable beds.' },
    'Diner': { x: 17, y: 50, icon: 'meal', note: 'Keep the pantry stocked and send the next crew off with a hot meal.' },
    'Garage': { x: 80, y: 52, icon: 'tool', note: 'Find a working battery at the county depot, then bring it here to get the van running.' }
  };
  const region = {
    'County roads': { x: 53, y: 63, icon: 'compass', note: 'Beyond the edge of this map. These crews are taking the county roads.' },
    'Motel': { x: 32, y: 68, icon: 'home', note: 'Your colony' },
    'County depot': { x: 55, y: 35, icon: 'crate', note: 'Spares and salvage' },
    'Ferry landing': { x: 79, y: 54, icon: 'wave', note: 'River crossing' },
    'Pumping station': { x: 71, y: 22, icon: 'shield', note: 'Flooded intake' }
  };
  const missionIcons = { defense:'shield',raid:'compass', cistern:'wave',resettle:'home',waterway:'wave',spillway:'shield',pantry: 'bag', garden: 'leaf', meal: 'meal', clinic: 'plus', depot: 'crate', ferry: 'wave', pump: 'shield', install: 'tool', rescue: 'compass' };
  const actorColors = ['ochre', 'teal', 'brick', 'slate', 'timber'];
  const ui = { view: 'map', region: false, tier: 1, boardTier: 0, crewFilter: 'all', drawer: null, busy: false, role: '', delivery: null, toast: '', notice: '', pendingMission: '', replacing: '', draft: null };
  let accessLost=false;
  let state, currentId = '', latestTrigger, messageTimer, busySequence = 0;
  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }
  function icon(id) { return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-' + esc(id) + '"></use></svg>'; }
  function attr(id) { return ' data-id="' + esc(id) + '"'; }
  function selection(flag) { return flag ? ' aria-pressed="true"' : ' aria-pressed="false"'; }
  function trigger(a, label, options = {}) {
    const cls = options.cls ?? 'btn';
    const caption = (options.icon ? icon(options.icon) : '') + esc(label);
    return '<button type="button" class="' + esc(cls) + '" data-action="' + esc(a) + '"' + (options.id !== undefined ? attr(options.id) : '') +
      (options.booking ? ' data-booking="' + esc(options.booking) + '"' : '') +
      (options.disabled ? ' disabled' : '') + (options.label ? ' aria-label="' + esc(options.label) + '"' : '') + '>' +
      (options.detail ? '<span class="action-name">'+caption+'</span> <span class="action-detail">'+esc(options.detail)+'</span>' : caption) + '</button>';
  }
  function revealFind(selector){
    const body=root.querySelector('.drawer-body'), target=body?.querySelector(selector);
    if(!target)return;
    const panel=body.scrollHeight>body.clientHeight?body:body.closest('.drawer');
    const rect=target.getBoundingClientRect(), view=panel.getBoundingClientRect();
    if(selector==='.finds'||rect.top<view.top||rect.bottom>view.bottom)
      panel.scrollTop+=rect.top-view.top-10;
  }
  // Open the specific pocket that received the item, even if other stacks
  // precede it. An old receipt never grants another item or implies a new find.
  function openPack(id,added=false){
    const p=actor();
    if(!p)return openCreation();
    const report=ui.drawer?.kind==='report'&&(ui.drawer.receipt||reportById(ui.drawer.id));
    const owned=report&&report.finds?.find(f=>
      (f.keyNo?f.keyNo===p.keyNo:f.playerId===currentId)&&p.pack?.[f.id]);
    ui.packOpen=true;
    ui.find=id||owned?.id||'';
    ui.packAdded=added&&p.pack?.[id]?id:'';
    show('character',currentId);
    if(id||owned)revealFind('.finds');
  }
  function openTraining(){
    ui.packAdded='';
    ui.packOpen=false;
    ui.find='';
    show('character',currentId);
    const panel=root.querySelector('.drawer-body'), training=panel?.querySelector('.crew-section-skills');
    if(training){
      panel.scrollTop+=training.getBoundingClientRect().top-panel.getBoundingClientRect().top-12;
      training.querySelector('h3').focus({preventScroll:true});
    }
  }
  const moments = window.VacancyMoments.mount({
    esc, icon, mission, store,
    openReport:id=>show('report',id),
    snapshot: () => ({state,player:state && actor(),drawer:ui.drawer,busy:ui.busy||!!yard?.active()||cinema.active()}),
    train:openTraining, openFind:id=>openPack(id,true)
  });
  const lastKey='vacancy:last-report:club:'+store?.roomId;
  const layoutKey='vacancy:crew-layout:'+store?.roomId;
  try {ui.compact=localStorage.getItem(layoutKey)==='list';} catch { /* Local preferences are optional. */ }
  function readLast(){try{return localStorage.getItem(lastKey);}catch{return null;}}
  const returns=window.MotelReturns;
  const journeys=window.VacancyJourney;
  let unread=[];
  function reportById(id){
    const saved=actor()?.reportRead?.saved;
    return state.reports.find(r=>r.id===id)||(saved?.id===id?saved:undefined);
  }
  // Only a confirmed dismissal of a delivered result acknowledges it.
  // Reading old stories, refreshing, or opening the summary changes nothing.
  function receiptClosed(){
    const receipt=ui.drawer?.delivered;
    if(!receipt||!actor()?.reportRead||!unread.some(r=>r.id===receipt))return;
    delete ui.drawer.delivered;
    store.act({type:'readReceipt',playerId:currentId,reportId:receipt}).catch(()=>{
      if(!accessLost)toast('Check your connection. The report is still in the Journal.');
    });
  }
  function deliverResult(before){
    const panel=ui.drawer;
    if(!panel){
      if(ui.view==='map'&&!ui.region&&!streetPlace&&!ui.walk?.room&&!ui.look&&
        !root.hidden&&!document.hidden&&!vista.isPainted()&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
        ui.passage=journeys.transition(before,state,currentId)||ui.passage;
      return;
    }
    let report;
    if(panel.kind==='mission')report=returns.result(before,state,panel,actor());
    if(['raids','raid-path','raid-task'].includes(panel.kind)&&R.events(before).some(e=>e.id===panel.id)&&!raids().eventById(panel.id))
      report=state.reports.find(r=>r.eventId===panel.id);
    if(report){
      ui.drawer={kind:'report',id:report.id,delivered:report.id,receipt:report,
        follow:panel.watchRun!=null||panel.reel?.wide};
      ui.notice='';ui.role='';ui.returnPage=null;
    }
  }
  function actor() { return state.survivors.find(s => s.id === currentId); }
  function person(id) { return state.survivors.find(s => s.id === id); }
  function mission(id) { return E.MISSIONS.find(m => m.id === id); }
  function back(id) { return E.BACKGROUNDS.find(b => b.id === id); }
  function statValue(s, stat) { return Number(s?.stats?.[stat] ?? 0); }
  function duration(n) { const h = Math.floor(n / 60), m = n % 60; return h ? h + 'h' + (m ? ' ' + m + 'm' : '') : m + ' min'; }
  function clock(n) { return String(E.clock(n,state)); }
  function timeOfDay(n) {
    const m = Math.floor(window.ColonyCalendar.civil(n,state)) % 1440, h = Math.floor(m / 60);
    return (h % 12 || 12) + ':' + String(m % 60).padStart(2, '0') + (h >= 12 ? ' PM' : ' AM');
  }
  function day(n) { return E.day(n,state); }
  function available(s) { return s ? E.availableEnergy(state, s.id) : 0; }
  function status(m) { return E.status(state, m.id); }
  function crew(s) { return s?.crew || []; }
  function assistants(s) { return s?.assistants || []; }
  function missions(){return E.MISSIONS.filter(m=>W.visible(state,m));}
  function ongoing() { return missions().filter(m => ['recruiting', 'active'].includes(status(m).phase)); }
  function tierName(t) { return tiers.find(x => x.id === t)?.name ?? 'Assignment'; }
  const motel=window.VacancyMotel;
  function energyMarks(p) {
    const fraction=available(p)/p.maxEnergy;
    return '<span class="energy-marks" aria-hidden="true">'+[0,1,2,3].map(i=>{
      const fill=Math.min(100,Math.max(0,100*(4*fraction-i)));
      return '<i class="'+(fill===100?'on':fill?'part':'')+'" style="--fill:'+fill+'%"></i>';
    }).join('')+'</span>';
  }
  function phaseText(s) { return ({ active: 'Underway', recruiting: 'Forming crew', locked: 'Locked', open: 'Available' })[s.phase] || 'Available'; }
  function phaseBadge(s) { return '<span class="phase ' + esc(s.phase) + '">' + icon(s.phase === 'locked' ? 'lock' : s.phase === 'active' ? 'clock' : s.phase === 'recruiting' ? 'users' : 'pin') + esc(phaseText(s)) + '</span>'; }
  function initials(name) { return (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(v => Array.from(v)[0]).join('').toUpperCase(); }
  // Each patch shows the actual item the survivor brings into the motel.
  const patches={
      mechanic:'<g transform="rotate(-13 24 20)"><rect x="11" y="3" width="24" height="33" rx="4" fill="#e1a858"/><path d="M15 8h16v10H15z" fill="#f6ebcb"/><path d="m23 17 4-6M16 28h2m10 0h2"/><circle cx="23" cy="26" r="5" fill="#626d63"/><path d="m23 26 2-3" stroke="#ffedbb"/></g><path d="M33 33q12 7 8-8l-2-11" fill="none" stroke="#d87c59"/>',
      medic:'<path d="M16 10V5h16v5" fill="none" stroke="#f3d099" stroke-width="3"/><rect x="5" y="10" width="38" height="25" rx="5" fill="#c66b51"/><path d="M6 19h36M10 30h28" stroke="#8b4634"/><path d="M21 14h6v5h5v6h-5v5h-6v-5h-5v-6h5z" fill="#fff1d4" stroke="none"/>',
      guide:'<circle cx="24" cy="5" r="4" fill="none" stroke="#edbf73"/><circle cx="24" cy="22" r="16" fill="#e1b565"/><circle cx="24" cy="22" r="13" fill="#e6e7c9"/><path d="M24 9v3m13 10h-3M24 35v-3m-13-10h3M18 32l2-12 8 4z" fill="#4b7775"/><path d="M30 12 20 20l8 4z" fill="#d85d3f"/>',
      carpenter:'<g transform="rotate(-13 24 20)"><rect x="4" y="24" width="37" height="8" rx="3" fill="#d59555"/><g transform="rotate(30 37 27)"><rect x="5" y="23" width="36" height="8" rx="3" fill="#f3ca7f"/><path d="M14 23v4m4-4v2m4-2v4m4-4v2m4-2v4"/><circle cx="37" cy="27" r="1" fill="#6e6656"/></g><path d="M12 24v3m4-3v5m4-5v3"/></g>',
      cook:'<g transform="rotate(10 24 20)"><rect x="11" y="6" width="26" height="30" rx="4" fill="#ab5940"/><rect x="10" y="4" width="28" height="6" rx="2" fill="#e0ad62"/><path d="M11 15h26v15H11z" fill="#f4deb0"/><path d="M20 26q0-8 9-8 0 9-9 8z" fill="#588664"/><path d="m18 28 8-7"/></g>',
      dispatcher:'<path d="M16 17 38 3" stroke="#ebd6a7" stroke-width="2.5"/><rect x="4" y="13" width="40" height="22" rx="4" fill="#9bbda8"/><path d="M9 18h15v4H9z" fill="#f8d087"/><path d="M10 26h13m-13 4h13"/><circle cx="34" cy="24" r="7" fill="#475f55"/><circle cx="34" cy="24" r="3" fill="#fbce89"/>'
    };
  function occupation(id, cls = 'job-mark') {
    if (!Object.hasOwn(patches,id)) return icon('bag');
    return '<svg class="' + cls + '" viewBox="0 0 48 40" width="48" height="40" aria-hidden="true" stroke="#172b26" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">'+patches[id]+'</svg>';
  }
  function avatar(s) {
    const ix = Math.max(0, state.survivors.findIndex(p => p.id === s?.id));
    return '<span class="avatar ' + actorColors[ix % actorColors.length] + '" aria-hidden="true">' + esc(initials(s?.name)) + '</span>';
  }
  function rows(items) { return '<dl class="detail-grid">' + items.map(([k, v]) => '<div class="detail-line"><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>').join('') + '</dl>'; }
  function photo(src, cls, alt) { return '<img class="' + esc(cls) + '" src="assets/' + esc(src) + '.webp" alt="' + esc(alt) + '">'; }
  function toast(message) {
    ui.toast = message; clearTimeout(messageTimer);
    messageTimer = setTimeout(() => { ui.toast = ''; root.querySelector('.toast')?.remove(); }, 3600);
  }
  const street=window.VacancyStreet;
  const vista=window.VacancyWorldView;
  const walk=window.VacancyWalk;
  const counter=window.VacancyWalkSheet;
  const rooms=window.VacancyWalkRooms;
  let streetPlace='';
  const routes=window.VacancyMap, locationOf=routes.location;
  function time(t) { return day(t)===day(state.minute)?timeOfDay(t):clock(t); }
  function desk() {
    return window.VacancyDuty(state,currentId,{esc,icon,trigger,attr,occupation,back,chargeText,shiftMeter,locationOf,time,duration});
  }
  function tierTabs(selected, board = false) {
    const list = board ? [{ id: 0, short: 'All' }, ...(actor()?[{ id: -1, short: 'Can join' }]:[]), ...tiers] : tiers;
    return '<div class="tier-tabs" role="group" aria-label="Filter assignments">' + list.map(x => '<button type="button" class="' + (selected === x.id ? 'selected' : '') + '" data-action="' + (board ? 'board-tier' : 'tier') + '"' + attr(x.id) + selection(selected === x.id) + '>' + esc(x.short) + '</button>').join('') + '</div>';
  }

  function fieldArt(symbol) {
    const jobs = {radio:'dispatcher',plus:'medic',compass:'guide'};
    if (Object.hasOwn(jobs, symbol)) return occupation(jobs[symbol]);
    const asset = ({home:'town',users:'survivors',bag:'survivors',shield:'pump'})[symbol] || symbol;
    const sheet = ['map','board','town','survivors','journal'].includes(asset) ? 'shelf' : 'field';
    return '<svg class="field-art" viewBox="0 0 48 48" aria-hidden="true"><use href="assets/' + sheet + '.svg#' + esc(asset) + '"/></svg>';
  }
  function goodsArt(key) {
    return fieldArt(({food:'meal',water:'wave',parts:'tool',materials:'crate'})[key] || 'crate');
  }
  function daylight(minute=state.minute) {
    const hour = Math.floor(window.ColonyCalendar.civil(minute,state)/60) % 24;
    if (hour < 6 || hour >= 20) return 'night';
    if (hour < 8) return 'dawn';
    if (hour >= 17) return 'dusk';
    return 'day';
  }
  function header() {
    const who = actor(), now = state.minute, charge = available(who), lost=who?.condition==='Lost';
    const avatarButton = who
      ? '<button class="actor-summary lodge-id" type="button" data-action="my-character">' +
        '<span class="lodge-patch">' + occupation(who.background) + '</span>' +
        '<span><strong>' + esc(who.name) + '</strong><small>'+(lost?'In memory':'Level '+esc(who.level))+'</small></span></button>'
      : trigger('create',keyBook().offer.saved?'My key':keyBook().offer.full?'Rooms':'Check in',{icon:'plus',cls:'lodge-id'});
    return '<header class="topbar">' +
      '<button class="brand" type="button" data-action="home" aria-label="Vacancy colony map"><span class="brand-mark">' + icon('brand') + '</span><span class="brand-lockup"><span class="brand-word">VACANCY</span><span class="brand-sub">Spare Keys</span></span></button>' +
      avatarButton + '<div class="hud">' +
      '<button type="button" class="hud-item resource" data-action="ledger" aria-label="Supplies '+esc(state.colony.supplies)+' · Motel status">' + fieldArt('crate') +
        '<span class="hud-text"><span class="hud-label">Supplies</span><strong>' + esc(state.colony.supplies) + '</strong></span></button>' +
      '<button type="button" class="hud-item energy" aria-label="' + (lost?'Motel register':who ? 'Energy ' + charge + ' of '+who.maxEnergy : 'Energy unavailable until check-in') + '" data-action="' + (who ? 'my-character' : 'create') + '">' +
        '<span class="hud-text"><span class="hud-label">Energy</span><span class="charge">' + fieldArt('lightning') +
        (who&&!lost ? energyMarks(who) + '<strong>' + chargeText(who) + '</strong>' : '—') + '</span></span></button></div>' +
      '<button type="button" class="lodge-clock" data-action="clock" aria-label="Colony clock, ' + esc(clock(now)) + '">' +
        fieldArt(daylight()==='night'?'moon':'sun') + '<span><small>Day ' + day(now) + '</small><strong>' + esc(timeOfDay(now)) +
        '</strong></span>' + icon('clock') + '</button>' +
      trigger('game-menu','Menu',{icon:'menu',cls:'lodge-menu',label:'Game menu'}) + '</header>';
  }
  function nav() {
    const items = [['map','Colony'],['town','Town'],['board','Board'],['survivors','Crew'],['journal','Journal']];
    const fresh = unread.some(r=>r.id!==ui.drawer?.id);
    const bonuses = actor()?.condition === 'Ready' && actor().points;
    return '<nav class="game-nav" aria-label="Game navigation">' + items.map(([id, name]) => {
      const badge = (id==='map'&&state.colony.town.defense)?'Incoming raid':(id==='journal' && fresh) ? 'New report' : (id==='survivors' && bonuses) ? 'Level point available' : '';
      return '<button class="nav-item ' + (ui.view===id?'active':'') + '" type="button" data-action="nav"' + attr(id) +
        (ui.view===id?' aria-current="page"':'') + '>' + fieldArt(id) + '<span>' + name + '</span>' +
        (badge ? '<span class="lodge-badge" role="img" aria-label="'+badge+'">!</span>' : '') + '</button>';
    }).join('') + '</nav>';
  }
  const guidance=window.VacancyGuidance;
  const clipboard=window.VacancyRecommendationUI;
  let actions;
  const firstJob=who=>guidance.firstJob(state,who);
  const directions=()=>guidance.plan(state,actor(),actions);
  const whereNext=()=>window.VacancyStoryUI.sign(directions().now,{esc,icon});
  // A single target for the map sign, the route on foot and the task slip.
  // Never route to a service that the room cannot open.
  function objective(){
    const {next,title}=directions().now;
    const {action,id}=next;
    const job=action==='mission'&&mission(id);
    const office=['desk','line','register','ledger'].includes(action);
    const counters={water:'Courtyard',depot:'Courtyard',bar:'Diner',food:'Diner',trade:'Garage',armory:'Garage',housing:'Clinic',news:'Motel office'};
    const place=job?routes.pin(job):action==='hub-place'?counters[id]:office?'Motel office':'';
    return {place:place||'',title,action,id:id||''};
  }
  function mapView() {
    const active = ongoing();
    const goal=objective();
    if(streetPlace)return '<div class="map-layout">'+street.view(streetPlace,state,motel.sign(state,{esc,icon,fieldArt}),goal.place)+operations(active)+'</div>';
    const locations = ui.region ? region : places;
    const duty=active.find(m=>onShift(state.runs[m.id],currentId));
    const goalPin=goal.place;
    const destination=goalPin?Number(!!region[goalPin]):duty?Number(!!region[routes.pin(duty)]):null;
    const rescue=state.survivors.some(p=>p.condition==='Stranded');
    const pins = Object.entries(locations).map(([name, l]) => {
      const here = active.filter(m => routes.pin(m) === name);
      if (name==='County roads'&&!here.length&&goalPin!==name) return '';
      const {label,short}=routes.caption(state,name,rescue);
      const caption = name===label ? esc(name) :
        '<span class="full-place">'+esc(label)+'</span><span class="short-place">'+esc(short)+'</span>';
      const mine = here.find(m => crew(state.runs[m.id]).some(c=>c.playerId===currentId));
      const count = here.reduce((n,m)=>n+crew(state.runs[m.id]).length,0);
      const working = here.reduce((n,m)=>n+(state.runs[m.id].phase==='active'?crew(state.runs[m.id]).length:0),0);
      const target=goalPin===name;
      const badge = [mine?'Your crew':target?'Goal · '+goal.title:'',working?working+' working':'',
        count>working?(count-working)+' signed up':''].filter(Boolean).join(' · ');
      const symbol = name === 'Ferry landing' ? 'ferry' : l.icon;
      return '<button type="button" class="map-pin' + (here.length?' occupied':'') + (mine?' my-crew':'') + (target?' objective':'') +
        '" data-action="place"' + attr(name) + ' style="--px:' + l.x/100 + ';--py:' + l.y/100 + '" aria-label="' +
        esc('Inspect ' + label + (badge ? ' · ' + badge : '')) + '"><span class="pin-dot">' + fieldArt(symbol) +
        (count ? '<b aria-hidden="true">' + count + '</b>' : '') +
        '</span><span class="pin-label">' + caption + '</span></button>';
    }).join('');
    const stage = 'map-stage ' + daylight() + (ui.region?' regional':'') + (state.colony.van?' van-ready':'') + (state.colony.garden>=2?' garden-ready':'');
    return '<div class="map-layout"><section class="' + stage + '" data-target-place="'+esc(goalPin)+'" data-target-action="'+esc(goal.action)+'" data-target-id="'+esc(goal.id)+'" data-target-name="'+esc(goal.title)+'" aria-label="' + (ui.region?'County':'Colony') + ' map"><div class="map-canvas">' +
      photo(ui.region?'county':'motel','map-art',ui.region?'Painted county map with the motel, ferry, depot and pumping station.':'The motel courtyard, diner, clinic and garage after the rain.') +
      (ui.region ? routes.regionArt(state) : routes.art(state)+'<div class="porch-light" aria-hidden="true"></div><div class="motel-weather" aria-hidden="true"></div>') +
      '<div class="map-pins">' + pins + (ui.region?raids().pin():'') + '</div></div><div class="map-shade" aria-hidden="true"></div><header class="map-heading">' +
      '<div><p class="eyebrow">' + (ui.region?'Bellwether':'Settlement ' + esc(state.colony.settlement)) + '</p><h1>' + (ui.region?'The county':'The motel') +
      '</h1></div><div class="map-switch" role="group" aria-label="Map area">' +
      ['Motel','Region'].map((v,i) => '<button type="button" data-action="map-layer"' + attr(i) + selection(Boolean(i)===ui.region) +
        (destination===i && Boolean(i)!==ui.region?' class="follow-crew" aria-label="'+v+(goalPin?' · '+esc(goal.title):' · Your crew')+'"':'') +
        '>' + icon(i?'compass':'home') + v + '</button>').join('') +
      (!ui.region&&street?street.open():'')+'</div>'+motel.sign(state,{esc,icon,fieldArt})+'</header></section>' + operations(active) + '</div>';
  }
  // The meter follows the saved shift window.
  function shiftMeter(m) {
    const run=state.runs[m.id];
    if (!run) return '';
    const span = shiftTime(m);
    const elapsed = Math.min(span,Math.max(0,span-(run.endsAt-state.minute)));
    return '<progress class="shift-meter" aria-label="Shift progress including sign-up" max="' + span + '" value="' + elapsed + '"></progress>';
  }
  // The assignment and its map pin share a location. Night Line keeps its caller artwork.
  function missionRow(m,board=false) {
    const s=status(m), assigned=onShift(s,currentId);
    const locked=s.phase==='locked', active=s.phase==='active', recruiting=s.phase==='recruiting';
    const symbol=m.id==='ferry'?'ferry':missionIcons[m.id]||'board';
    // Let players compare benefits before committing. In-flight work shows its real timetable instead.
    const benefit=briefings.benefit(state,m);
    const who=actor(), assist=who&&!E.canAssist(state,currentId,m.id);
    const join=who&&!E.canJoin(state,currentId,m.id);
    const helpOnly=assist&&!join;
    const taken=m.id==='cistern' && who?.waterDay===day(state.minute) && !active && !assigned && !locked;
    const short=who && !assigned && !taken && !locked && !active && !assist && available(who)<m.energy;
    const full=crew(s).length>=m.maxCrew;
    const atCamp=m.tier===1||assistants(s).includes(currentId)||helpOnly;
    const here=locationOf(m);
    let detail=benefit+' · '+duration(shiftTime(m));
    if(locked) detail=board?s.reason:'Locked';
    else if(active) detail=(assigned?(assistants(s).includes(currentId)?'Camp assist':'Your crew'):crew(s).length+' working')+' · '+(atCamp?'Ends ':'Back ')+time(s.endsAt);
    else if(recruiting){
      const seats=m.maxCrew-crew(s).length;
      let title=seats+' seat'+(seats===1?'':'s')+' open';
      if(assigned)title=assistants(s).includes(currentId)?'Camp assist':'Your crew';
      else if(helpOnly)title='Assist at camp';
      else if(full)title='Crew full';
      else if(!join)title=crew(s).length+'/'+m.maxCrew+' signed up';
      const seat=E.windowFor(state,m.id);
      if(m.faction&&!assigned&&!seat.open&&!full)title='Sign-up closed';
      else if(join)title+=' · Sign by '+time(seat.last);
      detail=title+' · '+(atCamp?'Starts ':'Leaves ')+time(s.departsAt)+(board?' · Ends '+time(s.endsAt):'');
    }
    if(!recruiting&&!active&&!locked&&(m.faction||m.id==='rescue')){
      const seat=E.windowFor(state,m.id);
      detail+=' · Sign by '+time(seat.last)+(seat.due!=null?' · Return by '+time(seat.due):'');
    }
    if(taken) detail='Hauled today'+(recruiting?' · Ends '+time(s.endsAt):'');
    else if(short&&!full) detail='Low energy · '+detail;
    const cost=helpOnly?1:m.energy;
    const badge=assigned||taken?icon('check'):locked?icon('lock'):active||full&&!assist?icon('clock'):icon('lightning')+cost;
    const badgeLabel=assigned?active?'On duty':'Signed up':taken?'Hauled today':locked?'Locked':active?'Underway':full&&!assist?'Crew full':cost+' energy';
    const image=board&&street?street.print(state,street.siteFor(m)):'';
    return '<button class="mission-row '+esc(s.phase)+(assigned?' assigned':recruiting&&(join||assist)?' enlisting':short?' tired':'')+'" type="button" data-action="mission"'+attr(m.id)+'>'+
      '<span class="mission-icon tier-'+m.tier+(image?' job-print':'')+'">'+image+(m.delivery?goodsArt(m.delivery):fieldArt(symbol))+'</span>'+
      '<span class="mission-copy">'+(board?'<small class="job-place">'+esc(here)+'</small>':'')+'<strong>'+esc(m.name)+'</strong>'+
      '<small>'+esc(detail)+'</small>'+(assigned?shiftMeter(m):'')+'</span>'+
      '<span class="mission-price" aria-label="'+esc(badgeLabel)+'">'+badge+'</span></button>';
  }
  function listMissions(items,board=false) { return '<div class="mission-list">' + items.map(m=>missionRow(m,board)).join('') + '</div>'; }
  function checkIn() {
    return '<section class="your-survivor create-callout"><span class="eyebrow">Your survivor</span><h3>Take a place at the motel.</h3>' + trigger('create','Create survivor',{icon:'plus'}) + '</section>';
  }
  function onShift(run, id) {
    return crew(run).some(c => c.playerId === id) || assistants(run).includes(id);
  }
  // Read the same crew and availability data as the board. No separate tutorial save
  // or simulated shift is needed when a friend leaves first or a player changes devices.
  function nextStep(active) {
    const who = actor();
    if (!who) return actions[0].next.action==='register'?
      trigger('register','Check rooms',{icon:'users',cls:'btn'}):checkIn();
    const goal=objective();
    const cue = (symbol, label, title, detail, action, id, meter = '') =>
      '<button type="button" class="shift-cue" data-action="' + esc(action) + '"' + attr(id) + '>' +
      '<span class="cue-emblem">' + (action==='mission'&&street?street.print(state,street.siteFor(mission(id))):'') + fieldArt(symbol) + '</span><span><small>' + icon('pin') + esc(label) +
      (goal.place&&!meter&&label!==goal.place&&goal.place!=='County roads'?' · '+esc(goal.place):'')+'</small>' +
      '<strong>' + esc(title) + '</strong><span>' + esc(detail) + '</span>' + meter + '</span>' + icon('chevron') + '</button>';
    const {label,title,hint,next}=directions().now;
    if(next.action==='fronts'){
      if(next.id==='crew')return cue('meal',label,title,hint,'fronts','crew');
      return yardLink('map');
    }
    const shift = active.find(m => onShift(state.runs[m.id], who.id));
    if (shift&&next.action==='mission'&&next.id===shift.id) {
      const run = state.runs[shift.id];
      const working = run.phase === 'active';
      const helping=assistants(run).includes(who.id);
      const onsite=helping||shift.tier===1;
      const when=(working?'':(onsite?'Starts ':'Leaves ')+time(run.departsAt)+' · ')+(onsite?'Ends ':'Back ')+time(run.endsAt);
      const follow=working&&!helping&&journeys.departure(state,run);
      return cue('clock', helping?'Camp assist':(working?'On shift':'Signed up')+' · '+locationOf(shift), shift.name, when+(follow?' · Follow crew':''),
        'mission', shift.id, shiftMeter(shift));
    }
    if(label==='First shift'){
      const m=mission(next.id);
      const task=m.id==='cistern'?'Water for the diner':briefings.benefit(state,m);
      return cue(missionIcons[m.id],label,title,task+' · '+duration(state.runs[m.id]?state.runs[m.id].endsAt-state.minute:shiftTime(m))+' · '+m.energy+' energy','mission',m.id);
    }
    const tag=goal.place&&label==='Motel office'?'Next':label;
    const delivery=next.action==='hub-place'&&next.id==='water'&&guidance.canGive(state,who)&&!state.colony.town.short.includes('water');
    return cue(actions[0].art,tag,title,delivery?'Keep your crate or give it to Bob':hint,next.action,next.id);
  }
  // Read the same receipt on the map and in the report. Older reports
  // without a matching room key cannot identify a personal haul.
  function receiptGain(r,item,me){
    const match = /(?:^| · )\+\d+ (?:shared )?(supplies|supply|salvage|scrap|parts|materials|food|water|\w+ practice)$/.exec(item);
    // Report text predates room keys. Name a pack owner only if the
    // saved crew has one matching name, even if two players share a name.
    const owner=match&&match.index>0?item.slice(0,match.index):'';
    const unique=owner&&r.crew?.filter(by=>by===owner).length===1;
    const yours=unique&&me?.keyNo&&r.crewKeys?.[r.crew.indexOf(owner)]===me.keyNo;
    const personal=unique&&['water','food','parts','materials','scrap'].includes(match[1]);
    const amount=owner?match[0].slice(3).replace(/(\w+) practice$/, 'XP · $1').replace(/^\+1 (parts|materials|water|food)$/, '+1 $1 crate'):'';
    return {match,owner,personal,yours,amount};
  }
  function newsLink(){
    const last=returns.rank(unread,actor())[0];
    if(!last||ui.drawer?.id===last.id)return '';
    if(unread.length===1&&last.missionId&&returns.mine(actor(),last)&&last.outcome==='Complete'){
      const gains=(last.tokens||[]).map(item=>receiptGain(last,String(item),actor()))
        .filter(t=>t.personal&&t.yours).sort((a,b)=>Number(a.match[1]==='scrap')-Number(b.match[1]==='scrap'));
      if(gains.length)return '<button class="dispatch-link pack-arrived" type="button" data-action="report"'+attr(last.id)+'>'+
        fieldArt('bag')+'<span><small>Your pack · View shift report</small><strong>'+esc(gains.slice(0,2).map(t=>t.amount).join(' · '))+'</strong></span>'+
        icon('chevron')+'</button>';
    }
    return trigger(unread.length>1?'dispatches':'report',
      unread.length>1?'While you were away · '+unread.length+' reports':'New report · '+last.title,
      {id:unread.length>1?unread[0].id:last.id,icon:'journal',cls:'dispatch-link'});
  }
  // The yard is another view of this club save. It never owns a second
  // clock, player identity or local campaign.
  const yard=window.VacancyFrontUI;
  function yardLink(where){
    const p=actor(),f=state.fronts,a=f?.attack;
    if(!yard||!p||p.condition==='Lost'||(!f&&(state.colony.displaced||where==='journal')))return '';
    const story=where==='journal',lost=state.colony.displaced;
    const label=story?'Six Fronts · Story so far':lost?'Six Fronts · Find shelter':
      a?window.VacancyFronts.factions[a.who].name+' · Wave '+(a.wave+1)+' in '+duration(a.at-state.minute):
      f?'Six Fronts · Motel yard':'Six Fronts · Claim the yard';
    const note=story?f.evidence.length+' of 6 clues':lost?'Review the evacuation':
      a?a.breaches?'One breach left. Check defense':'Take a post · '+a.crew.length+' defending':
      f?(f.trip?'Caravan back in '+duration(f.trip.at-state.minute):f.stock.food+' food · '+f.npcs.length+' residents · '+f.explored.length+'/12 sites'):
      'Build, trade and defend the motel together';
    return '<button type="button" class="front-link'+(a&&!story?' front-alarm':'')+'" data-action="fronts"'+
      attr(story?'log':a?'watch':'')+'>'+fieldArt(a?'tool':'home')+'<span><strong>'+esc(label)+'</strong><small>'+
      esc(note)+'</small></span>'+icon('chevron')+'</button>';
  }
  function openFilm(){
    if(!state||accessLost||ui.busy)return;
    const snapshot=state;
    cinema.open(snapshot,currentId,()=>{
      if(!state||accessLost||yard?.active())return;
      if(root.hidden)fx.frame('arrival');
      else if(snapshot!==state)render();
    });
  }
  function openYard(initial){
    if(!actor()||!yard||yard.active())return;
    street?.stop();
    sound?.play('open');
    yard.open({
      watch:openFilm,
      play:cue=>sound?.play(cue),
      initial,load:()=>state,member:()=>currentId,
      act:order=>store.act(order),subscribe:fn=>store.subscribe(fn),
      done:where=>{
        if(accessLost||!state)return;
        sound?.play('close');
        if(where==='perimeter'){
          ui.building='depot';navigate('town');
          const plan=root.querySelector('[data-project="perimeter"]');
          if(plan){
            plan.open=true;
            plan.closest('.town-plans').open=true;
            plan.scrollIntoView({block:'center'});
            plan.querySelector('summary').focus({preventScroll:true});
          }
        }else if(where==='crew')show('character',currentId);
        else if(where==='story')show('story','now');
        else if(where==='resettle')show('mission','resettle');
        else if(where==='board')navigate('board');
        else render();
      }
    });
  }

  // One style of sign throughout the motel. Opening a directory is local
  // navigation only. data-project also keeps it open across a club refresh.
  function folder(id,title,note,body,art='journal') {
    if(!body)return '';
    return '<details class="vac-fold fold-'+esc(id)+'" data-project="folder-'+esc(id)+'">'+
      '<summary>'+fieldArt(art)+'<span><strong>'+esc(title)+'</strong>'+(note?'<small>'+esc(note)+'</small>':'')+
      '</span>'+icon('chevron')+'</summary><div class="fold-inner">'+body+'</div></details>';
  }
  const watchNow=()=>R.events(state).length>0||W.broken(state,'depot')||state.colony.awareness>=R.threshold-1;
  function operations(active) {
    const alerts=raids().tickets(), urgent=watchNow();
    const first=directions().now.next;
    const yardFirst=first.action==='fronts'&&first.id==='watch';
    const yardDoor=yardFirst?'':yardLink('map');
    const danger=state.fronts?.attack||state.colony.displaced;
    const road=ui.region?registerLink('north'):lampLink('colony');
    const onDuty=active.some(m=>onShift(state.runs[m.id],currentId)&&first.action==='mission'&&first.id===m.id);
    // Leave the landmarks visible even when a watch, a report and a desk
    // puzzle arrive together. The rest of the notices lead the Explore list.
    const notices=[danger&&yardDoor,...(urgent?alerts:[]),newsLink(),onDuty&&frontDesk().link()].filter(Boolean);
    const signals=notices.shift();
    const pending=notices.length?'<div class="map-notices"><h3>At the motel</h3>'+notices.join('')+'</div>':'';
    const extra=pending+(danger?'':yardDoor)+(urgent?'':alerts.join(''))+road+trigger('guide','Field guide',{cls:'btn secondary',icon:'book'});
    const labels=[!danger&&yardDoor&&'Six Fronts',!urgent&&alerts.length&&'Raids',road&&(ui.region?'North Road':'Lamp Row')];
    const options=missions().filter(m=>!m.line||state.runs[m.id]);
    let items = options.filter(m => m.tier === ui.tier && status(m).phase !== 'locked');
    if (!items.length) items = options.filter(m => m.tier === ui.tier);
    if(ui.tier===1)items.sort((a,b)=>Number(!!b.delivery||b.id==='cistern')-Number(!!a.delivery||a.id==='cistern'));
    items = items.slice(0, 4);
    const m = active.find(item => !onShift(state.runs[item.id], currentId));
    const st = m && status(m);
    const shortcuts=tierTabs(ui.tier)+(ui.tier===2?nightLine().desk():'')+listMissions(items)+
      '<button type="button" class="all-link" data-action="nav" data-id="board">All assignments '+icon('chevron')+'</button>';
    const crews=m?'<section class="spotlight active-spotlight"><span class="eyebrow">'+esc(phaseText(st))+
      '</span><h3>'+esc(m.name)+'</h3><p>'+esc(st.phase==='active'?'Returns '+clock(st.endsAt):'Departs '+clock(st.departsAt))+
      '</p>'+trigger('mission','View crew',{id:m.id,cls:'btn secondary'})+'</section>':'';
    const more=folder('places','Explore',labels.filter(Boolean).join(' · '),extra+
      '<div class="lodge-assignments">'+crews+folder('assignments','Other shifts','Camp · Scouting · Station',shortcuts,'board')+'</div>','map');
    return '<aside class="operations" aria-label="Current objective">'+
      (signals?'<div class="map-signals">'+signals+'</div>':'')+
      nextStep(active)+'<div class="map-tools">'+clipboard.link(actions,{icon,compact:true})+more+'</div></aside>';
  }
  function pageHeading(kicker, title, action = '') { return '<header class="page-heading"><div><p class="eyebrow">' + esc(kicker) + '</p><h1>' + esc(title) + '</h1></div>' + action + '</header>'; }
  function crewInvite(live) {
    const p=actor();
    if(!live.length||!p||L.weak(p)||state.colony.town.defense||state.colony.awareness>=R.threshold-1)return '';
    const first=live.map(m=>({m,seat:briefings.openSeat(state,p,m)})).filter(v=>v.seat)
      .sort((a,b)=>a.seat.last-b.seat.last)
      .find(({m,seat})=>E.quoteNight(state,{playerId:p.id,missionId:m.id,role:seat.role.id})?.short===0);
    if(!first)return '';
    const {m,seat:{lead,role,last,odds,bonus}}=first;
    return '<button type="button" class="partner-invite" data-action="mission"'+attr(m.id)+'>'+avatar(lead)+
      '<span class="partner-copy"><strong>Open seat · '+esc(E.keyName(lead))+' · '+esc(m.name)+'</strong>'+
      '<span>'+esc(role.name)+' · '+esc(odds)+'</span>'+
      '<small>Sign up by '+esc(time(last))+' · '+m.energy+' energy'+(bonus?' · +1 scrap bonus on success':'')+'</small></span>'+
      icon('chevron')+'</button>';
  }
  function boardView() {
    const banners=['','Safe shifts','Field work','Mortal risk'];
    const target=actions[0].next;
    const visible=missions().filter(m=>!m.line||state.runs[m.id]);
    const priority=m=>{
      const s=status(m);
      if(crew(s).some(c=>c.playerId===currentId)||assistants(s).includes(currentId))return 0;
      if(target.action==='mission'&&target.id===m.id)return -1;
      if(s.phase==='locked')return 7;
      if(actor()&&E.canJoin(state,currentId,m.id)&&E.canAssist(state,currentId,m.id))return s.phase==='active'?5:6;
      if(s.phase==='active')return 4;
      if(m.id==='rescue'||m.id==='resettle'||m.delivery)return 1;
      if(s.phase==='recruiting'||m.id==='cistern')return 2;
      return 3;
    };
    const readyOnly=ui.boardTier===-1;
    const joinable=m=>!E.canJoin(state,currentId,m.id)||!E.canAssist(state,currentId,m.id);
    const ranked=visible.filter(m=>readyOnly?joinable(m):!ui.boardTier||m.tier===ui.boardTier).sort((a,b)=>priority(a)-priority(b));
    const selected=ranked.find(m=>m.id===ui.boardSelection)||ranked[0];
    const live=(readyOnly?visible:ranked).filter(m=>state.runs[m.id]);
    const scenes=['','Cistern','Ferry landing','Pumping station'];
    const files=[];
    const groups=tiers.filter(t=>ranked.some(m=>m.tier===t.id))
      .sort((a,b)=>Number(b.id===ranked[0]?.tier)-Number(a.id===ranked[0]?.tier)).map(t=>{
      const items=ranked.filter(m=>m.tier===t.id);
      files.push(...items.map(m=>m.id));
      if(!items.length)return '';
      const mine=items.some(m=>onShift(state.runs[m.id],currentId));
      const ready=!mine && actor() && items.filter(joinable).length;
      const badge=mine?'Your crew':ready?ready+' open':'';
      const later=!ui.boardTier&&t.id!==ranked[0]?.tier&&!items.some(m=>state.runs[m.id]||m.id==='rescue'&&status(m).phase!=='locked'||m.faction||m.delivery);
      const tag=later?'summary':'header';
      const header='<'+tag+' class="shift-scene shift-tier-'+t.id+'">'+
        (street?.print(state,scenes[t.id])||'')+
        (badge?'<span class="shift-tally">'+icon(mine?'check':'users')+esc(badge)+'</span>':'')+
        '<span class="eyebrow">'+icon(t.icon)+esc(banners[t.id])+'</span><h2>'+esc(t.name)+'</h2>'+(later?icon('chevron'):'')+'</'+tag+'>';
      const panel=header+listMissions(items,true);
      return later?'<details class="panel board-panel shift-fold" data-project="tier-'+t.id+'">'+panel+'</details>':
        '<section class="panel board-panel">'+panel+'</section>';
    });
    if(ui.drawer?.browse)ui.drawer.browse=files;
    const urgent=watchNow(), raidsLink=raids().banner();
    const tools='<section class="board-tools">'+frontDesk().link()+nightLine().desk()+(urgent?'':raidsLink)+'</section>';
    const deskTools=(state.fronts?.attack?yardLink('board'):'')+(urgent?raidsLink:'')+
      folder('desk','More at the desk',['Front desk',state.colony.line&&'Night Line',state.colony.line&&'Requests',!urgent&&raidsLink&&'Raids'].filter(Boolean).join(' · '),tools,'radio');
    const liveLink=live.length?trigger('clock',live.length===1?live[0].name+' · '+time(state.runs[live[0].id].endsAt):
        live.length+' crews · View schedule',{cls:'board-live',icon:'users'}):'';
    const empty=readyOnly&&!ranked.length?'<div class="board-break">'+fieldArt('clock')+
      '<div><h2>No open seats for you right now</h2><p>'+esc(actor()&&desk().entry(actor()).job?'Check Schedule for your return time.':'See all shifts for energy costs and requirements.')+'</p></div>'+
      trigger('board-tier','All shifts',{id:'0',icon:'board'})+'</div>':'';
    const top=pageHeading('Motel office','Assignment board',trigger('clock','Schedule',{cls:'duty-agenda',icon:'clock'}));
    return '<section class="page-view board-view">'+top+whereNext()+(crewInvite(live)||liveLink)+tierTabs(ui.boardTier,true)+
      '<div class="board-layout"><div class="card-grid board-grid">'+empty+groups.join('')+'</div>'+
      '<aside class="board-side"><div class="board-preview">'+boardPreview(selected)+'</div><div class="desk-links">'+deskTools+'</div></aside></div></section>';
  }
  function boardPreview(m){
    if(!m)return '';
    const status=E.status(state,m.id),seat=E.windowFor(state,m.id);
    const reason=actor()?E.canJoin(state,currentId,m.id):'Check in first.';
    const timing=seat.open&&seat.last!==null?'Sign by '+time(seat.last)+' · ':'';
    const schedule=status.phase==='locked'?status.reason:(status.phase==='active'?'':timing)+
      (m.tier===1?'Ends ':'Back ')+time(status.endsAt??seat.back);
    const assist=actor()&&!E.canAssist(state,currentId,m.id);
    const quote=assist&&reason?'Assist at camp · 1 energy':reason||
      m.energy+' energy'+(!state.runs[m.id]&&m.supplyCost?' · '+m.supplyCost+' shared supplies':'');
    const card=window.VacancyRequests.cards(state).find(c=>c.id===(m.tier===1?'camp':'field'));
    return '<div class="board-peek" data-job="'+esc(m.id)+'">'+(street?.print(state,street.siteFor(m))||'')+'<small>'+esc(locationOf(m))+'</small>'+
      '<h2>'+esc(m.name)+'</h2><p>'+esc(briefings.benefit(state,m))+'</p><p>'+esc(quote)+'</p>'+
      '<strong>'+esc(schedule)+'</strong>'+
      (m.tier===3?'<p>Someone can be stranded on the way back.</p>':'')+
      (card?trigger('requests',card.title+' · '+card.progress+'/'+card.target,{cls:'board-request',icon:'journal'}):'')+
      trigger('mission','Review shift',{id:m.id,icon:'chevron'})+'</div>';
  }
  function previewBoard(e){
    const row=e.target.closest?.('.board-view .mission-row');
    if(!row||e.pointerType==='touch')return;
    const preview=root.querySelector('.board-preview');
    if(!preview||preview.firstElementChild?.dataset.job===row.dataset.id)return;
    ui.boardSelection=row.dataset.id;
    preview.innerHTML=boardPreview(mission(ui.boardSelection));
  }
  root.addEventListener('focusin',previewBoard);
  root.addEventListener('pointerover',previewBoard);
  function staffDirectory(){
    const p=actor();
    if(!spare.enabled(state,p))return '';
    const staff=spare.invitation(state,p,'staff',time);
    const status=staff.label+' · Guestbook';
    return folder('staff','Staff & guests',status,'<div class="sk-links">'+registerLink('staff')+registerLink('stays')+'</div>','users');
  }
  function journalView(stackOnly=false) {
    const who=actor(), saved=who?.reportRead?.saved;
    // An unread personal slip can outlive the motel's last 120 entries.
    // Use the same dated record as the handover, never the survivor's name.
    const recent=state.reports||[];
    const reports=saved&&!recent.some(r=>r.id===saved.id)?[...recent,saved]:recent;
    const waiting=new Set(unread.map(r=>r.id));
    const files=[
      {id:'all',label:'All',cards:reports},
      {id:'new',label:'Unread',cards:reports.filter(r=>waiting.has(r.id)),empty:'You’re caught up.'},
      {id:'mine',label:'Mine',cards:reports.filter(r=>returns.mine(who,r)),empty:'Your shifts and rescues go here when the crew gets back.'},
      {id:'raids',label:'Raids',cards:reports.filter(r=>window.VacancyStory.category(r)==='watch'),empty:'Raids and gate defenses go here.'}
    ].filter(file=>who||file.id==='all'||file.id==='raids');
    const current=files.find(file=>file.id===ui.journalFilter)||files[0];
    const entries = returns.grouped(state,current.cards,r => {
      const isNew = waiting.has(r.id) && ui.drawer?.id !== r.id;
      return '<button class="journal-row" type="button" data-action="report" data-section="'+window.VacancyStory.category(r)+'"' + attr(r.id) + '>' +
        '<span class="mission-icon">' + fieldArt(r.missionId==='ferry'?'ferry':missionIcons[r.missionId] || 'journal') + '</span>' +
        '<span class="mission-copy"><small>' + esc(clock(r.minute)) + (isNew ? ' <b>New</b>' : '') + '</small>' +
        '<strong>' + esc(r.title) + '</strong><span class="log-outcome'+(fx.setback(r)?' warning':'')+'">' + esc(reportHeadline(r)) + '</span></span>' +
        icon('chevron') + '</button>';
    },waiting,icon);
    const stack=entries||(current.empty?'<p class="journal-blank" role="status">'+icon('journal')+current.empty+'</p>':'');
    if(stackOnly)return stack;
    const heading = pageHeading('Day '+day(state.minute)+' · Motel records','Journal',trigger('guide','Field guide',{icon:'book',cls:'btn secondary'}));
    const bookmark=reports.length?trigger('to-reports','Shift reports · '+reports.length,{icon:'chevron',cls:'reports-bookmark'}):'';
    const index='<div class="journal-index" role="group" aria-label="Filter shift reports">'+files.map(file=>
      '<button type="button" data-action="journal-filter"'+attr(file.id)+selection(file===current)+
      ' aria-controls="journal-stack"><span>'+file.label+'</span><b>'+file.cards.length+'</b></button>'
    ).join('')+'</div>';
    const recap=unread.length?trigger('dispatches','While you were away · '+unread.length+' unread',
      {id:unread[0].id,icon:'journal',cls:'btn return-link'}):returns.staff(state,who,{esc,clock,icon});
    const hasRoad=spare.enabled(state,who);
    const keepsakes=window.VacancyAlbum.link(state);
    const archiveHint=hasRoad&&state.north?.deadline&&!state.north.ending&&state.north.deadline>state.minute?
      'North Road · Vote closes '+time(state.north.deadline):[hasRoad&&'North Road',hasRoad&&'Guestbook',keepsakes?'Keepsakes':state.colony.line&&'Postcards'].filter(Boolean).join(' · ');
    const stories=hasRoad?'<div class="sk-links">'+registerLink('north')+registerLink('stays')+'</div>':'';
    const mail=window.VacancyStoryUI.mailLink(state,actor(),icon);
    const scenes=window.VacancyLineUI.epilogues(state).length;
    const readings=scenes?trigger('album','After the calls · '+scenes+' / 8 scenes',{id:'scenes',icon:'radio',cls:'btn secondary album-link-scenes'}):'';
    const shelf=(state.register?keyBook().link():'')+
      (state.colony.line?trigger('album','Postcard album',{id:'0',icon:'book',cls:'btn secondary album-link'}):'')+readings;
    const archives=stories+keepsakes+(shelf?'<div class="journal-shelf">'+shelf+'</div>':'');
    const log=reports.length?'<h2>Shift reports</h2>'+index+'<div id="journal-stack">'+stack+'</div>':
      '<div class="empty-card panel">' + icon('journal') + '<h2>No reports yet</h2><p>Crews file a report when they return.</p>' +
      trigger('nav','Find an assignment',{id:'board',icon:'board'})+'</div>';
    return '<section class="page-view journal-view"><div class="journal-spread"><div class="journal-desk">'+
      '<div class="journal-binding">'+heading+window.VacancyStoryUI.link(directions().now,{icon,esc})+bookmark+'</div>'+
      cinema.button('journal')+recap+yardLink('journal')+mail+window.VacancyFreightUI.link(state)+
      folder('archive','Archives',archiveHint,archives,'journal')+
      '</div><div class="journal-log">'+log+'</div></div></section>';
  }
  function placeDetail(id) {
    const point = places[id] || region[id];
    if (!point) return null;
    if (id === 'Motel') return {kicker:'Regional map',title:'The motel',body:'<p>Your survivors live and work in this old motor lodge.</p>',foot:trigger('home','Enter the colony',{icon:'home'})};
    const goal=actions&&objective();
    const next=goal?.place===id?directions().now.next:null;
    const items = missions().filter(m=>routes.pin(m)===id&&(!(m.line||id==='County roads')||state.runs[m.id]||(next?.action==='mission'&&m.id===next.id)));
    const first=actions?.[0]?.next.action==='mission'?actions[0].next.id:firstJob(actor());
    const priority=items.find(m=>onShift(state.runs[m.id],currentId)) ||
      items.find(m=>m.id==='rescue'&&state.survivors.some(p=>p.condition==='Stranded')) || items.find(m=>m.id===first);
    if (priority&&(!next||next.action==='mission')) items.splice(items.indexOf(priority),1);
    const service=routes.services[id];
    const enter=service&&!state.colony.displaced&&!ui.walk?.room?
      trigger('walk-door','Walk into '+rooms.titles[id],{id,icon:'pin',cls:'btn walk-inside'}):'';
    const shortcut=service?enter+(next?.action==='hub-place'&&next.id===service?'':trigger('hub-place','Open '+W.place(service).name,{id:service,cls:'btn secondary'})):'';
    const goalButton=next&&next.action!=='mission'?trigger(next.action,next.label,{id:next.id,icon:'pin'}):'';
    const office = id === 'Motel office';
    return {kicker:ui.region?'County location':'Colony location',title:id,body:(!streetPlace&&street?street.preview(id,state):'')+'<p class="intro">' + esc(routes.note(state,id,point)) + '</p>' + (priority&&(priority.faction||priority.line)?'<p class="job-place">'+esc(locationOf(priority))+'</p>':'') + shortcut + listMissions(items,Boolean(region[id])) + (office ? trigger('ledger','Motel status',{icon:'home',cls:'btn secondary'})+nightLine().desk()+trigger('guide','Field guide',{icon:'book',cls:'btn secondary'})+'<h3>Field assignments</h3>' + listMissions(missions().filter(m=>m.tier===2&&(!m.line||state.runs[m.id]))):''),
      foot:goalButton||(priority ? trigger('mission',priority.name,{id:priority.id,icon:priority.id===first?'board':'users'}) : office?trigger('nav','Open assignment board',{id:'board',icon:'board'}):'')};
  }
  function missionDetail(m) {
    if (!m) return null;
    const call=m.line&&window.VacancyLine.story(m.line);
    const st=status(m), who=actor(), cr=crew(st), helpers=assistants(st);
    const mine=who && cr.find(c=>c.playerId===who.id), helping=who && helpers.includes(who.id);
    const signing=st.phase==='open'||st.phase==='recruiting';
    const roles=(m.roles||[]).filter(r=>!cr.some(c=>c.role===r.id && c.playerId!==who?.id));
    ui.role=mine?.role || roles.find(r=>r.id===ui.role)?.id || roles[0]?.id;
    const joinReason=who&&!mine?E.canJoin(state,who.id,m.id,ui.role):'';
    const otherDuty=signing&&who&&!mine&&!helping?desk().entry(who).job:null;
    const assistReason=who&&!mine&&!helping?E.canAssist(state,who.id,m.id):'';
    const fc=E.forecast(state,m.id,who && signing && !mine && !helping && !joinReason ? who.id : undefined,ui.role);
    const pace=P.plan(state,m);
    const depart=st.departsAt??state.minute+pace.window;
    const backAt=st.endsAt??depart+pace.duration;
    const signTime=depart-state.minute;
    const seats=m.maxCrew===1?'1 worker':(m.minCrew===m.maxCrew?m.minCrew:m.minCrew+'–'+m.maxCrew)+' workers';
    const cost=m.supplyCost+(m.supplyCost===1?' supply':' supplies');
    const roleName=role=>role?.id==='worker'?m.name:role?.name||'Crew';
    const participants=cr.map(c=>[c.playerId,roleName(m.roles.find(r=>r.id===c.role))])
      .concat(helpers.map(id=>[id,'Camp assist']));
    const site=street?.siteFor(m);
    const image=street?.print(state,site);
    const watching=st.phase==='active'&&!state.colony.displaced;
    if(ui.drawer.watchRun!=null&&(!watching||ui.drawer.watchRun!==(st.dispatchId??st.departsAt))){
      delete ui.drawer.watchRun;
      delete ui.drawer.watching;
      ui.drawer.inspect=false;
    }
    const inspect=!!(image&&ui.drawer.inspect);
    // Looking at a work ticket must not mark an unseen journey as played.
    const ticket=ui.drawer.station&&!ui.drawer.expandedStation&&!inspect&&!ui.drawer.crossing&&!ui.drawer.reel?.wide;
    const reel=ticket?null:journeys.prepare(ui.drawer,journeys.departure(state,st),depart,daylight(depart));
    if(watching&&inspect){
      const film=window.VacancyFieldWatch.panel(state,m,site,st,ui.drawer,
        {esc,icon,time,duration,trigger,sound:fx.switchMarkup(),updating:ui.drawer.watchRun!=null});
      if(film){
        ui.drawer.watchRun=st.dispatchId??st.departsAt;
        return {film};
      }
    }
    const crewMarkup=participants.map(([id,role])=>'<li><button type="button" data-action="character"'+attr(id)+'>'+avatar(person(id))+'<span><strong>'+esc(person(id)?.name||'Survivor')+
      '</strong><small>'+esc(role)+'</small></span>'+icon('chevron')+'</button></li>').join('');
    const rewardIcon=m.delivery?goodsArt(m.delivery):fieldArt(missionIcons[m.id]||'crate');
    const brief=briefings.brief(state,who,m,st,backAt,time);
    const atHome=helping||(!mine&&!!who&&!!joinReason&&!assistReason);
    const canWork=!!(mine||(signing&&who&&!helping&&!joinReason));
    const outcome=(art,label,copy)=>'<div>'+art+'<span><b>'+esc(label)+'</b>'+esc(copy)+'</span></div>';
    const reward='<div class="shift-haul job-return">'+
      outcome(rewardIcon,brief.freight?'On success · County freight':m.difficulty?'Motel · on success':'Motel',brief.result)+
      (brief.yard?outcome(fieldArt('town'),'Yard · on safe return',brief.yard):'')+
      (atHome?outcome(fieldArt('home'),'Camp assist','Keep the battery dry so the garage can fit it right away. You stay at the motel until the crew returns. No field loot or injury risk.'):
        canWork?outcome(goodsArt(brief.key),m.difficulty?'Your pack · on success':'Your pack',brief.personal):'')+
      '</div>';
    const canPick=signing&&who&&!helping&&!mine&&!joinReason;
    const crossing=m.tier===3, station=window.VacancyCrossing;
    const partner=crossing&&canPick&&!cr.length?station.partner(state,who,m,desk(),time):null;
    const releasesCrew=crossing&&signing&&mine&&cr.length>1&&E.exposedRow(cr)===mine;
    if(ui.drawer.crossing){
      if(crossing&&canPick&&partner?.available!==false)
        return station.slip(state,who,m,roles,ui.drawer.crossing,partner,{esc,time,trigger});
      delete ui.drawer.crossing;
    }
    const tip=st.phase==='active'?(m.id==='cistern'&&who
      ?who.goods.water>=window.VacancyNorth.packLimit(who,'water')
        ?'Your pack is full of water. The motel still gets the supplies.'
        :'The motel gets the supplies. Look in your pack for the water crate when the shift ends.'
      :helping?'You’re on garage duty until the team returns. Their report goes in the Journal.'
      :m.id==='rescue'?'You can leave the game. Check Crew when the rescue ends.'
      :'Work continues while you’re away. Look in the Journal when it ends.')
      :cr.length<m.minCrew?'Needs '+(m.minCrew-cr.length)+' more by '+time(depart)+'. If the crew falls short, everyone gets their pledge back.'
      :'Withdraw before '+time(depart)+' to release your energy. The shift runs even if you close the game.';
    const artwork=m.id==='ferry'||m.faction==='town-0'?'shift-ferry':'shift-tier-'+m.tier;
    const journey=reel&&journeys.markup(reel,{esc,icon,time,watch:image&&street.ticket(site,false,true),sound:fx.switchMarkup()});
    if(reel?.wide)return {film:journey};
    let body=journey||'<div class="shift-scene '+(call?'line-job-img':image?'job-site'+(inspect?' inspecting':''):artwork)+'">'+
      (call?nightLine().art(call.id):image||'')+
      (image?street.ticket(site,inspect,watching):'')+'<div class="mission-status">'+phaseBadge(st)+'</div>'+
      '<div class="shift-costs"><span>'+icon('lightning')+(atHome?1:m.energy)+' energy</span><span>'+icon('users')+seats+'</span>'+
      (m.supplyCost?'<span>'+icon('crate')+cost+' per trip</span>':'')+'</div></div>';
    // A player on a short screen should see the division of supplies above
    // the role picker and the fixed sign-up button, even with a full crew.
    const routine=!m.difficulty&&m.tier===1&&!m.delivery&&!m.signature&&m.id!=='resettle';
    if(!call&&!m.faction&&!brief.freight&&!routine)body+='<p class="job-purpose">'+esc(brief.why)+'</p>';
    if(partner)body+='<p class="shift-tip">'+esc(partner.text)+'</p>';
    if(m.id==='rescue'){
      const {due,last,open}=E.windowFor(state,m.id);
      if(due&&!cr.length)body+='<p class="shift-tip">'+esc(open?
        'Last sign-up '+clock(last)+' · Return by '+clock(due)+'.':
        'Too late to leave. The register changes at '+clock(due)+'.')+'</p>';
    }
    if(st.phase==='locked'&&st.reason)body+='<p class="notice">'+icon('lock')+esc(st.reason)+'</p>';
    else{
      const active=st.phase==='active';
      const line=(title,value)=>'<div><dt>'+esc(title)+'</dt><dd>'+esc(value)+'</dd></div>';
      body+='<dl class="shift-time">'+line(active?'Started':st.phase==='recruiting'?'Starts':'Sign-up',st.phase==='open'?duration(signTime):time(depart))+
        line(active?'Time left':'Shift',duration(active?backAt-state.minute:backAt-depart))+
        line(m.tier===1||atHome?'Ends':'Back at',time(backAt))+'</dl>';
      if(mine||helping) {
        const duty=participants.find(([id])=>id===currentId)?.[1] || 'Crew';
        body+='<div class="shift-ticket"><div>'+occupation(who.background)+'<span><small>'+
          (active?'On shift':'Signed up')+'</small><strong>'+esc(duty)+'</strong></span>'+
          (active?'':'<b class="held-energy">'+(helping?1:m.energy)+' energy held</b>')+icon('check')+'</div>'+
          shiftMeter(m)+window.VacancyShiftWatch.signal(state,m,who,{esc,duration})+'<p class="shift-tip">'+esc(tip)+'</p></div>'+frontDesk().link();
      }
    }
    // Put the payoff ahead of non-risky role choices. Show the dangerous
    // crossing and irreversible moves before any of the elective details.
    const earlyReward=!crossing||brief.freight||atHome;
    if(earlyReward)body+='<div class="shift-stakes">'+reward+'</div>';
    const stakes=atHome?'':brief.risk;
    if(stakes)body+='<div class="shift-stakes"><p class="shift-risk">'+icon('shield')+'<span>'+esc(stakes)+'</span></p></div>';
    if(canPick&&roles.length>1&&!crossing){
      const symbols={Charisma:'radio',Intelligence:'tool',Strength:'crate',Dexterity:'compass',Composure:'clock'};
      const choices='<fieldset class="form-field shift-roles"><legend>'+(m.difficulty?'Choose a role · success chance':'Choose a job · same rewards')+'</legend><div class="role-options">'+
        roles.map(r=>{
          const check=m.difficulty&&E.forecast(state,m.id,who.id,r.id).checks[0];
          return '<button type="button" class="choice '+(ui.role===r.id?'selected':'')+'" data-action="role"'+attr(r.id)+selection(ui.role===r.id)+'>'+
          '<span class="role-skill">'+fieldArt(symbols[r.stat])+'<small>'+esc(r.stat)+' '+statValue(who,r.stat)+'</small>'+icon('check')+'</span>'+
          '<strong>'+esc(r.name)+'</strong>'+(check?'<b class="role-odds">'+Math.round(check.odds*100)+'%</b>':'')+'</button>';
        }).join('')+'</div></fieldset>';
      body+=m.difficulty?choices:folder('role','Your job · '+roles.find(r=>r.id===ui.role).name,
        'Change jobs · Same rewards',choices,'users');
    }else if(canPick&&roles[0]&&m.difficulty&&!crossing){
      const r=roles[0];
      body+='<p class="role-summary"><strong>'+esc(r.name)+'</strong> · '+esc(r.stat)+' '+statValue(who,r.stat)+'</p>';
    }
    if(crewMarkup)body+='<section class="crew-section shift-crew"><h3>'+(st.phase==='active'?'On duty':'Signed up')+' <small>'+cr.length+'/'+m.maxCrew+'</small></h3><ul class="crew-list">'+crewMarkup+'</ul></section>';
    if(call&&st.phase!=='locked'){
      body+=nightLine().brief(m);
      if(m.stage&&signing&&!cr.length)body+='<p class="line-hint">Signing up puts the other route on hold for everyone. A win closes this call.</p>';
    }
    if(m.faction&&signing){
      const seat=E.windowFor(state,m.id);
      body+='<p class="notice">'+esc(seat.open?'Sign up by '+clock(seat.last)+'.':'Sign-up closed. The signed crew keeps its places.')+'</p>';
    }
    if(m.faction)body+='<p class="intro">'+esc(W.brief(state,m))+'</p>';
    if(st.deskMinutes)body+='<p class="shift-saving">'+icon('clock')+'Front desk · '+st.deskMinutes+' min saved</p>';
    if(pace.reason)body+='<p class="shift-saving">'+icon('clock')+esc(pace.reason)+'</p>';
    if(!earlyReward)body+='<div class="shift-stakes">'+reward+'</div>';
    const night=canPick?motel.shiftQuote(state,who,m,ui.role,esc):'';
    const urgent=night.includes('shift-forecast notice');
    if(urgent)body+=night;
    const guestNote=brief.guest&&st.phase!=='locked'?'<p class="shift-saving shift-guest">'+icon('book')+'<span>'+esc(brief.guest)+'</span></p>':'';
    if(m.difficulty&&who&&(mine||canPick)){
      body+=st.phase==='active'?((mine.notes||mine.padded)?'<p class="shift-saving">'+[mine.notes&&'Route notes +1',mine.padded&&'Wound cover'].filter(Boolean).join(' · ')+'</p>':''):Pack.prepared(who);
      if(st.phase!=='active'&&L.weak(who))body+='<p class="wound">Wounded · −1 to your checks</p>';
    }
    if(m.difficulty&&who?.support&&(mine||canPick))body+='<p class="notice">'+esc(who.support.name)+' · '+esc(who.support.stat)+' support</p>';
    if(m.id==='depot'&&!atHome&&st.phase!=='locked'){
      const wrap=helpers.length?'A helper has packed a dry wrap. The battery can go straight into the van.':
        !assistReason&&who&&!mine?'Or assist from camp. You’ll stay until the crew returns and save a day of drying. No field loot or injury risk.':
        signing?'While the crew signs up, another survivor can wrap the battery from camp for 1 energy. Without a helper it needs 24 hours to dry.':'Without a helper the battery needs 24 hours to dry.';
      body+='<p class="shift-tip">'+esc(wrap)+'</p>';
    }
    const needed=m.minCrew-cr.length-(canPick?1:0);
    if(fc.checks.length&&!atHome){
      const goal={depot:'Find battery',ferry:'Make deal',pump:'Get filter',spillway:'Get crates'}[m.id]||(m.line?'Help caller':'Complete visit');
      const danger=(m.tier===3?'If either roll fails,':'If the job fails,')+' the motel gains 1 notoriety. Each worker can lose 1 health.'+(call?' You can retry the call.':'');
      const incomplete=signing&&cr.length+Number(canPick)<m.minCrew;
      const caption=canPick?(crossing?'Preview · '+roleName(roles.find(r=>r.id===ui.role)):'With you on the crew'):'Crew forecast';
      body+='<section class="forecast shift-forecast"><span class="eyebrow">'+esc(caption)+'</span>'+
        fc.checks.map(c=>{
          const label=c.name==='Return'?'Get home':goal;
          return '<div class="forecast-check"><span>'+esc(label)+'</span><meter aria-label="'+esc(label)+' chance" value="'+c.odds+'"></meter>'+
            '<strong>'+Math.round(c.odds*100)+'%</strong></div>';
        }).join('')+
        '<p>'+(incomplete?'These odds only include the volunteers shown. You need a partner to leave. ':'')+
        'Odds include costly successes. '+esc(danger)+'</p></section>';
    }
    if(canPick&&cr.length)body+=station.marginal(state,m,fc.checks);
    if(signing&&canPick){
      const neededText=needed>0?'You’ll need '+needed+' more to start. If nobody joins, nothing is spent. ':
        !cr.length&&L.partnerJob(m)?'You can go alone. Fill both roles and each worker earns 1 extra scrap on success (limit 99). ':
        !cr.length&&m.minCrew===1&&m.maxCrew>1?'You can go alone. ':'';
      const effect=m.difficulty?m.tier===3?(ui.role==='lookout'?'Lookout only helps on the way back. ':'Intake and brace help get the cargo. ')+
        'The strongest pair for Dexterity and Composure handles the crossing.':'Everyone adds their role’s skill to the same roll.':
        m.id==='cistern'?'You can haul once a day. Take your water to the tanks in Town.':m.tier===1?brief.practiceText:'';
      body+='<p class="shift-tip">'+esc(neededText+effect)+'</p>';
    }
    const notes=[atHome?brief.practiceText+' You can assist once per day.':brief.extra,
      mine&&m.tier===1&&m.id!=='cistern'?brief.practiceText:'',
      L.outside(m)&&!atHome?'Each worker may find gear or a provision'+(m.difficulty?', even if the job fails.':'.'):'',
      m.difficulty&&!atHome&&!m.line?'Earn '+(crossing?'4 XP for getting the cargo, even if the crossing fails':'2 XP for a successful job')+', or 1 XP if the job fails.':'',
      m.difficulty&&!atHome?'Gear, support and standing share a limit of +1 per roll.':'',
      m.difficulty&&!atHome?fc.checks.map(check=>
        (check.name==='Return'?'Crossing':'Job')+' · '+check.explanation+'. Add one die (1–6) to '+check.points+' crew points. Target '+check.target+'.').join(' '):'',
      m.difficulty&&!atHome?'A tie or one below the target is a costly success. Beat it by 1 or 2 for a clean win, or by 3 or more for an exceptional one.':'',
      m.difficulty&&!atHome&&(canPick||mine)&&who?.kitUses?'Your field kit spends 1 use on this trip.':'',
      signing&&(canPick||mine||atHome)?'Sign-up holds your energy until '+clock(depart)+'. Withdraw before then to get it back.'+
        (m.supplyCost?' The motel pays once for the trip, even if the job fails.':''):''
    ].filter(Boolean);
    if(m.faction){
      const prior=window.VacancyLetters.county(state.colony.town).find(note=>
        m.id==='lead-town-0'?note.id.startsWith('list-'):note.id===m.faction);
      if(prior)body+='<details class="project shift-breakdown" data-project="visit-'+esc(prior.id)+'"><summary>'+
        esc(prior.from)+' · An earlier visit</summary><p>'+esc(prior.about)+'</p><p>“'+esc(prior.lines[0])+'”</p><p>'+
        (m.id==='lead-town-0'?'The next list brings a fresh decision at the bar.':'The motel’s choice stands. A successful visit still earns supplies and standing.')+'</p></details>';
    }
    const context=routine?'<p class="job-purpose">'+esc(brief.why)+'</p>':'';
    if(notes.length||context||guestNote||night&&!urgent)body+='<details class="project shift-breakdown" data-project="forecast-'+esc(m.id)+'"><summary>'+(m.difficulty&&!atHome?'How the odds work':'Shift notes')+'</summary>'+
      context+guestNote+(urgent?'':night)+[...new Set(notes)].map(n=>'<p>'+esc(n)+'</p>').join('')+'</details>';
    let foot='';
    if(st.phase==='locked') {
      if(m.id==='install'&&!state.colony.battery&&!state.colony.van) foot=trigger('mission','View depot run',{id:'depot',icon:'compass',cls:'btn secondary'});
    } else if(!who) foot=trigger('create-for',keyBook().offer.full||keyBook().offer.saved?'Check the register':'Create a survivor to join',{id:m.id,icon:'plus'});
    else if(mine||helping) {
      foot='<p class="sr-feedback" role="status">'+esc(who.name)+(helping?' is supporting from camp.':' is on this crew.')+'</p>';
      foot+=trigger('close','Back to game',{icon:'check'});
      if(releasesCrew){
        foot+='<p class="foot-note">You cross last. If you leave, everyone gets their pledge back and must sign up again.</p>';
        foot+=trigger('leave','Withdraw & release crew',{id:m.id,cls:'btn secondary'});
      }else if(signing)foot+=trigger('leave','Withdraw',{id:m.id,cls:'btn secondary',label:'Withdraw before departure'});
    } else if(signing && otherDuty) {
      foot='<p class="foot-note">On duty until '+esc(time(otherDuty.ends))+'.</p>'+trigger(otherDuty.action,'Your assignment',{id:otherDuty.id,icon:'clock',cls:'btn secondary'});
    } else if(signing) {
      if(joinReason)foot='<p class="foot-note">'+esc(joinReason)+'</p>';
      else if(partner?.available===false)foot=trigger('nav','Check crew availability',{id:'survivors',icon:'users'});
      else if(crossing)foot=trigger('cross-review','Review risk & choose role',{id:m.id,icon:'shield'});
      else{
        const action=m.maxCrew===1?'Take shift':cr.length?'Join crew':'Start a crew';
        const odds=fc.checks.length===1?' · Success '+Math.round(fc.checks[0].odds*100)+'%':'';
        foot=trigger('join',action,{id:m.id,icon:'users',detail:m.energy+' energy'+odds});
      }
      if(!assistReason)foot+=trigger('assist','Assist from camp',{id:m.id,cls:joinReason?'btn':'btn secondary',icon:'bag',detail:'1 energy'});
    } else {
      foot='<p class="foot-note">'+(m.tier===1?'Working until ':'Crew away until ')+esc(clock(st.endsAt))+'.</p>';
    }
    // The sticky handoff shows the real reservation, even when the art
    // and forecast have scrolled away. The crew holds the supply cost once.
    if(!ticket&&canPick&&partner?.available!==false){
      const risk=crossing?'Crossing risk':m.difficulty?'Injury risk':'Safe shift';
      const held=m.supplyCost?(cr.length?'Motel already holds '+cost:'Motel holds '+cost):'';
      const start=(m.tier===1?'Starts ':'Leaves ')+time(depart);
      const terms=held||(!cr.length&&m.minCrew===1?'Solo OK':needed>0?'Needs a partner':'');
      foot='<div class="shift-terms'+(m.difficulty?' risky':'')+'">'+
        '<span>'+icon(m.difficulty?'shield':'check')+risk+'</span>'+
        (terms?'<span>'+esc(terms)+'</span>':'')+'<span>'+esc(start)+'</span></div>'+foot;
    }else if(!ticket&&signing&&joinReason&&who?.condition==='Ready'&&!mine&&!helping&&!otherDuty&&
      available(who)<m.energy&&joinReason==='Requires '+m.energy+' available energy.'){
      const gap=m.energy-available(who);
      const usable=Object.keys(L.items).filter(k=>L.items[k].kind==='energy'&&!L.useReason(state,who,k))
        .sort((a,b)=>L.items[a].energy-L.items[b].energy);
      const best=usable.find(k=>L.items[k].energy>=gap)||usable.at(-1);
      if(best)foot+=trigger('my-character','Check pack · '+L.items[best].name,{id:'pack:'+best,icon:'bag',cls:'btn secondary'});
      else foot+='<span class="foot-note">Next refill · '+esc(clock(E.nextRefill(state.minute,state)))+'</span>';
    }
    if(ticket){
      return window.VacancyWalkShift.panel(m,{state,who,st,role:ui.role,esc,icon,trigger,fieldArt,goodsArt,
        time,duration,depart,backAt,brief,joinReason,mine,helping,cr,roles,
        original:{kicker:tierName(m.tier)+' · '+locationOf(m),title:m.name,body,foot}});
    }
    if(call){
      // The header already returns to the same frequency when entered from the dial.
      const parent=trail.parent();
      const fromChannel=parent?.kind==='line'&&Number(parent.id)===m.channel;
      if(!fromChannel&&((signing&&!mine&&!otherDuty)||st.phase==='locked')){
        foot+=trigger('line',st.phase==='locked'?'Back to calls':'Night Line',{id:m.channel,icon:'radio',cls:'btn secondary'});
      }
      return {kicker:'Night Line · '+locationOf(m),title:m.name,body,foot};
    }
    return {kicker:tierName(m.tier)+' · '+locationOf(m),title:m.name,body,foot};
  }
  const keyBook=()=>window.VacancyKeyBook(state,currentId,{esc,trigger,clock,mission,back});
  function createDetail() {
    const {offer}=keyBook();
    if(offer.full||offer.saved)return keyBook().panel();
    const draft=ui.draft||{name:'',background:E.BACKGROUNDS[0].id,strength:''};
    const bg=back(draft.background)||E.BACKGROUNDS[0], choices=E.STATS.filter(s=>!bg.stats.includes(s));
    if(!choices.includes(draft.strength)) draft.strength=choices[0];
    ui.draft=draft;
    const tasks={Charisma:'Trade',Intelligence:'Repairs',Strength:'Hauling',Dexterity:'Guiding',Composure:'Lookout'};
    function option(field,value,label,preview) {
      const checked=draft[field]===value;
      return '<label class="register-pick"><input type="radio" id="survivor-'+field+'-'+esc(value)+'" name="'+field+'" value="'+esc(value)+'"'+(checked?' checked aria-describedby="register-'+field+'-note"':'')+'>'+
        '<span>'+preview+'<strong>'+esc(label)+'</strong>'+icon('check')+'</span></label>';
    }
    const jobs=E.BACKGROUNDS.map(b=>option('background',b.id,b.name,occupation(b.id, 'register-patch'))).join('');
    const strengths=choices.map(s=>option('strength',s,s,'<small>'+esc(tasks[s])+'</small>')).join('');
    const body='<form id="survivor-form" autocomplete="off">'+
      '<label class="form-field" for="survivor-name">Survivor name<input id="survivor-name" name="name" type="text" maxlength="32" placeholder="Sign your name" required value="'+esc(draft.name)+'"></label>'+
      '<fieldset class="form-field"><legend>What was your job?</legend><div class="register-options">'+jobs+'</div>'+
      '<div class="register-kit" id="register-background-note"><div>'+bg.stats.map(s=>'<b>'+esc(s)+' +1</b>').join('')+'</div>'+
      '<p><strong>'+esc(bg.item)+'</strong> · '+esc(handbook.gear(bg.item))+'</p></div></fieldset>'+
      '<fieldset class="form-field"><legend>Pick one more strength</legend><div class="register-options register-skills">'+strengths+'</div>'+
      '<p id="register-strength-note">Your job gives you two skills at 2. Choose a third. Higher skills improve the odds on risky shifts.</p></fieldset></form>';
    return {kicker:'Motel register',title:ui.replacing?'Your successor':'Your survivor',body,foot:'<button type="submit" form="survivor-form" class="btn">'+icon('check')+'Create survivor</button>'};
  }
  function characterDetail(s) {
    if(!s)return null;
    const b=back(s.background),selected=currentId===s.id,control=store.playerId===s.id;
    if(s.condition==='Lost')return keyBook().memorial(s);
    const register=desk(), duty=register.entry(s), job=duty.job;
    const points=s.points||0;
    const ready=control&&s.condition==='Ready'&&points>0;
    const opened=!!ui.packOpen;
    let canDeliver=false;
    const pack=W.goods.map(k=>{
      const label=k[0].toUpperCase()+k.slice(1),count=s.goods[k];
      const tile=goodsArt(k)+'<strong>'+esc(count)+'</strong><small>'+esc(label)+'</small>';
      const local=k==='water'||k==='food';
      if(!count||!selected||state.colony.displaced||(!local&&W.broken(state,'depot')))return '<li>'+tile+'</li>';
      canDeliver=true;
      const place=local?k:'depot';
      return '<li class="crate-link"><button type="button" data-action="hub-place"'+attr(place)+
        ' data-crate="'+k+'" aria-label="'+esc(label+' × '+count+' · Review delivery at '+W.place(place).name)+'">'+tile+icon('chevron')+'</button></li>';
    }).join('');
    const body='<div class="character-head crew-id">'+register.kit(s)+'<span><strong>'+esc(b?.name||s.background)+'</strong><small>Level '+esc(s.level)+' · '+esc(duty.status)+'</small></span>'+
      '<span class="crew-vitals">'+icon('lightning')+'Energy '+chargeText(s)+energyMarks(s)+'</span>'+
      '<span class="crew-xp"><span>'+esc(s.xp)+'/6 XP</span><progress value="'+esc(s.xp)+'" max="6" aria-label="Experience toward next level"></progress>Lv. '+esc(s.level+1)+'</span>'+
      '<span class="crew-post">'+register.details(duty,true)+'</span></div>'+
      Pack.status(s)+Pack.prepared(s)+Pack.tabs(s,opened)+
      (opened?Pack.bag(state,s,selected,ui,{trigger,esc})+
        '<section class="crew-section-pack"><h3>'+(selected?'Crates in your pack':'Personal crates')+'</h3><ul class="crew-goods">'+pack+'</ul>'+
        '<p class="crew-delivery">'+(selected?(canDeliver?'Tap a crate to review a delivery. ':'')+esc(handbook.deliveries(state)):
          'These belong to '+esc(s.name)+'. Only the owner can donate or trade them.')+'</p></section>'+
        '<section class="crew-section-gear"><h3>Personal equipment</h3>'+(s.items?.length?'<p class="gear-note">Carried gear works automatically on matching assignments.</p>':'')+handbook.equipment(s,{esc,icon,occupation})+'</section>'+
        trigger('guide','Item guide',{id:'items',icon:'book',cls:'btn secondary'}):
        Pack.training(s,ready,{trigger,icon,state,esc})+lampLink('profile',s));
    let foot=selected?trigger('nav','Find an assignment',{id:'board',icon:'board'}):'';
    if(opened&&selected&&s.condition==='Ready')foot=trigger('hub-place','Trading post',{id:'trade',icon:'crate'})+trigger('nav','Board',{id:'board',cls:'btn secondary'});
    if(job)foot=trigger(job.action,job.action==='mission'?'View assignment':job.id===state.colony.town.defense?.id?'View watch':'View raid',{id:job.id,icon:duty.symbol});
    else if(selected&&state.colony.displaced)foot=trigger('mission','View relocation',{id:'resettle',icon:'home'});
    else if(selected&&!opened&&duty.kind==='off'&&s.condition==='Ready')foot=trigger('crew-tab','Check pack',{id:'pack',icon:'bag'})+trigger('patch','Switchboard',{icon:'radio',cls:'btn secondary'});
    const parent=trail.parent();
    if(parent?.kind==='mission'&&opened&&selected&&!job&&s.condition==='Ready'){
      foot=trigger('panel-back','Back to assignment',{icon:'board'});
    }
    if(s.condition==='Stranded') {
      foot=trigger('mission','View rescue assignment',{id:'rescue',icon:'compass'});
    }
    return {kicker:selected?'Your survivor':'Motel register',title:s.name,body:body+(selected?keyBook().link():''),foot};
  }
  function reportHeadline(r){
    return returns.closedNotice(state,r)||(briefings.crossing(r)==='Failure'?'Survivor stranded':r.outcome);
  }
  function reportDetail(r) {
    if (!r) return null;
    const m = mission(r.missionId);
    const playback = window.MotelReturns.markup(r);
    const art = r.missionId === 'ferry' || m?.faction === 'town-0' ? 'ferry'
      : r.missionId === 'town' || r.missionId === 'upkeep' ? 'receiving'
      : m?.tier > 1 || r.missionId==='raid' ? 'county' : 'motel';
    const trip=briefings.crossing(r);
    const setback = fx.setback(r);
    const tone = setback ? 'warning' : r.outcome === 'Exceptional success' ? 'exceptional' : '';
    const seal = '<div class="report-seal ' + tone + '">' + icon(missionIcons[r.missionId] || 'journal') + esc(reportHeadline(r)) + '</div>';
    const raidScene=r.site&&paths().picture(r.site);
    const story=window.VacancyStory.report(r,state);
    const leg=(label,outcome)=>'<div class="'+(outcome==='Failure'?'missed':'')+'"><b>'+esc(label)+'</b>'+esc(outcome)+'</div>';
    const legs=trip?'<div class="report-legs">'+leg(m.id==='pump'?'Get filter':'Get crates',r.outcome)+leg('Get home',trip)+'</div>':'';
    const explanation=m?.tier===1&&r.outcome==='Complete'?'Camp shifts finish automatically once work starts. No roll needed.':r.why;
    const reel=journeys.prepare(ui.drawer,journeys.homecoming(state,r),r.minute,daylight(r.minute));
    const journey=reel&&journeys.markup(reel,{esc,icon,time,seal,sound:fx.switchMarkup()});
    if(reel?.wide)return {film:journey};
    const scene = journey?journey:raidScene?'<div class="report-scene">'+raidScene+seal+'</div>':m?.line?'<div class="report-scene line-job-img">'+nightLine().art(m.line)+seal+'</div>':playback ? '<div class="report-scene with-return">' + playback + seal + '</div>'
      : '<div class="report-scene">' + photo(art,'report-painting','') + seal + '</div>';

    // These emblems decorate the saved receipt. Never infer amounts, totals or ownership.
    const emblems = {
      supplies:'<path fill="#b77b43" d="M4 12 19 7l17 5v20l-17 4-15-5Z"/><path fill="#e4b66b" d="m4 12 15 4 17-4-17-6Z"/><path fill="#8a4e30" d="m19 16 17-4v20l-17 4Z"/><path d="m7 17 9 14m-9-2 9-9m7 10 10-13M11 10l16 4v7" fill="none" stroke="#f5cb83" stroke-width="2.6"/>',
      salvage:'<path d="M6 10h24v10H6z" fill="#a96247"/><path d="M3 16h21v15H3z" fill="#6d8781"/><path d="M4 17h20m-20 4h20" stroke="#d1e0bd"/><path d="M24 14h9l5 10-5 10H22l-5-10Zm3 6-4 5 5 4 4-5Z" fill="#eba863" fill-rule="evenodd"/>',
      water:'<path d="M7 16V8q0-3 3-3h12q3 0 3 3v8m-14 0V9h10v7" fill="#9dccbf"/><path fill="#578491" d="M6 12h18l10 6v17H6Z"/><path d="m24 11 4-5 9 6-4 5Z" fill="#e3ad67"/><path d="M20 16q-11 15 0 15 11 0 0-15Z" fill="#bde2d8"/><path stroke="#a2c3b7" d="M10 15v16"/>',
      practice:'<path fill="#ae5240" d="m12 20 17 1 4 15-13-5-12 5Z"/><circle cx="20" cy="16" r="13" fill="#efbe6e"/><circle cx="20" cy="16" r="9" fill="#98632e"/><path d="m20 8 2.3 5 5.6.9-4 4.2.9 5.3-4.8-2.6-5 2.6 1-5.3-4-4.2 5.6-.9Z" fill="#ffe7a4" stroke="none"/>',
      food:'<path d="M11 7h18v8H11z" fill="#c5c194"/><path d="M10 11h20l3 5v16q0 3-3 3H10q-3 0-3-3V16Z" fill="#ad5334"/><path d="M7 17h26v13H7Z" fill="#f1d38c"/><path d="M15 27q-1-9 11-8-2 9-11 8Z" fill="#719059"/>',
      materials:'<g transform="rotate(-18 20 20)"><rect x="4" y="9" width="31" height="22" rx="2" fill="#c68a57"/><path d="M4 16h31M4 24h31"/><path fill="#dbc78e" d="M10 7h4v26h-4zm16 0h4v26h-4Z"/></g>'
    };
    function receipt(token, index) {
      let item = window.VacancyCountyProse.token(r,String(token));
      if(m?.line){
        if(item==='Postcard · '+m.name)item='Ending added · '+m.name;
        item=item.replace(/^Trail \+([123]) on retry$/, 'Next try on this call · +$1 to the roll');
        if(item==='+1 favor'){
          const source=r.tokens[index-1];
          item=(source==='Both endings found'?'Both endings':source?.endsWith(' circuit complete')?'Eight callers':'Route reward')+' · '+item;
        }
      }
      const {match,owner,personal,yours,amount}=receiptGain(r,item,me);
      const promotion = / reached level [0-9]+$/.test(item);
      const kind = promotion ? 'practice' : match?.[1];
      const artKey = kind?.endsWith(' practice') ? 'practice' : kind === 'supply' ? 'supplies' : kind === 'parts' ? 'salvage' : kind;
      const warning = !/(?:^| · )Notoriety −\d+$/.test(item) && /(?: stranded$| lost$|^Rescue by |^Return · Failure|^Needed · |−\d|^Notoriety|^Depot broken|^\w+ awareness \+|field kit worn$)/.test(item);
      const itemFind=r.finds?.find(f=>Object.hasOwn(L.items,f.id)&&
        (f.tokenIndex===index||f.tokenIndex==null&&item.endsWith(' · Found '+L.items[f.id].name)));
      if(itemFind?.keyNo){
        const by=item.slice(0,-(' · Found '+L.items[itemFind.id].name).length);
        item=W.signedBy({by,keyNo:itemFind.keyNo},actor())+' · Found '+L.items[itemFind.id].name;
      }
      const equipment=W.equipment.find(name=>item.endsWith(' · '+name));
      const effect=itemFind?Pack.description(itemFind.id):equipment?handbook.gear(equipment):'';
      const inPack=itemFind&&(itemFind.keyNo?itemFind.keyNo===actor()?.keyNo:itemFind.playerId===currentId)
        &&actor()?.pack?.[itemFind.id];
      const visual = itemFind?Pack.art(itemFind.id):artKey==='scrap'?Pack.art('scrap'):artKey ? '<svg class="report-emblem" viewBox="0 0 40 40" aria-hidden="true">' + emblems[artKey] + '</svg>'
        : icon(warning ? 'shield' : missionIcons[r.missionId] || 'journal');
      const stamp=personal?(yours?'Your pack':owner+' · Pack'):owner;
      const shared=match?.index===0&&['supplies','supply'].includes(kind);
      const caption = match && match.index > 0
        ? '<small>' + esc(stamp) + '</small><strong>' + esc(amount) + '</strong>'
        : (shared?'<small>Motel</small>':'')+'<strong>' + esc(item) + '</strong>';
      return '<li class="token ' + (promotion ? 'promotion' : warning ? 'warning' : '') + '" style="--reveal:' + Math.min(index, 6) * 45 + 'ms">' +
        visual + '<span>' + caption + (effect?'<small class="find-effect">'+esc(effect)+'</small>':'')+
        (inPack?trigger('my-character','View in pack',{id:'pack:'+itemFind.id,cls:'receipt-link',icon:'bag'}):'')+'</span></li>';
    }

    let next = '';
    if(briefings.rescueTarget(state,r)){
      next=trigger('mission','View rescue',{id:'rescue',icon:'plus'});
    }else if(r.missionId==='pump'&&state.colony.filter&&!state.colony.displaced&&!state.survivors.some(p=>p.condition==='Stranded')){
      next=trigger('mission','Review the spillway',{id:'spillway',icon:'shield'});
    }else if(r.missionId==='depot'&&!state.colony.displaced&&r.tokens?.includes('+1 van battery')&&state.colony.battery&&!state.colony.van){
      next=trigger('mission',state.minute<state.colony.batteryDryAt?'Check drying time':'Fit the battery',{id:'install',icon:'tool'});
    }else if(r.missionId==='install'&&state.colony.van&&!state.colony.displaced){
      next=trigger('mission','See ferry trade',{id:'ferry',icon:'wave'});
    }else if(r.missionId==='garden'&&state.colony.garden===1&&!state.colony.displaced){
      next=trigger('mission','View second bed',{id:'garden',icon:'board'});
    }else if(['upkeep','clinic','pantry','garden','resettle'].includes(r.missionId)||m?.delivery){
      next=trigger('ledger','Motel status',{icon:'home'});
    }else if(['north','stays'].includes(r.missionId)&&spare.enabled(state,actor())){
      next=trigger('spare',r.missionId==='north'?'North Road':'Guestbook',{id:r.missionId,icon:'book'});
    }else if(m?.line){
      const slot=state.colony.line.channels[m.channel];
      const complete=m.stage&&r.outcome.endsWith('success');
      next=complete?trigger('postcard','View postcard',{id:m.line,icon:'book'}):
        trigger('line',slot.call===m.line&&slot.branch&&!window.VacancyLine.jobs(m.line).some(job=>state.runs[job.id])?'Compare routes':'Night Line',{id:m.channel,icon:'radio'});
    } else if (r.eventId&&raids().eventById(r.eventId)) {
      next=trigger('raids',r.missionId==='defense'?'See the watch':'See the raid',{id:r.eventId,icon:'shield'});
    } else if (r.missionId==='defense'&&W.broken(state,'depot')) {
      next=trigger('hub-place','Repair depot',{id:'depot',icon:'tool'});
    } else if (r.missionId === 'cistern' && guidance.canGive(state,actor())) {
      const plan=motel.previewDelivery(state,'water');
      const effect=plan?.restored?'reopens water service':plan?.covered?'saves 1 supply tonight':
        plan?.held?'keeps a '+plan.held+' crate in reserve':'adds it to storage';
      next=(plan?'<p class="foot-note">Giving Bob one of your water crates '+esc(effect)+'. You can also keep it.</p>':'')+
        trigger('hub-place','Take water to Town',{id:'water',icon:'wave'});
    } else if (r.missionId==='town'&&r.title==='The passenger list'){
      const choice=state.colony.town.passbooks?.[0];
      next=choice?.reportId===r.id&&choice.choice===state.colony.town.passbook?
        trigger('story','Read the ferryman’s note',{id:'letters/list-'+choice.choice,icon:'book'}):
        trigger('story','See the crossing register',{id:'county',icon:'book'});
    } else if (r.missionId==='town'&&r.outcome==='Decision'){
      const letter=window.VacancyLetters.county(state.colony.town).find(row=>W.decisions[row.id]?.[0]===r.title);
      if(letter)next=trigger('story','Read the reply',{id:'letters/'+letter.id,icon:'book'});
    } else if (r.outcome === 'Overheard' && state.colony.town.leads[r.missionId] > state.minute) {
      next = trigger('mission','Inspect the lead',{id:r.missionId});
    } else if ((r.missionId === 'lead-town-0' && state.colony.town.passbook === 'held') || state.colony.town.decisions[m?.faction] === 'open') {
      next = trigger('hub-place','Decide at the bar',{id:'bar'});
    }
    const me = actor();
    if (me?.condition === 'Ready' && me.points && (me.promotion
        ? me.promotion.reportId===r.id
        : r.tokens?.includes(me.name + ' reached level ' + me.level) && state.survivors.filter(p=>p.name===me.name).length===1)) {
      next = trigger('my-character','Choose upgrade',{icon:'plus'})+next;
    }else if(!next&&r.finds?.some(f=>f.keyNo?f.keyNo===me?.keyNo:f.playerId===currentId)){
      next=trigger('my-character','Open pack',{id:'pack',icon:'bag'});
    }
    if(r.missionId==='town'&&r.title==='The roadside sign'){
      const lit=window.VacancyMap.signStage(state)===3;
      next=trigger('keepsake',lit?'The night it lit up':'See the sign',{id:lit?'lights':'book',icon:'book'});
    }
    if(!next&&r.site&&!state.colony.displaced)next=trigger('raids','County raids',{icon:'map'});
    const slip=r.tokens?.length?'<ul class="token-list report-receipt" aria-label="Shift results">'+r.tokens.map(receipt).join('')+'</ul>':'';
    // Keep a brief camp receipt beside the return. On a long crew manifest
    // or a setback, read the outcome before the itemized details.
    const shortSlip=m?.tier===1&&r.outcome==='Complete'&&r.tokens?.length<=6;
    return {
      kicker:clock(r.minute)+(m?.line||m?.faction?' · '+locationOf(m):''), title:r.title,
      body:scene + legs + window.VacancyFreightUI.receipt(state,r) + (shortSlip?slip:'') +
        '<p class="report-story">' + esc(story) + '</p>' + (r.raidResult?paths().report(r):'') +
        (r.crew?.length ? '<p class="report-crew">' + icon('users') + '<strong>Crew</strong> ' +
          esc(r.crew.map((by,i)=>W.signedBy({by,keyNo:r.crewKeys?.[i]},me)).join(', ')) + '</p>' : '') +
        (shortSlip?'':slip) +
        (r.tokens?.some(token=>token.startsWith('Guestbook · '))&&spare.enabled(state,me)?
          trigger('spare','Read the guestbook',{id:'stays',icon:'book',cls:'btn secondary'}):'') +
        (explanation ? '<details class="report-why"><summary>Why this result?</summary><p>' + esc(explanation) + '</p></details>' : ''),
      foot:(next||trigger('story','Where next?',{id:'now',icon:'book'})) + trigger('nav','All reports',{id:'journal',icon:'journal',cls:'btn secondary'})
    };
  }
  const exitLink = '<a class="btn secondary lodge-exit" href="/dh-games" target="_top" data-vacancy-exit>' + icon('chevron') + 'Exit to DH Games</a>';
  function gameMenu() {
    const p=actor(),bill=E.night(state),now=state.minute;
    const goal=directions().now;
    const balance=state.colony.displaced?'Displaced':!bill.base?'No upkeep':bill.short?
      'Short by '+bill.short:'Upkeep covered';
    const link=(action,id,symbol,name,note)=>'<button type="button" data-action="'+action+'"'+
      (id?attr(id):'')+'>'+fieldArt(symbol)+'<span><strong>'+esc(name)+'</strong><small>'+esc(note)+'</small></span></button>';
    const shortcuts=link('ledger','','town','Motel status',balance)+
      (p&&p.condition!=='Lost'?link('my-character','pack','bag','My pack',(p.salvage||0)+' scrap'):
        link('register','','users','Register','Room keys'))+
      link('clock','','clock','Schedule','Refill '+timeOfDay(E.nextRefill(now,state)))+
      link('guide','','journal','Field guide','How to play');
    const settings=fx.controls()+vista.control();
    return {
      kicker:state.fronts?'Vacancy · Six Fronts':'Vacancy · Spare Keys',title:'Game menu',
      body:'<button type="button" data-action="recommendations" class="menu-goal">'+fieldArt('board')+
        '<span><small>Goals · '+esc(goal.label)+'</small><strong>'+esc(goal.title)+'</strong></span>'+icon('chevron')+'</button>'+
        '<div class="menu-keys">'+shortcuts+'</div>'+
        '<div class="menu-outings">'+yardLink('menu')+lampLink('menu')+'</div>'+cinema.button('menu')+
        folder('settings',sound?.supported()?'Sound & display':'Display','',settings,'tool'),
      foot:'<div class="lodge-destinations">'+trigger('title','Title screen',{icon:'brand',cls:'btn secondary'})+
        exitLink+'</div>'+trigger('close','Resume',{icon:'chevron'})
    };
  }
  function clockDetail() {
    const now=state.minute,refill=E.nextRefill(now,state);
    const due=[['Energy refill',time(refill)+' · In '+duration(refill-now)]];
    return {kicker:'Colony clock',title:'Schedule',body:'<div class="clock-readout '+daylight()+'" role="status">'+fieldArt(daylight()==='night'?'moon':'sun')+'<span class="eyebrow">Day '+day(now)+'</span><h3>'+esc(timeOfDay(now))+'</h3></div>'+
      rows(due)+desk().agenda()+
      (actor()?.condition==='Ready'&&!state.colony.displaced?folder('break','No energy needed','Front desk · Switchboard',
        frontDesk().link()+trigger('patch','Play switchboard',{icon:'radio',cls:'btn secondary'}),'radio'):''),
      foot:trigger('nav','See all crew',{id:'survivors',icon:'users',cls:'btn secondary'})+
        trigger('nav','Open Board',{id:'board',icon:'board'})};
  }
  function fieldGuide(page) {
    const tabs=[['start','Start'],['work','Shifts'],['items','Items'],['town','Town'],['road','County']];
    const section=tabs.some(([id])=>id===page)?page:'start';
    const me=actor(), home=me?.condition==='Ready'&&!state.colony.displaced;
    const pages={
      start:[
        ['home','Why keep the motel open?','Your club lives here. If the storeroom runs short two nights in a row, rooms start flooding. Check Motel status to see what Bob needs before midnight.','ledger','Motel status'],
        ['wave','Where do I begin?','Sign the register, then look for Work the cistern on the Board. One person can do it. Change your job if you like, then sign up. If someone else is already working, try an open camp shift.','nav','See the Board','board'],
        ['crate','Where does my haul go?','Shared supplies go straight to the motel. Scrap is yours. Crates go in your pack if there’s room. Give water crates to Bob in Town under Water.','nav','Go to Town','town'],
        ['clock','Can I leave the game?','Yes. Shifts keep running. Check Schedule for return times and the Journal for results. The clock follows '+(state.calendar?.zone||'club time')+'.','nav','Read the Journal','journal'],
        ['journal','What did I miss?','Read the latest reports in the Journal. Open Archives for North Road and the guestbook, or watch the story from Day 1.','story','The story so far','now'],
        ['users','Who’s free?','Crew shows where everyone is and when they’ll finish. Free means unassigned with at least 1 energy. Tap a name to see their shift and skills.','nav','See the crew','survivors']
      ],
      work:[
        ['clock','When do we leave?','Sign-up is time for others to join. The shift starts after that. Your energy and any shared supplies are held until departure. Withdraw before then to get them back. If too few sign up, everyone gets a refund.','clock','View schedule'],
        ['lightning','How do I get energy back?','At noon and midnight your energy refills and you recover 1 health. A costly crossing can take 1 energy now or from your next refill. Check your pack for provisions if you need energy sooner.','my-character','Check my pack','pack'],
        ['board','Can I save time?','File a Front desk puzzle during a shift to save up to 5 minutes for the crew. You can cut up to a quarter of the work time. Sign-up and raid clocks stay put. Each of your first 12 full cards reveals a page of The red suitcase.','desk','Open Front desk'],
        ['book','How do I level up?','Earn XP on the first camp job or assist you finish after each refill, and on field trips. On the Night Line, only the first miss on each part pays XP, and only with health left. At 6 XP, your energy refills and you choose a permanent quarter point in energy or one skill.','my-character','My survivor'],
        ['users','How do roles affect the odds?','Camp jobs all pay the same on a given shift. On risky jobs, try each role to see your crew’s chances. Add a six-sided die to the crew’s points. Gear, support and local bonuses share a cap of +1. A costly success still gets the job done.'],
        ['bag','What should I pack?','Prepare route notes or quilted lining before signing up. Each lasts one risky trip. A failed check can cost 1 health. At 1 health or less, your checks drop by 1. Even on a failed trip, you can find equipment.','my-character','Open pack','pack'],
        ['plus','What if someone gets stranded?','At the station and spillway, getting the cargo and getting home are separate rolls. Another survivor must finish a rescue within 24 hours. After a loss, take a new key or choose a resident in Housing from the next 6 AM.','nav','Check on the crew','survivors']
      ],
      town:[
        ['crate','What does the motel need?','Bob takes up to one crate of each kind, then uses shared supplies that nobody has pledged. From the second short night in a row, each short night costs 1 shelter. Repair the clinic roof to restore 1. At zero, take Find a new foothold on the Board.','ledger','Check tonight’s bill'],
        ['tool','What should we build?','Fund projects at Bob’s depot with scrap or shared supplies. Upgrades open at the next refill. The last level needs a special part. Buildings, the van and a yard winch can shorten shifts.','hub-place','Open Bob’s depot','depot'],
        ['bag','What can I buy with scrap?','Spend personal scrap at the Trading post. Upgrade it at Bob’s depot to get the hourly cart. Once in 2,000 carts on average, the Keeper’s lantern appears. Only one survivor can buy it.','hub-place','Trading post','trade'],
        ['bolt','What does the switchboard do?','Link the bolt to every socket, then press Connect. Stuck? Choose Fix one tile. You can earn 1 scrap per refill if there’s room. Only Front desk puzzles shorten shifts.',home?'patch':null,'Play switchboard'],
        ['journal','What are requests?','Check which shifts the motel needs today. Successful work counts automatically, even while you’re away.','requests','See requests']
      ],
      road:[
        ['radio','Who’s calling on the Night Line?','Help a caller once to open two routes. The first volunteer holds a route for everyone. Finish either route to earn the caller’s postcard. A failed job helps the next attempt, up to +3.','line','Listen to the calls','0'],
        ['book','Can we try the other ending?','Yes. Each line runs through eight callers, then starts another round in a new order. Look in the Journal to see which endings and postmarks you’ve collected.','album','View postcards','0'],
        ['compass','Where do leads come from?','Ask around at The Ice Machine in Town. Follow a lead before it expires. A clean or exceptional visit earns the motel a favor. Some trips leave a decision for the club back at the bar.','hub-place','Visit The Ice Machine','bar'],
        ['map','What does a raid cost?','Starting a raid costs 1 shared supply and signs you up. Each raider spends 1 energy when the hour ends. Your crew’s points plus one die must meet the target. Lose and notoriety rises by 1.','raids','See county raids'],
        ['crate','Where does a raid haul go?','Solo? The whole load comes home. That goes for a crew, too, if anyone has fewer than '+R.repeatWins+' group raid wins in the last '+R.repeatDays+' days. When stores are high, regular crews share a win with the county. Check the split before joining. Side route bonuses stay here.','raids','Check raid loads'],
        ['compass','Are side routes worth it?','Once pledged, pick a route and solve one encounter puzzle. Cover all three routes with teammates for 2 extra shared supplies on a win. '+(state.north?.yard?'Yard 17 awards records instead. ':'')+'Leaving removes your bonus until you rejoin.'],
        ['shield','Who might attack us?','Failed trips and some costly wins draw attention. Below 4 notoriety, one mark fades each midnight. At 4 a six-hour gate watch opens once any invasion ends. A breach costs stock and may break the depot. Check the watch for exact losses.'],
        ['home','What’s different about Six Fronts?','On Colony, open Explore to visit the yard. It shares the motel’s supplies. Residents eat from a separate food store. A faction at −3 sends three waves. Staff a post before contact to defend offline. Two breaches force everyone to relocate. Personal packs, ranks and discoveries travel with you.','fronts','Visit the yard','info']
      ]
    };
    const chapters=section==='items'?handbook.guide(state,me,{esc,icon,occupation,fieldArt,goodsArt,trigger}):pages[section].map(([symbol,title,copy,action,label,id],i)=>
      '<details class="guide-chapter" data-section="'+section+'-'+i+'"'+(!i?' open':'')+'><summary>'+
      icon(symbol)+esc(title)+icon('chevron')+'</summary><p>'+esc(copy)+'</p>'+
      (action?trigger(action,label,{id,cls:'btn secondary'}):'')+'</details>').join('');
    return {kicker:'Motel office',title:'Field guide',
      tabs:'<div class="motel-tabs guide-tabs" role="group" aria-label="Field guide topics">'+tabs.map(([id,title])=>
        '<button type="button" data-action="guide"'+attr(id)+selection(section===id)+'>'+title+'</button>').join('')+'</div>',
      body:(section==='start'?whereNext():'')+chapters+spare.guide(state,me,{trigger,icon},section),
      foot:trigger('nav','Board',{id:'board',icon:'board'}) + trigger('replay','Replay intro',{cls:'btn secondary'})};
  }
  function drawer(updating) {
    if(!ui.drawer)return '';
    const {kind,id}=ui.drawer;
    const station=ui.drawer.station;
    if(station&&(!ui.walk||ui.walk.room!==station.room)){
      ui.drawer=null;
      return '';
    }
    const compact=station&&!ui.drawer.expandedStation&&!ui.drawer.inspect&&!ui.drawer.crossing;
    let d;
    if(compact&&kind!=='mission'){
      d=counter.panel(state,actor(),ui.drawer,{esc,trigger,icon,fieldArt,goodsArt,avatar,occupation,attr,selection,
        clock,time,duration,phaseText,chargeText,shiftTime,locationOf,missionIcons,unread,missions:missions(),
        pin:routes.pin,priority:actions?.[0]?.next,duty:desk(),front:frontDesk,currentId,directions});
    }else switch(kind) {
      case 'desk':case 'desk-task':case 'desk-receipt':case 'desk-book':
        d=frontDesk().detail(kind,id);break;
      case 'lamp':
        if(!lamp.enabled(state,actor())){ui.drawer=null;return '';}
        return lamp.panel(state,actor(),daylight()==='night',updating,ui.notice,trail.nested());
      case 'spare': d=spare.panel(state,actor(),id,ui.spare,{esc,icon,trigger,time,duration});break;
      case 'patch': d=patch.detail(state,actor(),{trigger,icon,channel:id});break;
      case 'line': d=nightLine().panel(Number(id));break;
      case 'album': d=id==='scenes'?nightLine().scenes():nightLine().album(Number(id));break;
      case 'postcard': d=nightLine().postcard(id);break;
      case 'requests': d=nightLine().requests();break;
      case 'raid-path':case 'raid-task':{
        const event=raids().eventById(id);
        d=event?.trails&&R.member(event,currentId)?paths().detail(event,kind==='raid-task'):raids().detail(id);
        break;
      }
      case 'raids': d=raids().detail(id);break;
      case 'place': d=placeDetail(id); break;
      case 'freight': d=window.VacancyFreightUI.panel(state,actor(),id,{esc});break;
      case 'keepsake': d=window.VacancyAlbum.panel(state,actor(),id,{esc,trigger,icon,clock});break;
      case 'mission': d=missionDetail(mission(id)); break;
      case 'register': d=keyBook().panel(id); break;
      case 'create': d=createDetail(); break;
      case 'character': d=characterDetail(person(id)); break;
      case 'ledger': d=motel.panel(state,actor(),id,{esc,icon,fieldArt,goodsArt,time,duration,rows,shiftTime}); break;
      case 'recommendations': d=clipboard.panel(state,actor(),actions,id,{esc,icon,fieldArt,duration});break;
      case 'story': d=window.VacancyStoryUI.panel(state,id,currentId,{esc,trigger,icon,clock});break;
      case 'guide': d=fieldGuide(id); break;
      case 'game-menu': d=gameMenu(); break;
      case 'clock': d=clockDetail(); break;
      case 'dispatches':
        if(actor())d=returns.panel(state,actor(),id,actions[0],{trigger,esc,clock,day,icon,headline:reportHeadline});
        break;
      case 'report':{
        const slip=reportById(id)||ui.drawer.receipt;
        if(slip)ui.drawer.receipt=slip;
        d=reportDetail(slip);
        if(d&&ui.drawer.digest)d.tabs=trigger('dispatches','Back to catch-up',{id:ui.drawer.digest,icon:'journal',cls:'story-back'});
        break;
      }
    }
    if(!d){ui.drawer=null;return '';}
    if(d.film)return d.film;
    if(compact)return counter.shell(state,ui.drawer,d,{esc,icon,trigger,selection,updating,
      notice:ui.notice,nested:trail.nested(),sound:fx.switchMarkup()});
    if(station&&ui.drawer.expandedStation&&!ui.drawer.inspect&&!ui.drawer.crossing)
      d.tabs=trigger('walk-collapse','Back to '+(rooms.titles[station.room]||'the grounds'),{icon:'chevron',cls:'btn walk-fold'})+(d.tabs||'');
    if(kind==='mission'&&ui.drawer.browse&&!ui.drawer.crossing&&!ui.drawer.inspect)
      d.body=menus.rail(ui.drawer.browse,id,{mission,status,icon,esc})+d.body;
    if(ui.returnPage&&kind==='story'&&id?.startsWith('letters/')){
      d.foot=trigger('story','Back to story log',{id:ui.returnPage.id,icon:'book',cls:'btn secondary story-back'});
    }else if(ui.returnPage&&['report','postcard'].includes(kind)){
      d.tabs=trigger('story','Back to story log',{id:ui.returnPage.id,icon:'book',cls:'story-back'})+(d.tabs||'');
    }
    // The header names the place Back will actually reopen. A local register
    // page takes priority over the drawer that led to the register.
    const register=kind==='spare'&&ui.spare?.page!=='home';
    const ownReturn=d.inlineReturn||ui.drawer.digest||ui.returnPage&&['report','postcard','story'].includes(kind);
    const backTitle=trail.title();
    const back=register&&!d.inlineReturn?trigger('skGo','‹ '+d.title,{id:'home',cls:'trail-back menu-return',label:'Back to '+d.title}):
      trail.nested()&&!ownReturn?trigger('panel-back','‹ '+(backTitle||'Back'),
        {cls:'trail-back',label:backTitle?'Back to '+backTitle:'Back'}):'';
    return '<div class="scrim' + (updating ? ' updating' : '') + '"><section class="drawer" data-panel="' + esc(kind) + '" data-item="' + esc(id) + '" role="dialog" aria-modal="true" aria-labelledby="drawer-title"><header class="drawer-head"><div>'+back+'<p class="eyebrow">'+esc(d.kicker)+'</p><h2 id="drawer-title" tabindex="-1">'+esc(d.title)+'</h2></div>'+
      (kind==='create'?'':fx.switchMarkup())+trigger('close','',{label:'Close panel',icon:'close',cls:'drawer-close'})+'</header>'+(d.tabs||'')+'<div class="drawer-body">'+d.body+'</div><footer class="drawer-foot">'+(ui.notice?'<p class="notice" role="alert">'+esc(ui.notice)+'</p>':'')+(d.foot||'')+(kind==='create'?fx.switchMarkup():'')+'</footer></section></div>';
  }
  // Reserve the actual ticket height, including wrapped copy and any notices.
  function reserveTicket(box){
    if(!box?.isConnected)return;
    const layout=box.closest('.map-layout');
    const height=Math.ceil(box.getBoundingClientRect().height)+'px';
    if(!layout||layout.style.getPropertyValue('--ticket-height')===height)return;
    layout.style.setProperty('--ticket-height',height);
    layout.querySelector('.map-canvas')?.dispatchEvent(new Event('vacancy-pins'));
  }
  const instruments=typeof ResizeObserver==='function'&&new ResizeObserver(([entry])=>reserveTicket(entry.target));
  function sizeShell(){
    vista?.position(root);
    const shell=root.querySelector('.game-shell');
    if(shell)shell.classList.toggle('large-type',parseFloat(getComputedStyle(document.documentElement).fontSize)>20);
    // Reflow at rotation as well as when the copy changes. A delayed observer
    // can otherwise leave a landscape reservation on a portrait map in Safari.
    reserveTicket(shell?.querySelector('.map-layout .operations'));
  }
  window.addEventListener('resize',sizeShell);
  if(typeof ResizeObserver==='function'){
    const measure=document.createElement('span');
    measure.style.cssText='position:absolute;top:0;left:0;visibility:hidden;pointer-events:none;width:1rem;height:1rem';
    document.body.append(measure);
    new ResizeObserver(sizeShell).observe(measure);
  }
  function render() {
    if(!state||accessLost||yard?.active()||cinema.active())return;
    // show(), navigate() and arrival finish restoring focus in this same turn.
    queueMicrotask(moments.refresh);
    const prev=root.ownerDocument.activeElement;
    const oldDrawer=root.querySelector('.drawer');
    const previousPanel=oldDrawer?.dataset.panel;
    if(previousPanel==='lamp'&&oldDrawer.dataset.page==='row')lamp.capture(oldDrawer);
    const samePanel=oldDrawer?.dataset.panel===ui.drawer?.kind && oldDrawer?.dataset.item===(ui.drawer?.id||'') &&
      oldDrawer?.classList.contains('walk-sheet')===!!(ui.drawer?.station&&!ui.drawer.expandedStation&&!ui.drawer.inspect&&!ui.drawer.crossing);
    const drawerScroll = samePanel ? oldDrawer.scrollTop : 0;
    const sc=samePanel?root.querySelector('.drawer-body').scrollTop:0;
    const savedInput = prev?.matches('input,select') && prev.id ? {id:prev.id,start:prev.selectionStart,end:prev.selectionEnd} : null;
    const lastButton = prev?.matches('button[data-action],button[data-sound]') ? prev : null;
    const notes=samePanel?trail.remember(oldDrawer.querySelector('.drawer-body')):null;
    const reviewingFreight=samePanel&&prev?.closest('.cargo-order,.cargo-pause');
    const readingFolder=(samePanel||!ui.drawer)&&prev?.matches('.vac-fold>summary,.shift-fold>summary')?prev.parentElement.dataset.project:null;
    const expanded=[...root.querySelectorAll('details[data-project][open]')].map(el=>el.dataset.project);
    const scroll=root.querySelector('.operations')?.scrollTop||0;
    const lastView=root.querySelector('.game-shell')?.dataset.view;
    const lastLayer=root.querySelector('.map-stage')?.classList.contains('regional');
    unread=returns.pending(state,actor()).filter(r=>actor()?.reportRead||r.id!==readLast());
    actions=['map','board','journal'].includes(ui.view)||['recommendations','dispatches','guide','game-menu'].includes(ui.drawer?.kind)
      ?window.VacancyRecommendations.list(state,actor()):undefined;
    const view=ui.view==='map'?mapView():ui.view==='town'?window.VacancyHub.view(state,currentId,ui.building,{esc,trigger,icon,fieldArt,goodsArt,missionRow,clock,rows,registerLink,lampLink,yardLink,folder,delivery:ui.delivery}):ui.view==='board'?boardView():ui.view==='survivors'?desk().roster(ui.crewFilter,ui.compact,staffDirectory()):journalView();
    if(ui.walk&&(ui.view!=='map'||ui.region||streetPlace||state.colony.displaced))ui.walk=null;
    if(ui.drawer||ui.view!=='map'||ui.region||streetPlace||ui.walk?.room||ui.look||state.colony.displaced)ui.passage=null;
    // A different tab or file in the same drawer shouldn't fly in from
    // outside the screen. Preserve the panel, turn only the page.
    const overlay=drawer(!!previousPanel&&previousPanel===ui.drawer?.kind);
    trail.sync();
    root.innerHTML='<div class="game-shell" data-view="'+ui.view+'"'+(ui.drawer?' inert':'')+'>'+header()+nav()+'<main class="main-view">'+view+'</main></div>'+overlay+(ui.toast?'<div role="status" class="toast">'+esc(ui.toast)+'</div>':'');
    sizeShell();
    if(instruments){
      instruments.disconnect();
      const ops=root.querySelector('.game-shell[data-view=map] .operations');
      if(ops)instruments.observe(ops);
    }
    if(ui.drawer?.kind==='lamp')lamp.attach(root.querySelector('.lr-panel'));
    const walker=ui.walk&&actor()?.condition==='Ready'&&!desk().entry(actor()).job?actor():null;
    street?.attach(root,state,daylight(),!!ui.drawer,ui,unread.length,walker,currentId,finishJourney);
    if(state.colony.displaced)ui.returnWalk=null;
    if(ui.returnWalk&&!ui.look&&!ui.drawer){
      const frame=root.querySelector('.world-room');
      const back=trigger('walk-return',rooms.titles[ui.returnWalk.room]||'Motel grounds',{icon:'chevron',cls:'walk-return'});
      frame?.insertAdjacentHTML('beforeend',back);
    }
    const scene = ui.drawer?.kind === 'report' ? 'away'
      : ui.view==='town' || ui.drawer?.kind==='create' ? 'town'
      : ui.view==='map' && ui.region ? 'away'
      : daylight()==='night' ? 'night':'day';
    fx.frame(scene);
    menus.arrive(lastView,previousPanel);
    if(lastView!==ui.view){
      root.querySelector('.main-view').classList.add('enter-view');
      root.querySelector('.nav-item.active')?.classList.add('arriving');
    }
    else if (ui.view==='map' && lastLayer!==ui.region) root.querySelector('.map-stage').classList.add('enter-view');
    document.body.classList.toggle('drawer-open',Boolean(ui.drawer));
    if(!actor()?.reportRead&&ui.drawer?.kind==='report'&&state.reports[0]?.id===ui.drawer.id){
      try{localStorage.setItem(lastKey,ui.drawer.id);}catch{ /* Read markers are optional. */ }
    }
    for(const el of root.querySelectorAll('details[data-project]'))if(expanded.includes(el.dataset.project))el.open=true;
    if(notes&&ui.drawer)trail.restore(root.querySelector('.drawer-body'),notes);
    const ops=root.querySelector('.operations');
    if(ops)ops.scrollTop=scroll;
    window.MotelReturns.attach(root);
    const panel=root.querySelector('.drawer-body');
    if(panel) {
      panel.scrollTop=sc;
      if (samePanel) panel.parentElement.scrollTop=drawerScroll;
    }
    if(readingFolder){
      [...root.querySelectorAll('details[data-project]')].find(el=>el.dataset.project===readingFolder)?.querySelector('summary')?.focus({preventScroll:true});
    } else if (panel && reviewingFreight) {
      // A changed quote closes the old order. Focus its new summary or the
      // reason for the pause, never a new confirmation the reader hasn't seen.
      const order=panel.querySelector('.cargo-order,.cargo-pause');
      const unchanged=order?.dataset.project===reviewingFreight.dataset.project;
      const target=lastButton&&unchanged&&order?.open?order.querySelector('button'):order?.querySelector('summary');
      (target||order)?.focus({preventScroll:unchanged});
    } else if (savedInput && samePanel) {
      const el = document.getElementById(savedInput.id)||root.querySelector('.walk-sheet input[type=radio]:checked')||root.querySelector('.walk-sheet #drawer-title');
      if (el) {
        el.focus({preventScroll:true});
        if (el.type === 'text') el.setSelectionRange(savedInput.start,savedInput.end);
      }
    } else if (panel && !samePanel) {
      document.getElementById('drawer-title')?.focus({preventScroll:true});
    } else if (lastButton) {
      const scope = panel ? root.querySelector('.drawer') : root;
      const match = [...scope.querySelectorAll('button[data-action]:not(:disabled),button[data-sound]:not(:disabled)')].find(el =>
        ['action','id','target','sound'].every(k => el.dataset[k] === lastButton.dataset[k]));
      if(match) match.focus({preventScroll:true});
      else if(panel) (scope.querySelector('.drawer-foot button:not(:disabled)') || scope.querySelector('.drawer-close'))?.focus({preventScroll:true});
    }
  }
  const trail=window.VacancyTrail({root,ui,render,close:closeDrawer,reading:receiptClosed,
    locked:()=>ui.busy||moments.active()||accessLost});
  function show(kind,id,browse,station,replace=false) {
    const deskStation=kind.startsWith('desk-')&&(ui.drawer?.kind==='desk'?ui.drawer.station:ui.drawer?.deskStation);
    if(!replace)trail.before(kind,id);
    receiptClosed();
    const digest=ui.drawer?.kind==='dispatches'?ui.drawer.id:null;
    if(ui.drawer?.kind==='story'&&(['report','postcard'].includes(kind)||(kind==='story'&&id?.startsWith('letters/')))){
      ui.returnPage={id:ui.drawer.id,scroll:root.querySelector('.drawer-body')?.scrollTop||0,
        expanded:[...root.querySelectorAll('.story-page[open]')].map(el=>el.dataset.project)};
    }else ui.returnPage=null;
    if(!ui.drawer) {
      const t=document.activeElement;
      latestTrigger=t?.dataset.action?{action:t.dataset.action,id:t.dataset.id}:null;
    }
    ui.drawer={kind,id};ui.notice='';ui.role='';ui.toast='';
    if(deskStation)ui.drawer.deskStation=deskStation;
    if(station)ui.drawer.station=station;
    if(browse)ui.drawer.browse=browse;
    if(kind==='report'&&!ui.returnPage){
      if(digest)ui.drawer.digest=digest;
      if(unread.some(r=>r.id===id))ui.drawer.delivered=id;
    }
    render();
    const body=root.querySelector('.drawer-body');
    if(body){body.scrollTop=0;if(kind==='spare'||kind==='keepsake')body.parentElement.scrollTop=0;}
    document.getElementById('drawer-title')?.focus({preventScroll:true});
  }
  function closeDrawer() {
    receiptClosed();
    sound?.play('close');
    ui.drawer=null;ui.draft=null;ui.pendingMission='';ui.replacing='';ui.notice='';render();
    if(latestTrigger){
      const candidates=[...root.querySelectorAll('.walk-cue button,.walk-jobs,.walk-spot:not(.in-reach)'),...root.querySelectorAll('[data-action]')];
      const matches=candidates.filter(el=>el.dataset.action===latestTrigger.action&&el.dataset.id===latestTrigger.id);
      let source=matches.find(el=>!el.closest('details:not([open])'));
      // An invitation on the title screen has no open directory to return to.
      if(!source&&latestTrigger.fromTitle&&matches[0]?.closest('.vac-fold')){
        source=matches[0];
        source.closest('.vac-fold').open=true;
        source.scrollIntoView?.({block:'nearest',behavior:'instant'});
      }
      (source||root.querySelector('.journal-index [aria-pressed=true]')||root.querySelector('.game-nav [aria-current]'))?.focus({preventScroll:true});
    }
    latestTrigger=null;
  }
  function lookAround(id){
    if(!street)return;
    const previous=streetPlace;
    streetPlace=street.move(streetPlace,id);
    ui.region=street.county.includes(streetPlace||previous);
    navigate('map',true);
    const paging=id==='prev'||id==='next';
    const focus=!streetPlace?(ui.region?'[data-action=map-layer][data-id="1"]':'.street-open'):paging?'[data-action=street][data-id="'+id+'"]':'.street-controls [data-action=place]';
    root.querySelector(focus)?.focus({preventScroll:true});
  }
  function navigate(id,keepStreet=false,fromRail=false) {
    const position=menus.bookmark(ui.view,id,fromRail&&!ui.drawer);
    if(ui.view!=='town'||id!=='town'||ui.walk)
      ui.returnWalk=ui.walk&&id!=='map'&&(ui.walk.room||id==='town')?ui.walk:null;
    ui.walk=null;
    ui.look=false;
    if(!keepStreet)streetPlace='';
    receiptClosed();
    ui.drawer=null;ui.pendingMission='';ui.notice='';ui.draft=null;ui.view=id;ui.toast='';ui.delivery=null;
    if(!fromRail&&id==='survivors')ui.crewFilter='all';
    if(!fromRail&&id==='journal')ui.journalFilter='all';
    render();
    menus.restore(position);
  }
  function openCreation(pending='', replacement='') {
    ui.replacing=replacement;
    if(actor()&&!replacement){show('character',actor().id);return;}
    const {offer}=keyBook();
    if(offer.full||offer.saved){show('register');return;}
    ui.draft={name:'',background:E.BACKGROUNDS[0].id,strength:''};ui.pendingMission=pending;show('create');
  }
  async function mutate(action,after) {
    if(ui.busy)return;
    ui.busy=true;ui.notice='';const before=state;const turn=++busySequence;
    root.setAttribute('aria-busy','true');
    try {
      const result=await store.act(action);
      if (turn!==busySequence || accessLost) return;
      state=result;
      // The pack may have been opened to restore energy for a specific job.
      // Back reconstructs that job from the fresh save, never an old quote.
      if(action.type!=='item'||trail.parent()?.kind!=='mission')trail.clear();
    } catch(error) {
      if (accessLost) return;
      const msg=error?.message||'The action could not be saved.';
      if (ui.drawer) ui.notice=msg; else toast(msg);
      sound?.play('error');
      render();
      return;
    } finally {
      ui.busy=false;
      root.removeAttribute('aria-busy');
    }
    moments.settled(action,before,state,currentId);
    if (after) after(before);
    if(action.type==='leave'&&ui.drawer?.kind==='mission'&&!state.runs[action.missionId]?.crew.some(c=>c.playerId===currentId)){
      toast('Withdrawn · '+chargeText(actor())+' energy available');
    }
    deliverResult(before);
    const changedShift=ui.drawer?.kind==='mission'&&['join','assist','leave'].includes(action.type);
    if(changedShift)delete ui.drawer.inspect;
    render();
    if(changedShift){
      const body=root.querySelector('.drawer-body');
      if(body)body.scrollTop=body.parentElement.scrollTop=0;
      document.getElementById('drawer-title')?.focus({preventScroll:true});
    }
    fx.settled(action,before,state,currentId);
  }
  function openBook(id) {
    if(!spare.valid(id)||!spare.enabled(state,actor()))return;
    ui.spare=spare.open(id,store.roomId);
    show('spare',id);
  }
  function finishJourney(reel,skip=true){
    const panel=ui.drawer;
    if(!reel?.wide||panel?.reel!==reel)return;
    reel.wide=false;
    if(skip){
      reel.seconds=reel.length;
      reel.paused=false;
      if(panel.kind==='mission'&&street.print(state,street.siteFor(mission(panel.id))))panel.inspect=true;
    }
    render();
    const body=root.querySelector('.drawer-body');
    body.scrollTop=reel.scroll||0;
    body.parentElement.scrollTop=reel.outer||0;
    root.querySelector(panel.inspect?'.inspect-site':'.travel-wide')?.focus({preventScroll:true});
  }
  async function dispatch(button) {
    if(ui.busy||moments.active())return;
    const a=button.dataset.action,id=button.dataset.id;
    if(ui.walk&&!ui.drawer&&button.matches('.walk-spot,.walk-jobs,.walk-neighbor,.walk-enter[data-counter]')){
      const station={room:ui.walk.room,slot:Number(button.dataset.spot??button.dataset.counter??-1),
        contact:button.dataset.contact};
      const kind=counter.kindFor(a);
      show(kind,id,undefined,station);
      fx.choice('walk-switch');
      return;
    }
    if(a.startsWith('lamp-')){
      if(a==='lamp-open'){
        if(lamp.open(state,actor(),id)){show('lamp');sound?.play('skKey');}
        return;
      }
      if(ui.drawer?.kind!=='lamp')return;
      if(a==='lamp-pan'){lamp.pan(root.querySelector('.lr-panel'),id);return;}
      const panel=root.querySelector('.lr-panel');
      const page=panel.dataset.page;
      ui.notice='';
      const intent=lamp.choose(state,actor(),a.slice(5),id);
      if(intent==='close'){closeDrawer();return;}
      if(intent==='parent'){trail.back();return;}
      if(intent)await mutate(intent,()=>lamp.settled(state,actor(),intent.op));
      else {
        if(['lamp-pin','lamp-slot','lamp-pick','lamp-face'].includes(a)){
          lamp.preview(panel,state,actor(),daylight()==='night',button);
        }else render();
        sound?.play(['lamp-back','lamp-row'].includes(a)?'page':'select');
      }
      const next=root.querySelector('.lr-panel');
      if(next&&(next.dataset.page!==page||['lamp-review','lamp-fire','lamp-back','lamp-close'].includes(a))){
        next.scrollTop=next.querySelector('.drawer-body').scrollTop=0;
        next.querySelector('#drawer-title').focus({preventScroll:true});
      }
      return;
    }
    switch(a) {
      case 'walk-review':case 'walk-shelf':case 'walk-confirm':{
        const panel=ui.drawer,orders=window.VacancyWalkOrder;
        if(panel?.kind!=='walk-service'||!panel.station||!button.closest('.walk-sheet'))return;
        if(a==='walk-review'){
          const key=root.querySelector('.walk-service input:checked')?.value;
          const slip=orders.offer(state,actor(),panel.id,key);
          if(!slip||slip.blocked)return;
          panel.order=slip;
          panel.pick=key;
        }else if(a==='walk-shelf'){
          delete panel.order;
          delete panel.receipt;
        }else{
          if(!orders.valid(state,actor(),panel)){render();return;}
          const order=panel.order;
          await mutate({type:'hub',playerId:currentId,verb:order.verb,target:order.target},before=>{
            delete panel.order;
            panel.receipt=orders.result(state,actor(),order,before);
          });
          if(ui.notice||ui.drawer!==panel)return;
        }
        if(a!=='walk-confirm'){ui.notice='';render();}
        const sheet=root.querySelector('.walk-sheet');
        if(sheet){
          sheet.querySelector('.drawer-body').scrollTop=0;
          (sheet.querySelector('input:checked')||sheet.querySelector('#drawer-title')).focus({preventScroll:true});
        }
        break;
      }
      case 'walk-page':{
        const panel=ui.drawer,step=Number(id);
        if(!panel?.station||!button.closest('.walk-pager')||Math.abs(step)!==1)return;
        panel.page=Math.max(0,(panel.page||0)+step);
        render();
        const body=root.querySelector('.walk-sheet .drawer-body');
        if(body)body.scrollTop=0;
        root.querySelector('.walk-sheet #drawer-title')?.focus({preventScroll:true});
        break;
      }
      case 'walk-switch':{
        if(!ui.walk?.room||!ui.drawer?.station||!button.closest('.walk-switch'))return;
        const item=rooms.actions(ui.walk.room,state)[Number(id)];
        if(!item||button.getAttribute('aria-pressed')==='true')return;
        trail.clear();
        const kind=counter.kindFor(item.action);
        show(kind,item.id,undefined,{room:ui.walk.room,slot:Number(id)},true);
        break;
      }
      case 'walk-details':case 'walk-collapse':{
        if(!ui.drawer?.station)return;
        if(a==='walk-details'&&ui.drawer.kind==='spare')ui.spare=spare.open(ui.drawer.id,store.roomId);
        ui.drawer.expandedStation=a==='walk-details';
        ui.notice='';
        render();
        break;
      }
      case 'skTab':case 'spare': openBook(id);break;
      case 'road-page':{
        if(!spare.enabled(state,actor()))return;
        ui.spare=spare.turn('north',id,store.roomId,state,actor());
        show('spare','north');
        break;
      }
      case 'skGo':{
        if(ui.drawer?.kind!=='spare')return;
        ui.spare=spare.turn(ui.drawer.id,id,store.roomId,state,actor());
        show('spare',ui.drawer.id);
        break;
      }
      case 'skAct':{
        if(ui.drawer?.kind!=='spare'||!spare.valid(ui.drawer.id)||!actor())return;
        const type=ui.drawer.id, op=button.dataset.op, target=id||'';
        let saved=false;
        await mutate({type,playerId:currentId,op,target},()=>{
          ui.spare=spare.after(type,op,target);
          saved=true;
        });
        if(saved&&ui.drawer?.kind==='spare'){
          const body=root.querySelector('.drawer-body');
          if(body){body.scrollTop=0;body.parentElement.scrollTop=0;}
          document.getElementById('drawer-title')?.focus({preventScroll:true});
        }
        return;
      }
      case 'title': case 'replay':
        closeDrawer();
        updateArrival();
        if(a==='title')arrival.title();else arrival.replay();
        fx.frame('arrival');
        return;
      case 'home': ui.region=false;navigate('map');break;
      case 'nav': if(['map','town','board','survivors','journal'].includes(id))navigate(id,false,!!button.closest('.game-nav'));break;
      case 'sign-project':{
        ui.building='depot';
        navigate('town');
        const section=root.querySelector('details[data-project="road-sign"]');
        if(section){
          section.open=true;
          section.querySelector('summary')?.focus({preventScroll:true});
          section.scrollIntoView?.({block:'center'});
        }
        break;
      }
      case 'film':openFilm();break;
      case 'fronts':openYard(id);break;
      case 'hub-place':{
        const pick=button.dataset.crate||button.closest('.walk-sheet')?.querySelector('.walk-service input:checked')?.value;
        const directory=button.closest('.fold-town');
        if(directory)directory.open=false;
        ui.building=id;
        navigate('town');
        if(directory)root.querySelector('.fold-town>summary')?.focus({preventScroll:true});
        if(pick)window.VacancyWalkService.locate(root,id,pick);
        else if(id==='trade')window.VacancyHub.revealCart(root,button);
        break;
      }
      case 'hub-command':
        if(!actor()){openCreation();return;}
        await mutate({type:'hub',playerId:currentId,verb:id,target:button.dataset.target||'',
          ...(button.dataset.projectKey?{project:button.dataset.projectKey}:{}),
          ...(button.dataset.budget?{budget:button.dataset.budget}:{})},before=>{
          ui.delivery=null;
          if(id==='give'){
            const key=button.dataset.target;
            const restored=before.colony.town.short.includes(key) && !state.colony.town.short.includes(key);
            ui.delivery={key,restored,covered:E.night(state).due<E.night(before).due};
          } else if(id==='roadSign'||id==='freight'){
            const r=state.reports.find(v=>v.missionId==='town'&&v.title===(id==='freight'?'County freight':'The roadside sign')&&
              !before.reports.some(old=>old.id===v.id));
            if(r)ui.drawer={kind:'report',id:r.id};
          } else if(id==='listen'||id==='decision'){
            const title=W.decisions[button.dataset.target?.split('/')[0]]?.[0];
            const r=state.reports.find(v=>!before.reports.some(old=>old.id===v.id)&&
              (id==='listen'?v.outcome==='Overheard':v.missionId==='town'&&v.outcome==='Decision'&&v.title===title));
            if(r)ui.drawer={kind:'report',id:r.id};
          }
          else if(id!=='buy')toast(state.colony.town.ledger[0]?.text||'Town ledger updated.');
        });
        break;
      case 'takeover':
        await mutate({type:'createSurvivor',playerId:currentId,residentId:id},()=>navigate('map'));
        break;
      case 'desk':
        if(ui.drawer?.deskStation)trail.clear();
        show(a,undefined,undefined,ui.drawer?.deskStation);
        break;
      case 'desk-book':show(a);break;
      case 'desk-open':show('desk-task',id);break;
      case 'desk-play':case 'desk-undo':case 'desk-hint':case 'desk-reset':
        ui.notice='';frontDesk().edit(ui.drawer.id,button);return;
      case 'desk-submit':{
        const task=frontDesk().submission(ui.drawer.id,id);
        if(task)await mutate(task,()=>{
          if(window.VacancyDesk.open(state,actor()))show('desk-receipt');
          else closeDrawer();
          sound?.play('reward');
        });
        break;
      }
      case 'patch':show('patch',ui.drawer?.kind==='line'?ui.drawer.id:undefined);break;
      case 'patch-turn':case 'patch-reset':case 'patch-hint':ui.notice='';patch.edit(state,actor(),button);return;
      case 'patch-submit':{
        if(!actor()||String(actor().patch?.solved||0)!==id)return;
        const target=patch.submission(state,actor());
        await mutate({type:'patch',playerId:currentId,target},before=>{
          const old=before.survivors.find(p=>p.id===currentId);
          patch.clear(before,old);
          sound?.play('reward');
        });
        break;
      }
      case 'line':case 'album':case 'requests':case 'postcard':show(a,id);break;
      case 'request-board':ui.boardTier=id==='camp'?1:id==='field'?2:0;navigate('board');break;
      case 'raids':ui.raidPick=null;show('raids',id);break;
      case 'raid-back':show('raids',id);break;
      case 'raid-open':show('raid-path',id);break;
      case 'raid-explore':{
        const target=ui.drawer.id;
        await mutate({type:'raid',verb:'explore',target,route:id,playerId:currentId},()=>show('raid-path',target));
        break;
      }
      case 'raid-choice':
        ui.raidChoice=Number(id);
        show('raid-task',ui.drawer.id);
        break;
      case 'raid-puzzle':case 'raid-submit':{
        const target=ui.drawer.id,event=raids().eventById(target);
        const game=event&&actor()&&paths().task(event);
        if(!game)break;
        if(a==='raid-puzzle'){
          game.edit(button);
          ui.notice='';
          const cue={cargo:'crate',relay:'relay',signal:'tick'}[game.kind];
          sound?.play(game.answer()?'checkin':id==='hint'?'radio':cue);
          return;
        }
        const answer=game.answer();
        if(answer)await mutate({type:'raid',verb:'solve',target,playerId:currentId,
          route:String(game.trip.route),choice:String(game.choice),answer},()=>{
            game.clear();
            show('raid-path',target);
          });
        break;
      }
      case 'raid-start':
        await mutate({type:'raid',verb:'launch',target:id,playerId:currentId,booking:button.dataset.booking},()=>{
          const event=state.colony.town.raid;
          if(event)show('raids',event.id);
        });break;
      case 'raid-stat':case 'raid-gear':case 'raid-support':case 'raid-favor':
        raids().toggle(a.slice(5),id);ui.notice='';render();break;
      case 'raid-pledge':case 'raid-withdraw':{
        const panel=raids(),event=panel.eventById(id);
        if(!event||!actor())return;
        const pledge=a==='raid-pledge';
        const terms=pledge?{...panel.selection(event),booking:button.dataset.booking}:{};
        await mutate({type:'raid',verb:pledge?'pledge':'withdraw',target:id,playerId:currentId,...terms},()=>{
          ui.raidPick=null;
          toast(pledge?'Pledge saved':'Pledge withdrawn');
        });break;
      }
      case 'walk-door':case 'walk-out':case 'walk-return':{
        if(state.colony.displaced)return;
        const next=a==='walk-door'?rooms.enter(ui.walk,id):a==='walk-out'?ui.walk?.outside:ui.returnWalk;
        if(!next)return;
        receiptClosed();
        ui.view='map';ui.walk=next;ui.region=false;
        ui.look=false;ui.drawer=ui.returnWalk=null;streetPlace='';
        ui.notice=ui.pendingMission=ui.toast='';
        render();
        window.scrollTo(0,0);
        root.querySelector('.walk-stage')?.focus({preventScroll:true});
        break;
      }
      case 'walk':{
        if(ui.drawer||ui.view!=='map'||ui.region||streetPlace||state.colony.displaced)return;
        ui.walk=ui.walk?null:walk.start();
        render();
        window.scrollTo(0,0);
        root.querySelector(ui.walk?'.walk-stage':'.walk-open')?.focus({preventScroll:true});
        break;
      }
      case 'world-mode':
        ui.walk=null;
        vista.toggle();ui.look=false;render();
        root.querySelector('[data-action=world-mode]')?.focus({preventScroll:true});
        break;
      case 'world-step':
      case 'world-look':{
        const travel=a==='world-step';
        ui.look=travel?vista.step(ui.look,id):ui.look?'':vista.destination(state,ui);
        render();
        if(ui.look)window.scrollTo(0,0);
        root.querySelector(travel?'.world-travel [data-id="'+id+'"]':'.world-look')?.focus({preventScroll:true});
        break;
      }
      case 'street': lookAround(id);break;
      case 'map-layer': streetPlace='';ui.region=id==='1';render();break;
      case 'tier': ui.tier=Number(id);render();break;
      case 'crew-layout':
        ui.compact=!ui.compact;
        try { localStorage.setItem(layoutKey,ui.compact?'list':'cards'); } catch { /* Use this layout for the session. */ }
        render();break;
      case 'crew-filter': ui.crewFilter=id;render();break;
      case 'to-reports':{
        const index=root.querySelector('.journal-log');
        index?.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
        index?.scrollIntoView?.({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
        break;
      }
      case 'journal-filter':{
        if(ui.view!=='journal'||ui.drawer||button.getAttribute('aria-pressed')==='true')return;
        // Leave the Records room, scroll position and focused divider intact.
        const stack=root.querySelector('#journal-stack');
        if(!stack)return;
        ui.journalFilter=id;
        for(const tab of root.querySelectorAll('.journal-index button'))tab.setAttribute('aria-pressed',String(tab===button));
        stack.innerHTML=journalView(true);
        break;
      }
      case 'board-tier': ui.boardTier=Number(id);render();break;
      case 'report':
        show(a,id);
        if(state.reports.some(r=>r.id===id&&r.raidResult)){sound?.play('tumble');return;}
        break;
      case 'freight':case 'keepsake':case 'place':show(a,id);break;
      case 'mission':{
        const browse=button.closest('.board-panel,.board-preview')?menus.shifts():null;
        const station=button.closest('.walk-sheet')?ui.drawer?.station:null;
        show(a,id,browse,station);
        break;
      }
      case 'flip-shift':{
        const panel=ui.drawer;
        if(panel?.kind!=='mission'||!panel.browse||panel.crossing||panel.inspect)return;
        const next=menus.adjacent(panel.browse,panel.id,Number(id));
        if(!next||!menus.shifts().includes(next))return;
        show('mission',next,panel.browse);
        break;
      }
      case 'character':ui.packAdded='';ui.packOpen=false;ui.find='';show(a,id,undefined,button.closest('.walk-sheet')?ui.drawer?.station:null);break;
      case 'crew-tab':ui.packAdded='';ui.packOpen=id==='pack';ui.notice='';render();break;
      case 'inspect-find':ui.packAdded='';ui.find=id;ui.notice='';render();revealFind('.find-label');break;
      case 'item':{
        if(ui.drawer?.kind!=='character'||ui.drawer.id!==currentId||!actor())return;
        await mutate({type:'item',playerId:currentId,target:id},before=>{
          ui.packAdded='';
          const item=L.items[id];
          const previous=before.survivors.find(row=>row.id===currentId);
          const current=actor();
          const gain=item.kind==='energy'?Math.min(item.energy,previous.maxEnergy-previous.energy):Math.min(2,L.healthCap-previous.health);
          const result=item.kind==='buff'?'Ready for the next risky trip':item.kind==='fixture'?'Installed for the motel':
            item.kind==='energy'?'+'+Pack.amount(gain)+' energy · '+chargeText(current):'+'+gain+' health · '+current.health+'/'+L.healthCap;
          toast(item.name+' · '+result);
        });break;
      }
      case 'recommendations':show(a,'all');break;
      case 'dispatches':show('dispatches',id);break;
      case 'staff-slips':
        if(!actor()?.staff?.reports?.length||!spare.enabled(state,actor()))return;
        ui.spare=spare.turn('staff','slips',store.roomId,state,actor());
        show('spare','staff');
        break;
      case 'read-reports':
        await mutate({type:'readReports',playerId:currentId,reportId:id},()=>closeDrawer());
        break;
      case 'action-filter':
        show('recommendations',id);
        root.querySelector('.action-tabs [aria-pressed=true]')?.focus({preventScroll:true});
        break;
      case 'ledger':{
        const tab=['stores','town'].includes(id)?id:'tonight';
        const switching=ui.drawer?.kind==='ledger';
        show('ledger',tab);
        if(switching)root.querySelector('.motel-tabs [aria-pressed=true]')?.focus({preventScroll:true});
        break;
      }
      case 'story':{
        const returning=button.classList.contains('story-back')&&ui.returnPage;
        const from=ui.drawer;
        show(a,id||'now');
        if(returning){
          const panel=root.querySelector('.drawer-body');
          for(const entry of panel.querySelectorAll('.story-page'))entry.open=returning.expanded.includes(entry.dataset.project);
          panel.scrollTop=returning.scroll;
          [...panel.querySelectorAll('button')].find(b=>b.dataset.action===from.kind&&b.dataset.id===from.id)?.focus({preventScroll:true});
        }else if(button.closest('.story-tabs'))root.querySelector('.story-tabs [aria-pressed=true]')?.focus({preventScroll:true});
        break;
      }
      case 'game-menu':case 'clock':show(a);break;
      case 'guide':{
        const switching=ui.drawer?.kind==='guide';
        show('guide',id||'start');
        if(switching)root.querySelector('.guide-tabs [aria-pressed=true]')?.focus({preventScroll:true});
        break;
      }
      case 'my-character':{
        if(id==='training'&&actor()){openTraining();break;}
        const item=id?.startsWith('pack:')?id.slice(5):'';
        if(id==='pack'||item){
          const receipt=ui.drawer?.kind==='walk-service'&&ui.drawer.id==='trade'&&ui.drawer.receipt;
          openPack(item,receipt?.key===item);
        }else{
          ui.find=ui.packAdded='';ui.packOpen=false;
          if(actor())show('character',currentId);else openCreation();
        }
        break;
      }
      case 'register':show('register',id);break;
      case 'leave-key':case 'pick-key':
        await mutate({type:'roomKey',op:a==='leave-key'?'leave':'return',playerId:currentId,key:id},()=>{
          navigate('map');
          if(!actor())show('register');
        });
        break;
      case 'create':openCreation();break;
      case 'create-for':openCreation(id);break;
      case 'successor':
        if(store.playerId===id && E.canReplace(state,id)) openCreation('',id);
        break;
      case 'cross-review':case 'cross-role':{
        const mid=ui.drawer?.id;
        if(ui.drawer?.kind!=='mission'||mission(mid)?.tier!==3)return;
        const choice=a==='cross-role'&&E.station(state,currentId,mid,id);
        ui.drawer.crossing=choice?{role:id,crossing:choice.action.crossing}:{};
        ui.notice='';render();
        const area=root.querySelector('.drawer-body');
        area.scrollTop=area.parentElement.scrollTop=0;
        root.querySelector(choice?'.crossing-options [aria-pressed=true]':'.crossing-options button')?.focus({preventScroll:true});
        break;
      }
      case 'cross-sign':{
        const review=ui.drawer?.crossing;
        if(!review?.role||ui.drawer.id!==id||!button.isConnected)return;
        const quote=E.station(state,currentId,id,review.role);
        if(!quote||quote.action.crossing!==review.crossing){render();return;}
        await mutate(quote.action);
        break;
      }
      case 'journey':{
        const reel=ui.drawer?.reel;
        if(!reel)return;
        if(id==='play'){
          journeys.toggle(reel);
          render();
          root.querySelector('.travel-play')?.focus({preventScroll:true});
        }else if(id==='wide'){
          const body=root.querySelector('.drawer-body');
          reel.scroll=body.scrollTop;
          reel.outer=body.parentElement.scrollTop;
          reel.wide=true;
          if(reel.seconds>=reel.length)journeys.toggle(reel);
          render();
          document.getElementById('drawer-title')?.focus({preventScroll:true});
        }else finishJourney(reel,id==='skip');
        break;
      }
      case 'inspect-site':
        if(ui.drawer?.kind==='mission'){
          ui.drawer.inspect=!ui.drawer.inspect;
          if(ui.drawer.reel)ui.drawer.reel.seconds=ui.drawer.reel.length;
          if(ui.drawer.inspect)ui.drawer.sheetScroll=root.querySelector('.drawer-body').scrollTop;
          delete ui.drawer.watching;
          delete ui.drawer.watchRun;
          render();
          if(!ui.drawer.inspect)root.querySelector('.drawer-body').scrollTop=ui.drawer.sheetScroll||0;
          root.querySelector('.inspect-site')?.focus({preventScroll:true});
        }
        break;
      case 'watch-focus':
        if(ui.drawer?.watchRun!=null){
          ui.drawer.watching=id&&id!==ui.drawer.watching?id:'';
          render();
        }
        break;
      case 'role':ui.role=id;ui.notice='';render();break;
      case 'panel-back':trail.toParent();break;
      case 'close':closeDrawer();break;
      case 'join':case 'leave':case 'assist':
        if(a==='join'&&mission(id)?.tier===3)return;
        if(!actor()){openCreation(id);return;}
        await mutate({type:a,playerId:currentId,missionId:id,booking:E.booking(state,currentId,id),
          ...(a==='join'&&ui.role?{role:ui.role}:{}),
          ...(a==='join'&&(id==='ferry'||mission(id)?.faction)?{split:String(E.freightQuote(state,mission(id)).cap)}:{})});
        break;
      case 'upgrade':{
        const sid=ui.drawer?.id;if(!sid||sid!==store.playerId)return;
        await mutate({type:'upgrade',playerId:sid,stat:id});break;
      }
      case 'retry':window.location.reload();break;
    }
    fx.choice(a,id);
  }
  root.addEventListener('click',e=>{
    const places=root.querySelector('.fold-places[open]');
    if(places&&!ui.drawer&&!places.contains(e.target)&&!e.target.closest('.game-nav'))places.open=false;
    const btn=e.target.closest('[data-action]');
    if(btn&&!btn.disabled&&!ui.busy&&!moments.active()){
      // Safari doesn't always focus a tapped button. Remember the actual
      // launcher before replacing its panel, without moving the viewport.
      if(btn.matches('button')&&document.activeElement!==btn)btn.focus({preventScroll:true});
      menus.select(btn);
      const result=dispatch(btn);
      // Mark only the button whose action is waiting on the host. The
      // receipt and reward cues still wait for a confirmed write.
      if(ui.busy&&btn.isConnected)btn.classList.add('menu-waiting');
      result.catch(error=>{toast(error?.message||'Unable to complete that action.');render();})
        .finally(()=>btn.classList.remove('menu-waiting'));
      return;
    }
    if(e.target.classList.contains('scrim')&&!ui.busy){
      if(ui.drawer?.kind==='lamp')root.querySelector('.lr-close').click();
      else closeDrawer();
    }
  });
  root.addEventListener('input',e=>{if(e.target.id==='survivor-name'&&ui.draft)ui.draft.name=e.target.value;});
  root.addEventListener('change',e=>{
    if(!ui.draft)return;
    if(e.target.name==='background'||e.target.name==='strength'){
      ui.draft[e.target.name]=e.target.value;
      render();
      sound?.play('select');
      fx.pulse(root.querySelector('.register-options input[name="'+e.target.name+'"]:checked + span'),'picked');
    }
  });
  root.addEventListener('submit',e=>{
    if(e.target.id!=='survivor-form')return;
    e.preventDefault();const draft=ui.draft;if(!draft||ui.busy)return;
    if(actor()&&!ui.replacing){show('character',currentId);return;}
    const id=store.playerId;
    if(!id){ui.notice='Club identity is unavailable. Reopen the game from DH Games.';render();return;}
    const target=ui.pendingMission;
    mutate({type:'createSurvivor',playerId:id,name:draft.name.trim(),background:draft.background,strength:draft.strength},()=>{
      ui.draft=null;ui.notice='';ui.pendingMission='';ui.replacing='';ui.role='';
      ui.drawer=target?{kind:'mission',id:target}:null;
      latestTrigger=null;
      if (!target) {
        const ops = root.querySelector('.operations');
        if (ops) ops.scrollTop = 0;
      }
      if(!target){ui.view='map';streetPlace='';ui.region=false;ui.tier=1;window.scrollTo(0,0);}
      requestAnimationFrame(() => {
        if(target) document.getElementById('drawer-title')?.focus({preventScroll:true});
        else {
          const cue=root.querySelector('.shift-cue');
          if(!cue)return;
          cue.focus({preventScroll:true});
          const nav = root.querySelector('.game-nav');
          const edge = getComputedStyle(nav).position === 'fixed' ? nav.getBoundingClientRect().top : window.innerHeight;
          if(cue.getBoundingClientRect().bottom > edge) cue.scrollIntoView({block:'center'});
        }
      });
    });
  });
  document.addEventListener('keydown',e=>{
    if(cinema.active()||yard?.active()||moments.active()||e.defaultPrevented)return;
    if(!ui.drawer){
      if(e.key==='Escape'&&root.querySelector('.fold-places[open]')){
        const places=root.querySelector('.fold-places[open]');
        places.open=false;
        places.querySelector('summary').focus({preventScroll:true});
        e.preventDefault();
        return;
      }
      if(ui.look&&e.key==='Escape'){
        e.preventDefault();
        root.querySelector('.world-look')?.click();
        return;
      }
      if(e.target.closest?.('.world-room')&&!e.metaKey&&!e.altKey&&!e.ctrlKey&&street.turn(e.key)){
        e.preventDefault();
        return;
      }
      if(streetPlace&&!ui.busy&&!e.metaKey&&!e.altKey&&!e.ctrlKey&&
        (e.key==='Escape'||e.target.closest?.('.street-stage'))){
        const to={ArrowLeft:'prev',ArrowRight:'next',Escape:'map'}[e.key];
        if(to){e.preventDefault();lookAround(to);fx.choice('street',to);}
      }
      return;
    }
    if((e.target.matches?.('.inspect-site[aria-expanded=true]')||e.target.closest?.('.field-watch'))&&!e.metaKey&&!e.altKey&&!e.ctrlKey&&street?.turn(e.key)){
      e.preventDefault();
      return;
    }
    if(e.key==='Enter' && !e.isComposing && e.target.closest?.('#survivor-form')) {
      // The browser's default Enter action on a radio can submit the entire register.
      e.preventDefault();
      if(e.target.type==='radio') e.target.click();
      else root.querySelector('[name="background"]:checked')?.focus();
      return;
    }
    if(e.key==='Escape'&&!ui.busy){
      e.preventDefault();
      if(ui.drawer?.inspect&&root.querySelector('.inspect-site'))root.querySelector('.inspect-site').click();
      else trail.back();
      return;
    }
    if(e.key!=='Tab')return;
    const d=root.querySelector('.drawer'),els=Array.from(d?.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,a[href],[tabindex="0"]')||[])
      .filter(el => (el.type!=='radio' || el.checked) && el.getClientRects().length);
    if(!els.length)return;
    if(e.shiftKey&&(document.activeElement===els[0]||document.activeElement.id==='drawer-title')){e.preventDefault();els[els.length-1].focus();}
    else if(!e.shiftKey&&document.activeElement===els[els.length-1]){e.preventDefault();els[0].focus();}
  });
  function updateArrival() {
    const invites=spare.invitations(state,actor(),store.roomId,time);
    arrival.update({rooms:keyBook().offer,survivor:actor()?.name, day:day(state.minute), invites,unread:returns.pending(state,actor()).length,
      yard:state.fronts&&actor()?.condition==='Ready'?(state.fronts.attack?'Defend the motel':state.colony.displaced?'Rebuild the motel':'Six Fronts'):'',
      flooded:state.colony.displaced, established:state.survivors.length>0, called:!!state.north?.deadline}, destination => {
      if(destination==='film'){openFilm();return;}
      if (!actor()) openCreation();
      else if(destination==='fronts'&&state.fronts){
        render();
        openYard(state.fronts.attack?'watch':'');
      }else if(destination==='dispatches'&&returns.pending(state,actor()).length){
        ui.view='journal';
        show('dispatches',returns.pending(state,actor())[0].id);
      }else if (invites && (destination==='north'||destination==='staff')) {
        ui.view=destination==='north'?'journal':'survivors';
        openBook(destination);
        // Close returns focus to the persistent in-game shortcut.
        latestTrigger={action:'spare',id:destination,fromTitle:true};
      } else {
        render();
        root.querySelector('.nav-item.active')?.focus({preventScroll:true});
      }
    });
  }
  function loadError(error) {
    street?.stop();
    moments.clear();
    sound?.scene('quiet');
    if (arrival) arrival.hide();
    else {
      document.getElementById('arrival').hidden = true;
      root.hidden = false;
    }
    root.innerHTML='<main class="page-view"><section class="panel"><h1>Colony unavailable</h1><p>'+esc(error?.message||'Your colony could not be opened.')+'</p>'+trigger('retry','Try again',{icon:'clock'})+exitLink+'</section></main>';
  }
  async function boot() {
    try {
      if(!E?.night||!motel||!store||!arrival||!fx||!window.VacancyDuty||!window.VacancyHub||!window.MotelReturns)throw new Error('The game files could not be loaded. Refresh this page.');
      state=await store.load();if(accessLost)return;currentId=store.playerId||'';
      updateArrival();
      store.subscribe?.(next=>{
        if(ui.busy||!next||accessLost)return;
        const changed=JSON.stringify(next)!==JSON.stringify(state);
        if(!changed)return;
        const before=state;
        state=next;ui.delivery=null;
        moments.settled(null,before,state,currentId);
        if(yard?.active())return;
        deliverResult(before);
        updateArrival();
        if(root.hidden||cinema.active())return;
        if(ui.drawer?.kind==='create'){
          if(actor()&&actor()?.condition!=='Lost'){show('character',currentId);return;}
          const {offer}=keyBook();
          if(offer.full||offer.saved)show('register');
          return;
        }
        render();
        if(!document.hidden)fx.settled(null,before,state,currentId);
      });
    } catch(error){loadError(error);}
  }
  window.addEventListener('vacancy-link',event=>{
    if(accessLost)return;
    const line=document.getElementById('connection');
    line.hidden=!event.detail;
    line.textContent=event.detail||'';
  });
  window.addEventListener('vacancy-access-lost',event=>{
    document.getElementById('connection').hidden=true;
    accessLost=true;
    cinema.close();
    yard?.close();
    state=null;
    document.body.classList.remove('drawer-open');
    loadError(new Error(event.detail||'Reopen Vacancy from DH Games.'));
  });
  boot();
})();
