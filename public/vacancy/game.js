(function () {
  'use strict';

  const E = window.ColonyEngine;
  const W=window.VacancyWorld;
  const store = window.ColonyStore;
  const arrival = window.VacancyArrival;
  const root = document.getElementById('app');
  const tiers = [
    { id: 1, name: 'Camp needs', short: 'Camp', icon: 'home' },
    { id: 2, name: 'Scouting', short: 'Scouting', icon: 'compass' },
    { id: 3, name: 'Dungeons', short: 'Dungeons', icon: 'shield' }
  ];
  const places = {
    'Motel office': { x: 16, y: 21, icon: 'radio', note: 'The radio log carries word of nearby work, open crossings and other settlements.' },
    'Clinic': { x: 80, y: 24, icon: 'plus', note: 'Two old guest rooms keep the colony dry enough to recover.' },
    'Courtyard': { x: 52, y: 37, icon: 'leaf', note: 'The motel pool can grow food where the shallow end used to be.' },
    'Diner': { x: 17, y: 50, icon: 'meal', note: 'Keep the pantry stocked and send the next crew off with a hot meal.' },
    'Garage': { x: 80, y: 52, icon: 'tool', note: 'The supply van needs a sound battery from the county depot.' }
  };
  const region = {
    'Motel': { x: 32, y: 68, icon: 'home', note: 'Your colony' },
    'County depot': { x: 55, y: 35, icon: 'crate', note: 'Spares and salvage' },
    'Ferry landing': { x: 79, y: 54, icon: 'wave', note: 'River crossing' },
    'Pumping station': { x: 71, y: 22, icon: 'shield', note: 'Flooded intake' }
  };
  const missionIcons = { cistern:'wave',resettle:'home',waterway:'wave',spillway:'shield',pantry: 'bag', garden: 'leaf', meal: 'meal', clinic: 'plus', depot: 'crate', ferry: 'wave', pump: 'shield', install: 'tool', rescue: 'compass' };
  const actorColors = ['ochre', 'teal', 'brick', 'slate', 'timber'];
  const ui = { view: 'map', region: false, tier: 1, boardTier: 0, drawer: null, busy: false, role: '', toast: '', notice: '', pendingMission: '', replacing: '', draft: null };
  let accessLost=false;
  let state, currentId = '', latestTrigger, messageTimer, busySequence = 0;
  const room = store?.roomId || 'local';
  const activeKey = 'vacancy-active-survivor:' + room;

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }
  function icon(id) { return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-' + esc(id) + '"></use></svg>'; }
  function attr(id) { return ' data-id="' + esc(id) + '"'; }
  function selection(flag) { return flag ? ' aria-pressed="true"' : ' aria-pressed="false"'; }
  function trigger(a, label, options = {}) {
    const cls = options.cls ?? 'btn';
    return '<button type="button" class="' + esc(cls) + '" data-action="' + esc(a) + '"' + (options.id !== undefined ? attr(options.id) : '') +
      (options.disabled ? ' disabled' : '') + (options.label ? ' aria-label="' + esc(options.label) + '"' : '') + '>' +
      (options.icon ? icon(options.icon) : '') + esc(label) + '</button>';
  }
  const lastKey='vacancy:last-report:'+store?.mode+':'+room;
  function readLast(){try{return localStorage.getItem(lastKey);}catch{return null;}}
  function readActive() { try { return localStorage.getItem(activeKey) || ''; } catch { return ''; } }
  function setActive(id) {
    currentId = id || '';
    if (store.mode !== 'table') return;
    try { localStorage.setItem(activeKey, currentId); } catch { /* Selection survives within this tab. */ }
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
  function upkeepDue() { return E.upkeep(state).due; }
  function energyMarks(n) { return '<span class="energy-marks" aria-hidden="true">' + [1, 2, 3, 4].map(k => '<i class="' + (k <= n ? 'on' : '') + '"></i>').join('') + '</span>'; }
  function phaseText(s) { return ({ active: 'Underway', recruiting: 'Forming crew', locked: 'Locked', open: 'Available' })[s.phase] || 'Available'; }
  function phaseBadge(s) { return '<span class="phase ' + esc(s.phase) + '">' + icon(s.phase === 'locked' ? 'lock' : s.phase === 'active' ? 'clock' : s.phase === 'recruiting' ? 'users' : 'pin') + esc(phaseText(s)) + '</span>'; }
  function initials(name) { return (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(v => Array.from(v)[0]).join('').toUpperCase(); }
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
  function locationOf(m) { return m.location; }
  function tierTabs(selected, board = false) {
    const list = board ? [{ id: 0, short: 'All' }, ...tiers] : tiers;
    return '<div class="tier-tabs" role="group" aria-label="Filter assignments">' + list.map(x => '<button type="button" class="' + (selected === x.id ? 'selected' : '') + '" data-action="' + (board ? 'board-tier' : 'tier') + '"' + attr(x.id) + selection(selected === x.id) + '>' + esc(x.short) + '</button>').join('') + '</div>';
  }

  function header() {
    const who = actor(), now = state.minute;
    return '<header class="topbar"><button class="brand" type="button" data-action="home" aria-label="Vacancy colony map"><span class="brand-mark">' + icon('brand') + '</span><span class="brand-lockup"><span class="brand-word">VACANCY</span><span class="brand-sub">DH GAMES</span></span></button>' +
      '<div class="topbar-place"><span class="eyebrow">Colony time</span><strong>Day ' + day(now) + ' <span>·</span> ' + esc(timeOfDay(now)) + '</strong></div>' +
      '<div class="hud"><button type="button" class="hud-item resource" data-action="ledger">' + icon('crate') + '<span class="hud-text"><span class="hud-label">Supplies</span><strong>' + esc(state.colony.supplies) + '</strong></span></button>' +
      '<button type="button" class="hud-item energy" data-action="' + (who ? 'my-character' : 'create') + '">' + icon('lightning') + '<span class="hud-text"><span class="hud-label">Energy</span><strong>' + (who ? available(who) + '/4' : '—') + '</strong></span></button></div>' +
      '<button type="button" class="clock-button" data-action="clock" aria-label="Colony clock"><span>' + icon('clock') + '</span><span>' + (store.canAdvance ? 'Practice clock' : 'Colony clock') + '</span></button></header>';
  }
  function nav() {
    const items = [['map', 'Colony', 'map'], ['town','Town','home'], ['board', 'Board', 'board'], ['survivors', 'Crew', 'users'], ['journal', 'Journal', 'journal']];
    return '<nav class="game-nav" aria-label="Game navigation">' + items.map(([id, name, ic]) =>
      '<button class="nav-item ' + (ui.view === id ? 'active' : '') + '" type="button" data-action="nav"' + attr(id) + (ui.view === id ? ' aria-current="page"' : '') + '>' + icon(ic) + '<span>' + name + '</span></button>').join('') + '</nav>';
  }
  function mapView() {
    const locations = ui.region ? region : places;
    const pins = Object.entries(locations).map(([name, l]) => {
      const label = name === 'Garage' && state.colony.van ? 'Garage · Van ready' : name === 'Courtyard' && state.colony.garden >= 2 ? 'Kitchen garden' : name;
      const live = E.MISSIONS.some(m => locationOf(m) === name && ['recruiting', 'active'].includes(status(m).phase));
      return '<button type="button" class="map-pin' + (live ? ' occupied' : '') + '" data-action="place"' + attr(name) + ' style="--px:' + l.x/100 + ';--py:' + l.y/100 + '" aria-label="' + esc('Inspect ' + label) + '"><span class="pin-dot">' + icon(l.icon) + '</span><span class="pin-label">' + esc(label) + '</span></button>';
    }).join('');
    return '<div class="map-layout"><section class="map-stage' + (ui.region ? ' regional' : '') + (state.colony.van ? ' van-ready' : '') + (state.colony.garden >= 2 ? ' garden-ready' : '') + '" aria-label="' + (ui.region ? 'County' : 'Colony') + ' map"><div class="map-canvas">' +
      photo(ui.region ? 'county' : 'motel', 'map-art', ui.region ? 'Painted county map with the motel, ferry, depot and pumping station.' : 'The colony’s hand-painted motel courtyard, diner, clinic and garage after the rain.') +
      '<div class="map-pins">' + pins + '</div></div><div class="map-shade" aria-hidden="true"></div><header class="map-heading"><div><p class="eyebrow">' + (ui.region ? 'Regional map' : 'Colony map') + '</p><h1>' + (ui.region ? 'The county' : 'The motel') + '</h1></div><div class="map-switch" role="group" aria-label="Map area">' +
      ['Motel','Region'].map((v,i) => '<button type="button" data-action="map-layer"' + attr(i) + selection(Boolean(i) === ui.region) + '>' + icon(i ? 'compass' : 'home') + v + '</button>').join('') + '</div></header>' +
      '<div class="map-key">' + icon('pin') + '<span>Select a location</span></div></section>' + operations() + '</div>';
  }
  function missionRow(m) {
    const s=status(m);
    const assigned=crew(s).some(c=>c.playerId===currentId)||assistants(s).includes(currentId);
    const locked=s.phase==='locked';
    const label=s.phase==='active'?'Back '+timeOfDay(s.endsAt)
      :s.phase==='recruiting'?crew(s).length+'/'+m.maxCrew+' · Leaves '+timeOfDay(s.departsAt)
      :locked?'Locked':duration(m.duration+(m.window||0))+' total';
    const place=assigned?'Your crew':m.location;
    const symbol=locked?'lock':assigned?'check':missionIcons[m.id]||'board';
    return '<button class="mission-row '+esc(s.phase)+(assigned?' assigned':'')+'" type="button" data-action="mission"'+attr(m.id)+'>'+
      '<span class="mission-icon tier-'+m.tier+'">'+icon(symbol)+'</span><span class="mission-copy"><strong>'+esc(m.name)+'</strong>'+
      '<small>'+esc(place)+' · '+esc(label)+'</small></span><span class="mission-price" aria-label="'+m.energy+' energy">'+icon('lightning')+m.energy+'</span></button>';
  }
  function listMissions(items) { return '<div class="mission-list">' + items.map(missionRow).join('') + '</div>'; }
  function footerSurvivor() {
    const s = actor();
    if (!s) return '<section class="your-survivor create-callout"><span class="eyebrow">Your survivor</span><h3>Take a place at the motel.</h3>' + trigger('create','Create survivor',{icon:'plus'}) + '</section>';
    return '<section class="your-survivor"><span class="eyebrow">Your survivor</span><button class="actor-summary" type="button" data-action="my-character">' + avatar(s) + '<span><strong>' + esc(s.name) + '</strong><small>' + esc(back(s.background)?.name || s.background) + ' · Level ' + s.level + '</small></span>' + icon('chevron') + '</button></section>';
  }
  function onShift(run, id) {
    return crew(run).some(c => c.playerId === id) || assistants(run).includes(id);
  }
  function canStoreWater() {
    const who = actor();
    const town = state.colony.town;
    return who?.condition === 'Ready' && who.goods.water > 0 && !state.colony.displaced &&
      !Object.values(state.runs).some(run => onShift(run, who.id)) &&
      (town.short.includes('water') || town.stock.water < W.capacity(state, 'water'));
  }
  // Read the same crew and availability data as the board. No separate tutorial save
  // or simulated shift is needed when a friend leaves first or a player changes devices.
  function nextStep(active) {
    const who = actor();
    if (!who) return footerSurvivor();
    const cue = (symbol, label, title, detail, action, id) =>
      '<button type="button" class="shift-cue" data-action="' + esc(action) + '"' + attr(id) + '>' +
      '<span class="cue-emblem">' + icon(symbol) + '</span><span><small>' + esc(label) + '</small>' +
      '<strong>' + esc(title) + '</strong><span>' + esc(detail) + '</span></span>' + icon('chevron') + '</button>';
    if (who.condition === 'Lost') {
      return cue('users','Your survivor',who.name, E.canReplace(state,who.id) ? 'Choose a successor' : 'New room key at ' + clock(who.successorAt),'my-character',who.id);
    }
    const shift = active.find(m => onShift(state.runs[m.id], who.id));
    if (shift) {
      const run = state.runs[shift.id];
      const working = run.phase === 'active';
      const when = (working ? 'Returns ' : 'Departs ') + clock(working ? run.endsAt : run.departsAt);
      return cue('clock', 'Your shift', shift.name, when + (store.canAdvance ? ' · Skip ahead' : ' · View crew'),
        store.canAdvance ? 'clock' : 'mission', shift.id);
    }
    const stranded = state.survivors.filter(p => p.condition === 'Stranded').sort((a,b) => a.rescueBy - b.rescueBy)[0];
    if (stranded) return cue('plus','Rescue',stranded.name + ' is stranded','Return by ' + clock(stranded.rescueBy),'mission','rescue');
    if (state.colony.displaced) return cue('home','Shelter lost','Find a new foothold','Help the crew relocate','mission','resettle');
    if (!who.lastActive && who.condition === 'Ready') {
      const job = ['cistern','pantry','garden','clinic','meal'].find(mid => !E.canJoin(state,who.id,mid));
      if (job) {
        const m = mission(job);
        const task = job === 'cistern' ? 'Bring back water' : m.location;
        return cue(missionIcons[job], 'First shift', m.name,task + ' · ' + duration((state.runs[job]?.departsAt ?? state.minute + m.window) - state.minute + m.duration) + ' · ' + m.energy + ' energy','mission',job);
      }
    }
    const last = state.reports[0];
    if (last && String(last.id) !== readLast() && ui.drawer?.id !== last.id)
      return cue('journal','New report',last.title,'Open journal','report',last.id);
    if (canStoreWater()) return cue('wave','In your pack','Water for the motel','Visit the tanks in Town','hub-place','water');
    if (!available(who)) return cue('lightning','Off duty','Energy refills ' + clock(E.nextRefill(state.minute,state)),
      store.canAdvance ? 'Skip ahead in practice' : 'View colony clock','clock','');
    return '';
  }
  function operations() {
    const active = ongoing();
    const intro = nextStep(active);
    let items = missions().filter(m => m.tier === ui.tier && status(m).phase !== 'locked');
    if (!items.length) items = missions().filter(m => m.tier === ui.tier);
    if(ui.tier===1)items.sort((a,b)=>Number(!!b.delivery||b.id==='cistern')-Number(!!a.delivery||a.id==='cistern'));
    items = items.slice(0, 4);
    const m = active.find(item => !onShift(state.runs[item.id], currentId));
    const st = m && status(m);
    return '<aside class="operations">'+intro+'<div class="section-heading"><h2>Assignments</h2></div>' + tierTabs(ui.tier) + listMissions(items) +
      '<button type="button" class="all-link" data-action="nav" data-id="board">All assignments ' + icon('chevron') + '</button>' +
      (m ? '<section class="spotlight active-spotlight"><span class="eyebrow">' + esc(phaseText(st)) + '</span><h3>' + esc(m.name) + '</h3><p>' + esc(st.phase === 'active' ? 'Returns ' + clock(st.endsAt) : 'Departs ' + clock(st.departsAt)) + '</p>' + trigger('mission','View crew',{id:m.id,cls:'btn secondary'}) + '</section>' :
      '<section class="spotlight"><span class="eyebrow">' + icon('crate') + ' Tonight’s upkeep</span><div class="upkeep-line"><strong>' + esc(upkeepDue()) + ' supplies</strong><button type="button" class="text-link" data-action="ledger">Ledger ' + icon('chevron') + '</button></div></section>') +
      (actor()?footerSurvivor():'') + '</aside>';
  }
  function pageHeading(kicker, title, action = '') { return '<header class="page-heading"><div><p class="eyebrow">' + esc(kicker) + '</p><h1>' + esc(title) + '</h1></div>' + action + '</header>'; }
  function boardView() {
    const banners=['','Safe shifts','Field work','Mortal risk'];
    const visible=missions();
    const priority=m=>{
      const s=status(m);
      if(crew(s).some(c=>c.playerId===currentId)||assistants(s).includes(currentId))return 0;
      if(s.phase==='locked')return 5;
      if(s.phase==='active')return 4;
      if(m.id==='rescue'||m.id==='resettle'||m.delivery)return 1;
      if(s.phase==='recruiting'||m.id==='cistern')return 2;
      return 3;
    };
    const groups=tiers.filter(t=>!ui.boardTier||t.id===ui.boardTier).map(t=>{
      const items=visible.filter(m=>m.tier===t.id).sort((a,b)=>priority(a)-priority(b));
      return '<section class="panel board-panel"><header class="shift-scene shift-tier-'+t.id+'">'+
        '<span class="eyebrow">'+icon(t.icon)+esc(banners[t.id])+'</span><h2>'+esc(t.name)+'</h2></header>'+listMissions(items)+'</section>';
    });
    return '<section class="page-view board-view">'+pageHeading('Motel office','Assignment board')+tierTabs(ui.boardTier,true)+
      '<div class="card-grid board-grid">'+groups.join('')+'</div></section>';
  }
  function survivorsView() {
    return '<section class="page-view survivors-view">' + pageHeading(store.mode==='club'?'Club colony':'Practice · Shared device','Survivors',store.mode==='club' && actor() ? '' : trigger('create','Create survivor',{icon:'plus'})) +
      (state.survivors.length ? '<div class="card-grid survivor-grid">' + state.survivors.map(s => '<button type="button" class="survivor-card panel" data-action="character"' + attr(s.id) + '>' + avatar(s) + '<span class="eyebrow">' + (s.id === currentId ? 'Selected survivor' : esc(s.condition)) + '</span><strong>' + esc(s.name) + '</strong><small>' + esc(back(s.background)?.name || s.background) + ' · Level ' + esc(s.level) + '</small>' + energyMarks(available(s)) + '</button>').join('') + '</div>' :
      '<div class="empty-card panel"><h2>The register is open.</h2><p>Name a survivor and choose what they did before the blackout.</p></div>') + roomTools() + '</section>';
  }
  function roomTools() {
    if (store.mode !== 'table' || !state.survivors.length) return '';
    return '<section class="panel session-tools"><h2>Shared-device play</h2><p>Choose a survivor, then Play as to switch turns.</p></section>';
  }
  function journalView() {
    const rs = state.reports || [];
    return '<section class="page-view journal-view">' + pageHeading('Records','Colony journal',trigger('guide','Field guide',{icon:'book',cls:'btn secondary'})) +
      (rs.length ? '<div class="panel journal-list">' + rs.map(r=>'<button class="journal-row" type="button" data-action="report"' + attr(r.id) + '><span class="mission-icon">' + icon(missionIcons[r.missionId] || 'journal') + '</span><span class="mission-copy"><small>' + esc(clock(r.minute)) + ' · ' + esc(r.outcome) + '</small><strong>' + esc(r.title) + '</strong></span>' + icon('chevron') + '</button>').join('') + '</div>' :
      '<div class="empty-card panel">' + icon('journal') + '<h2>No reports yet</h2><p>Crews file a report when they return.</p>' + trigger('nav','Find an assignment',{id:'board',cls:'btn secondary'}) + '</div>') + '</section>';
  }
  function placeDetail(id) {
    const point = places[id] || region[id];
    if (!point) return null;
    if (id === 'Motel') return {kicker:'Regional map',title:'The motel',body:'<p>Your survivors live and work in this old motor lodge.</p>',foot:trigger('home','Enter the colony',{icon:'home'})};
    const items = missions().filter(m => m.location === id);
    const service={'Motel office':'news','Diner':'bar','Garage':'armory','Courtyard':'depot','Clinic':'housing'}[id];
    const shortcut=service?trigger('hub-place','Visit '+W.place(service).name,{id:service,cls:'btn secondary'}):'';
    const office = id === 'Motel office';
    return {kicker:ui.region?'County location':'Colony location',title:id,body:'<p class="intro">' + esc(id==='Garage'&&state.colony.van?'The repaired supply van carries an extra crate on ferry runs.':id==='Courtyard'&&state.colony.garden>=2?'The shallow end now holds the colony kitchen garden. It produces one supply each midnight.':point.note) + '</p>' + (id==='Ferry landing'?photo('ferry','scene-art','The county ferry at blue hour.'):'') + shortcut + listMissions(items) + (office ? trigger('guide','Read the field guide',{icon:'book',cls:'btn secondary'})+'<h3>Field assignments</h3>' + listMissions(missions().filter(m=>m.tier===2)):''),
      foot:office?trigger('nav','Open assignment board',{id:'board',icon:'board'}):''};
  }
  function missionDetail(m) {
    if (!m) return null;
    const st=status(m), who=actor(), cr=crew(st), helpers=assistants(st);
    const mine=who && cr.find(c=>c.playerId===who.id), helping=who && helpers.includes(who.id);
    const signing=st.phase==='open'||st.phase==='recruiting';
    const roles=(m.roles||[]).filter(r=>!cr.some(c=>c.role===r.id && c.playerId!==who?.id));
    ui.role=mine?.role || roles.find(r=>r.id===ui.role)?.id || roles[0]?.id;
    const joinReason=who&&!mine?E.canJoin(state,who.id,m.id,ui.role):'';
    const assistReason=who&&!mine&&!helping?E.canAssist(state,who.id,m.id):'';
    const fc=E.forecast(state,m.id,who && signing && !mine && !helping && !joinReason ? who.id : undefined,ui.role);
    const depart=st.departsAt??state.minute+(m.window||0);
    const backAt=st.endsAt??depart+m.duration;
    const signTime=depart-state.minute;
    const seats=m.minCrew===m.maxCrew?String(m.minCrew):m.minCrew+'–'+m.maxCrew;
    const cost=m.supplyCost?m.supplyCost+(m.supplyCost===1?' supply':' supplies'):'0 supplies';
    const participants=cr.map(c=>[c.playerId,m.roles.find(r=>r.id===c.role)?.name||'Crew'])
      .concat(helpers.map(id=>[id,'Camp assist']));
    const crewMarkup=participants.map(([id,role])=>'<li>'+avatar(person(id))+'<span><strong>'+esc(person(id)?.name||'Survivor')+
      '</strong><small>'+esc(role)+'</small></span></li>').join('');
    const reward=m.id==='cistern'?'Each worker brings back 1 supply and 1 water crate. The first shift of the day earns an extra supply.':m.reward;
    const canPick=signing&&who&&!helping&&!mine&&!joinReason;
    const tip=st.phase==='active'?'Read the report in the Journal when you get back.'
      :cr.length<m.minCrew?'Needs '+(m.minCrew-cr.length)+' more to leave.'
      :store.canAdvance?'Skip to departure and return with the practice clock.':'You can leave the game. Check the Journal when the crew returns.';
    const artwork=m.id==='ferry'||m.faction==='town-0'?'shift-ferry':'shift-tier-'+m.tier;
    let body='<div class="shift-scene '+artwork+'"><div class="mission-status">'+phaseBadge(st)+'</div>'+
      '<div class="shift-costs"><span>'+icon('lightning')+m.energy+' each</span><span>'+icon('users')+seats+' crew</span><span>'+icon('crate')+cost+'</span></div></div>';
    if(st.phase==='locked'&&st.reason)body+='<p class="notice">'+icon('lock')+esc(st.reason)+'</p>';
    else{
      const active=st.phase==='active';
      const line=(title,value)=>'<div><dt>'+esc(title)+'</dt><dd>'+esc(value)+'</dd></div>';
      body+='<dl class="shift-time">'+line(active?'Left at':'Sign-up',active?timeOfDay(depart):duration(signTime))+
        line(active?'Time left':'Shift',duration(active?backAt-state.minute:m.duration))+
        line('Back at',day(backAt)===day(state.minute)?timeOfDay(backAt):clock(backAt))+'</dl>';
      if(mine||helping)body+='<p class="shift-tip">'+esc(tip)+'</p>';
    }
    if(m.faction&&signing&&state.colony.town.leads[m.id]>state.minute)body+='<p class="notice">Lead expires '+esc(clock(state.colony.town.leads[m.id]))+'.</p>';
    if(m.faction)body+='<p class="intro">'+esc(m.description)+'</p>';
    body+='<div class="shift-stakes"><p>'+icon('crate')+'<span>'+esc(reward)+'</span></p>'+
      (m.tier>1?'<p class="shift-risk">'+icon('shield')+'<span>'+esc(m.risk)+'</span></p>':'')+'</div>';
    if(canPick&&roles.length>1){
      body+='<fieldset class="form-field shift-roles"><legend>'+(m.difficulty?'Choose a role':'Choose a job')+'</legend><div class="role-options">'+
        roles.map(r=>'<button type="button" class="choice '+(ui.role===r.id?'selected':'')+'" data-action="role"'+attr(r.id)+selection(ui.role===r.id)+'>'+
          '<strong>'+esc(r.name)+'</strong><small>'+esc(r.stat)+' '+statValue(who,r.stat)+'</small>'+icon('check')+'</button>').join('')+'</div></fieldset>';
    }else if(canPick&&roles[0]){
      const r=roles[0];
      body+='<p class="role-summary"><strong>'+esc(r.name)+'</strong> · '+esc(r.stat)+' '+statValue(who,r.stat)+'</p>';
    }
    if(m.difficulty&&who?.support&&(mine||canPick))body+='<p class="notice">'+esc(who.support.name)+' · '+esc(who.support.stat)+' support</p>';
    if(m.id==='depot'&&!assistReason&&who&&!mine&&!helping)body+='<p class="shift-tip">Assist from camp to keep the battery dry. It can go straight into the van.</p>';
    if(fc.checks.length){
      body+='<section class="forecast shift-forecast"><span class="eyebrow">'+(canPick?'With you on the crew':'Crew forecast')+'</span>'+
        fc.checks.map(c=>'<div class="forecast-check"><span>'+esc(c.name)+'</span><meter aria-label="'+esc(c.name)+' chance" value="'+c.odds+'"></meter>'+
          '<strong>'+Math.round(c.odds*100)+'%</strong></div>').join('')+'</section>';
    }
    if(crewMarkup)body+='<section class="crew-section shift-crew"><h3>Signed up <small>'+cr.length+'/'+m.maxCrew+'</small></h3><ul class="crew-list">'+crewMarkup+'</ul></section>';
    const note=m.faction?'':'<p>'+esc(m.description)+'</p>';
    body+='<details class="project shift-breakdown" data-project="forecast-'+esc(m.id)+'"><summary>'+(m.difficulty?'Briefing &amp; odds':'Shift notes')+'</summary>'+note+
      (m.tier===1?'<p>Safe work. Your first camp shift after each refill earns practice in the skill you use.</p>':'')+
      (m.difficulty?'<p>'+esc(fc.details)+'</p><p>Odds include costly successes. Each check rolls a six-sided die.</p>':'')+
      (signing?'<p>Leaves '+esc(clock(depart))+'. Energy and supplies are reserved until departure.</p>':'')+'</details>';
    let foot='';
    if(st.phase==='locked') {
      if(m.id==='install'&&!state.colony.battery&&!state.colony.van) foot=trigger('mission','View depot run',{id:'depot',icon:'compass',cls:'btn secondary'});
    } else if(!who) foot=trigger('create-for','Create a survivor to join',{id:m.id,icon:'plus'});
    else if(mine||helping) {
      foot='<p class="foot-note" role="status">'+icon('check')+esc(who.name)+(helping?' is supporting from camp.':' is on this crew.')+'</p>';
      foot+=store.canAdvance?trigger('clock','Practice clock',{icon:'clock'}):trigger('close','Back to game',{icon:'check'});
      if(signing) foot+=trigger('leave','Withdraw',{id:m.id,cls:'btn secondary',label:'Withdraw before departure'});
    } else if(signing) {
      foot=(joinReason?'<p class="foot-note">'+esc(joinReason)+'</p>':'')+trigger('join','Join assignment · '+m.energy+' energy',{id:m.id,disabled:!!joinReason,icon:'users'})+
        (!assistReason?trigger('assist','Assist from camp · 1 energy',{id:m.id,cls:'btn secondary',icon:'bag'}):'');
    } else {
      foot='<p class="foot-note">Crew away until '+esc(clock(st.endsAt))+'.</p>';
      if(store.canAdvance) foot+=trigger('clock','Open practice clock',{cls:'btn secondary',icon:'clock'});
    }
    return {kicker:tierName(m.tier)+' · '+m.location,title:m.name,body,foot};
  }
  function createDetail() {
    const draft=ui.draft||{name:'',background:E.BACKGROUNDS[0].id,strength:''};
    const bg=back(draft.background)||E.BACKGROUNDS[0], choices=E.STATS.filter(s=>!bg.stats.includes(s));
    if(!choices.includes(draft.strength)) draft.strength=choices[0];
    ui.draft=draft;
    // Each patch shows the actual item the survivor brings into the motel.
    const patches={
      mechanic:'<g transform="rotate(-13 24 20)"><rect x="11" y="3" width="24" height="33" rx="4" fill="#e1a858"/><path d="M15 8h16v10H15z" fill="#f6ebcb"/><path d="m23 17 4-6M16 28h2m10 0h2"/><circle cx="23" cy="26" r="5" fill="#626d63"/><path d="m23 26 2-3" stroke="#ffedbb"/></g><path d="M33 33q12 7 8-8l-2-11" fill="none" stroke="#d87c59"/>',
      medic:'<path d="M16 10V5h16v5" fill="none" stroke="#f3d099" stroke-width="3"/><rect x="5" y="10" width="38" height="25" rx="5" fill="#c66b51"/><path d="M6 19h36M10 30h28" stroke="#8b4634"/><path d="M21 14h6v5h5v6h-5v5h-6v-5h-5v-6h5z" fill="#fff1d4" stroke="none"/>',
      guide:'<circle cx="24" cy="5" r="4" fill="none" stroke="#edbf73"/><circle cx="24" cy="22" r="16" fill="#e1b565"/><circle cx="24" cy="22" r="13" fill="#e6e7c9"/><path d="M24 9v3m13 10h-3M24 35v-3m-13-10h3M18 32l2-12 8 4z" fill="#4b7775"/><path d="M30 12 20 20l8 4z" fill="#d85d3f"/>',
      carpenter:'<g transform="rotate(-13 24 20)"><rect x="4" y="24" width="37" height="8" rx="3" fill="#d59555"/><g transform="rotate(30 37 27)"><rect x="5" y="23" width="36" height="8" rx="3" fill="#f3ca7f"/><path d="M14 23v4m4-4v2m4-2v4m4-4v2m4-2v4"/><circle cx="37" cy="27" r="1" fill="#6e6656"/></g><path d="M12 24v3m4-3v5m4-5v3"/></g>',
      cook:'<g transform="rotate(10 24 20)"><rect x="11" y="6" width="26" height="30" rx="4" fill="#ab5940"/><rect x="10" y="4" width="28" height="6" rx="2" fill="#e0ad62"/><path d="M11 15h26v15H11z" fill="#f4deb0"/><path d="M20 26q0-8 9-8 0 9-9 8z" fill="#588664"/><path d="m18 28 8-7"/></g>',
      dispatcher:'<path d="M16 17 38 3" stroke="#ebd6a7" stroke-width="2.5"/><rect x="4" y="13" width="40" height="22" rx="4" fill="#9bbda8"/><path d="M9 18h15v4H9z" fill="#f8d087"/><path d="M10 26h13m-13 4h13"/><circle cx="34" cy="24" r="7" fill="#475f55"/><circle cx="34" cy="24" r="3" fill="#fbce89"/>'
    };
    const tasks={Charisma:'Trade',Intelligence:'Repairs',Strength:'Hauling',Dexterity:'Guiding',Composure:'Lookout'};
    function option(field,value,label,preview) {
      const checked=draft[field]===value;
      return '<label class="register-pick"><input type="radio" id="survivor-'+field+'-'+esc(value)+'" name="'+field+'" value="'+esc(value)+'"'+(checked?' checked aria-describedby="register-'+field+'-note"':'')+'>'+
        '<span>'+preview+'<strong>'+esc(label)+'</strong>'+icon('check')+'</span></label>';
    }
    const jobs=E.BACKGROUNDS.map(b=>option('background',b.id,b.name,patches[b.id]
      ? '<svg class="register-patch" viewBox="0 0 48 40" aria-hidden="true" stroke="#172b26" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">'+patches[b.id]+'</svg>'
      : icon('bag'))).join('');
    const strengths=choices.map(s=>option('strength',s,s,'<small>'+esc(tasks[s])+'</small>')).join('');
    const body='<form id="survivor-form" autocomplete="off">'+
      '<label class="form-field" for="survivor-name">Survivor name<input id="survivor-name" name="name" type="text" maxlength="32" placeholder="Sign your name" required value="'+esc(draft.name)+'"></label>'+
      '<fieldset class="form-field"><legend>What was your job?</legend><div class="register-options">'+jobs+'</div>'+
      '<div class="register-kit" id="register-background-note"><div>'+bg.stats.map(s=>'<b>'+esc(s)+' +1</b>').join('')+'</div>'+
      '<p><strong>'+esc(bg.item)+'</strong> · '+esc(bg.perk)+'</p></div></fieldset>'+
      '<fieldset class="form-field"><legend>Pick one more strength</legend><div class="register-options register-skills">'+strengths+'</div>'+
      '<p id="register-strength-note">Each skill starts at 1. Your three strengths start at 2.</p></fieldset></form>';
    return {kicker:'Motel register',title:ui.replacing?'Your successor':'Your survivor',body,foot:'<button type="submit" form="survivor-form" class="btn">'+icon('check')+'Create survivor</button>'};
  }
  function characterDetail(s) {
    if(!s)return null;
    const b=back(s.background),selected=currentId===s.id,control=store.mode!=='club'||store.playerId===s.id;
    const assignment=ongoing().find(m=>onShift(state.runs[m.id],s.id));
    const bag=s.items||[];
    const body='<div class="character-head">'+avatar(s)+'<span><strong>'+esc(b?.name||s.background)+'</strong><small>Level '+esc(s.level)+' · '+esc(s.condition)+'</small></span></div>'+
      rows([['Energy available',available(s)+' / 4'],['Practice',s.xp+' / 6'],['Advances',s.points||0],['Assignment',assignment?assignment.name:'At the motel']])+
      '<h3>Survivor stats</h3><div class="stat-grid">'+E.STATS.map(stat=>'<div><span>'+esc(stat)+'</span><strong>'+statValue(s,stat)+'</strong>'+(s.points>0&&control&&s.practiced?.includes(stat)&&statValue(s,stat)<3?trigger('upgrade','+1',{id:stat,cls:'btn quiet',label:'Improve '+stat}):'')+'</div>').join('')+'</div>'+
      rows([['Salvage',s.salvage],...W.goods.map(k=>[k[0].toUpperCase()+k.slice(1),s.goods[k]])])+'<h3>Personal equipment</h3>'+(bag.length?'<ul class="token-list">'+bag.map(item=>'<li class="token">'+icon('bag')+esc(typeof item==='string'?item:item.name)+'</li>').join('')+'</ul>':'<p>No gear in the personal stash.</p>')+(b?.perk?'<h3>Background specialty</h3><p>'+esc(b.perk)+'</p>':'');
    let foot=!selected&&store.mode!=='club'?trigger('switch','Play as '+s.name,{id:s.id,icon:'users'}):selected?trigger('nav','Find an assignment',{id:'board',icon:'board'}):'';
    let condition='';
    if(s.condition==='Stranded') {
      condition='<p class="notice">The rescue crew must return by '+esc(clock(s.rescueBy))+'.</p>';
      foot=trigger('mission','View rescue assignment',{id:'rescue',icon:'compass'});
    }
    if(s.condition==='Lost') {
      condition='<p class="notice">The motel register remembers '+esc(s.name)+'. A successor may arrive at '+esc(clock(s.successorAt))+'.</p>';
      foot=control && E.canReplace(state,s.id) ? trigger('successor','Introduce a successor',{id:s.id,icon:'plus'}) : '';
    }
    if(control&&E.canReplace(state,s.id)&&selected)foot+=trigger('hub-place','Choose a resident',{id:'housing',cls:'btn secondary'});
    return {kicker:selected?'Your survivor':'Motel register',title:s.name,body:condition+body,foot};
  }
  function reportDetail(r) {
    if(!r)return null;
    return {kicker:clock(r.minute)+' · '+r.outcome,title:r.title,body:window.MotelReturns.markup(r)+'<p class="report-story">'+esc(r.story)+'</p>'+(r.crew?.length?'<p class="report-crew"><strong>Crew</strong> · '+esc(r.crew.join(', '))+'</p>':'')+'<ul class="token-list">'+(r.tokens||[]).map(t=>'<li class="token">'+esc(t)+'</li>').join('')+'</ul>'+(r.why?'<details class="report-why"><summary>Why this result?</summary><p>'+esc(r.why)+'</p></details>':''),foot:(r.missionId==='cistern' && canStoreWater()?trigger('hub-place','Take water to Town',{id:'water',icon:'wave'}):r.outcome==='Overheard'&&state.colony.town.leads[r.missionId]>state.minute?trigger('mission','Inspect the lead',{id:r.missionId}):(r.missionId==='lead-town-0'&&state.colony.town.passbook==='held'||state.colony.town.decisions[mission(r.missionId)?.faction]==='open')?trigger('hub-place','Decide at the bar',{id:'bar'}):'')+trigger('nav','All reports',{id:'journal',icon:'journal',cls:'btn secondary'})};
  }
  function ledgerDetail() {
    const c=state.colony;
    return {kicker:'Motel ledger',title:'Colony stores',body:rows([['Supplies on hand',c.supplies],['Available to pledge',E.availableSupplies(state)],['Held for missions',c.supplies-E.availableSupplies(state)],['Due at midnight',upkeepDue()+' supplies'],['Shelter condition',c.shelter+' / 5']])+
      '<details class="guide-chapter"><summary>'+icon('tool')+'Motel improvements'+icon('chevron')+'</summary>'+rows([['Kitchen garden',c.garden>=2?'Producing 1 supply nightly':c.garden===1?'1 of 2 shifts complete':'0 of 2 shifts complete'],['Van battery',c.battery?(c.batteryDryAt>state.minute?'Drying until '+clock(c.batteryDryAt):'Ready to install'):c.van?'Installed':'Needed'],['Supply van',c.van?'Operational':'Awaiting repair']])+'</details>'+
      '<details class="guide-chapter"><summary>'+icon('compass')+'Field status'+icon('chevron')+'</summary>'+rows([['Ferry goodwill',c.trust||0],['Patrol awareness',c.awareness||0],['Filter assembly',c.filter?'Recovered':'Missing'],['Well Fed',c.wellFedUntil>state.minute?'Until '+clock(c.wellFedUntil):'Inactive']])+'</details>',foot:trigger('mission','Check the pantry',{id:'pantry',icon:'bag',cls:'btn secondary'})+trigger('hub-place','Bob’s depot',{id:'depot'})};
  }
  function clockDetail() {
    const now=state.minute,next=E.nextEvent(state),delta=Math.max(1,Math.ceil(next-now));
    const live=ongoing().map(m=>{const s=status(m),at=s.phase==='active'?s.endsAt:s.departsAt;return '<li><strong>'+esc(m.name)+'</strong><span>'+(s.phase==='active'?'Returns ':'Departs ')+esc(clock(at))+'</span></li>';}).join('');

    return {kicker:store.mode==='club'?'Club colony':'Practice',title:'Colony clock',body:'<div class="clock-readout" role="status"><span class="eyebrow">Day '+day(now)+'</span><h3>'+esc(timeOfDay(now))+'</h3></div>'+
      rows([['Next refill',clock(E.nextRefill(now,state))],['Next event',clock(next)]])+(live?'<h3>Upcoming assignments</h3><ul class="schedule-list">'+live+'</ul>':'<p>Sign up for an assignment to schedule a departure.</p>')+(store.canAdvance?'<p>Skip ahead here. Only your practice save changes.</p>':'<p>Your crew keeps working while you’re away.</p>'),
      foot:store.canAdvance?trigger('advance','Advance to next event',{id:delta,icon:'fastforward'})+trigger('advance','Advance 30 minutes',{id:30,cls:'btn secondary'}):''};
  }
  function fieldGuide() {
    const timing = store.canAdvance
      ? 'Use the clock to jump to departure, then return. Practice stays on this device.'
      : 'Shifts run while you’re away. The clock follows ' + (state.calendar?.zone || 'club time') + '.';
    const chapters = [
      ['wave','First shift','On the Board, choose Work the cistern. Pick a role and sign up. When you’re back, open the Journal and take your water to the tanks in Town.'],
      ['lightning','Energy & timing','You get 4 energy at noon and midnight. Withdraw before departure to get your pledge back. If the crew is too small, everyone gets a refund. ' + timing],
      ['users','Crews & risk','Each role uses one skill. Gear and support improve your odds. Even a successful trip can have a dangerous return. Check the Journal for the roll.'],
      ['crate','Supplies & shelter','The motel uses supplies at midnight. Stored crates help pay the bill. Donate missing goods or take a delivery shift to reopen services. If the shelter floods, choose Find a new foothold.'],
      ['tool','Upgrades & leads','Ask around at The Ice Machine in Town for new work. Bring salvage or shared supplies to Bob’s depot. Projects open at the next refill. Final upgrades need a special part.'],
      ['plus','Rescue & loss','Another survivor must bring a stranded crewmate home within 24 hours. After a loss, take a new key at dawn or choose a resident in Housing.']
    ];
    return {kicker:'Motel office',title:'Field guide',body:
      chapters.map(([symbol,title,copy],i) => '<details class="guide-chapter" data-section="' + i + '"' + (!i ? ' open' : '') + '><summary>' +
        icon(symbol) + esc(title) + icon('chevron') + '</summary><p>' + esc(copy) + '</p></details>').join(''),
      foot:trigger('nav','Board',{id:'board',icon:'board'}) + trigger('replay','Replay intro',{cls:'btn secondary'})};
  }
  function drawer(updating) {
    if(!ui.drawer)return '';
    const {kind,id}=ui.drawer;
    let d;
    switch(kind) {
      case 'place': d=placeDetail(id); break;
      case 'mission': d=missionDetail(mission(id)); break;
      case 'create': d=createDetail(); break;
      case 'character': d=characterDetail(person(id)); break;
      case 'ledger': d=ledgerDetail(); break;
      case 'guide': d=fieldGuide(); break;
      case 'clock': d=clockDetail(); break;
      case 'report': d=reportDetail(state.reports.find(r=>String(r.id)===String(id))); break;
    }
    if(!d){ui.drawer=null;return '';}
    return '<div class="scrim' + (updating ? ' updating' : '') + '"><section class="drawer" data-panel="' + esc(kind) + '" data-item="' + esc(id) + '" role="dialog" aria-modal="true" aria-labelledby="drawer-title"><header class="drawer-head"><div><p class="eyebrow">'+esc(d.kicker)+'</p><h2 id="drawer-title" tabindex="-1">'+esc(d.title)+'</h2></div>'+
      trigger('close','',{label:'Close panel',icon:'close',cls:'drawer-close'})+'</header><div class="drawer-body">'+d.body+'</div><footer class="drawer-foot">'+(ui.notice?'<p class="notice" role="alert">'+esc(ui.notice)+'</p>':'')+(d.foot||'')+'</footer></section></div>';
  }
  function render() {
    if(!state||accessLost)return;
    const prev=root.ownerDocument.activeElement;
    const oldDrawer=root.querySelector('.drawer');
    const samePanel=oldDrawer?.dataset.panel===ui.drawer?.kind && oldDrawer?.dataset.item===(ui.drawer?.id||'');
    const drawerScroll = samePanel ? oldDrawer.scrollTop : 0;
    const sc=samePanel?root.querySelector('.drawer-body').scrollTop:0;
    const savedInput = prev?.matches('input,select') && prev.id ? {id:prev.id,start:prev.selectionStart,end:prev.selectionEnd} : null;
    const lastButton = prev?.matches('button[data-action]') ? prev : null;
    const guide = samePanel ? [...root.querySelectorAll('.guide-chapter')].map(el => el.open) : [];
    const expanded=[...root.querySelectorAll('details.project[open]')].map(el=>el.dataset.project);
    const scroll=root.querySelector('.operations')?.scrollTop||0;
    const view=ui.view==='map'?mapView():ui.view==='town'?window.VacancyHub.view(state,currentId,ui.building,{esc,trigger,icon,missionRow,clock,rows}):ui.view==='board'?boardView():ui.view==='survivors'?survivorsView():journalView();
    const overlay=drawer(samePanel);
    root.innerHTML='<div class="game-shell"'+(ui.drawer?' inert':'')+'>'+header()+nav()+'<main class="main-view">'+view+'</main></div>'+overlay+(ui.toast?'<div role="status" class="toast">'+esc(ui.toast)+'</div>':'');
    document.body.classList.toggle('drawer-open',Boolean(ui.drawer));
    if(ui.drawer?.kind==='report'&&state.reports[0]?.id===ui.drawer.id){
      try{localStorage.setItem(lastKey,ui.drawer.id);}catch{ /* Read markers are optional. */ }
    }
    for(const el of root.querySelectorAll('details.project'))if(expanded.includes(el.dataset.project))el.open=true;
    if (guide.length) root.querySelectorAll('.guide-chapter').forEach((el,i) => { el.open = guide[i]; });
    const ops=root.querySelector('.operations');
    if(ops)ops.scrollTop=scroll;
    window.MotelReturns.attach(root);
    const panel=root.querySelector('.drawer-body');
    if(panel) {
      panel.scrollTop=sc;
      if (samePanel) panel.parentElement.scrollTop=drawerScroll;
    }
    if (savedInput && samePanel) {
      const el = document.getElementById(savedInput.id);
      if (el) {
        el.focus({preventScroll:true});
        if (el.type === 'text') el.setSelectionRange(savedInput.start,savedInput.end);
      }
    } else if (panel && !samePanel) {
      document.getElementById('drawer-title')?.focus({preventScroll:true});
    } else if (lastButton) {
      const scope = panel ? root.querySelector('.drawer') : root;
      const match = [...scope.querySelectorAll('button[data-action]:not(:disabled)')].find(el =>
        ['action','id','target'].every(k => el.dataset[k] === lastButton.dataset[k]));
      match?.focus({preventScroll:true});
    }
  }
  function bindActor() {
    if(store.mode==='club') {currentId=store.playerId||''; return;}
    if(!state.survivors.some(s=>s.id===currentId))setActive(state.survivors[0]?.id||'');
  }
  function show(kind,id) {
    if(!ui.drawer) {
      const t=document.activeElement;
      latestTrigger=t?.dataset.action?{action:t.dataset.action,id:t.dataset.id}:null;
    }
    ui.drawer={kind,id};ui.notice='';ui.role='';ui.toast='';
    render();
    const body=root.querySelector('.drawer-body');if(body)body.scrollTop=0;
    document.getElementById('drawer-title')?.focus({preventScroll:true});
  }
  function closeDrawer() {
    ui.drawer=null;ui.draft=null;ui.pendingMission='';ui.replacing='';ui.notice='';render();
    if(latestTrigger)Array.from(root.querySelectorAll('[data-action]')).find(el=>el.dataset.action===latestTrigger.action&&el.dataset.id===latestTrigger.id)?.focus({preventScroll:true});
    latestTrigger=null;
  }
  function navigate(id) {
    ui.drawer=null;ui.pendingMission='';ui.notice='';ui.draft=null;ui.view=id;ui.toast='';
    render();window.scrollTo({top:0,behavior:'instant'});
  }
  function openCreation(pending='', replacement='') {
    ui.replacing=replacement;
    if(store.mode==='club'&&actor()&&!replacement){show('character',actor().id);return;}
    ui.draft={name:'',background:E.BACKGROUNDS[0].id,strength:''};ui.pendingMission=pending;show('create');
  }
  async function mutate(action,after) {
    if(ui.busy)return;
    ui.busy=true;ui.notice='';const before=state;const turn=++busySequence;
    root.setAttribute('aria-busy','true');
    try {const result=await store.act(action);if(turn!==busySequence||accessLost)return;state=result;bindActor();if(after)after(before);render();}
    catch(error){const msg=error?.message||'The action could not be saved.';if(ui.drawer)ui.notice=msg;else toast(msg);render();}
    finally {ui.busy=false;root.removeAttribute('aria-busy');}
  }
  async function dispatch(button) {
    if(ui.busy)return;
    const a=button.dataset.action,id=button.dataset.id;
    switch(a) {
      case 'replay': closeDrawer();updateArrival();arrival.replay();break;
      case 'home': ui.region=false;navigate('map');break;
      case 'nav': if(['map','town','board','survivors','journal'].includes(id))navigate(id);break;
      case 'hub-place':
        ui.building=id;
        navigate('town');
        break;
      case 'hub-command':
        if(!actor()){openCreation();return;}
        await mutate({type:'hub',playerId:currentId,verb:id,target:button.dataset.target||''},()=>{
          if(id==='listen'||id==='decision'){
            const r=state.reports.find(v=>v.crew.includes(actor().name)&&v.outcome===(id==='listen'?'Overheard':'Decision'));
            if(r)ui.drawer={kind:'report',id:r.id};
          }
          else toast(state.colony.town.ledger[0]?.text||'Town ledger updated.');
        });
        break;
      case 'takeover':
        await mutate({type:'createSurvivor',playerId:currentId,residentId:id},()=>navigate('map'));
        break;
      case 'map-layer': ui.region=id==='1';render();break;
      case 'tier': ui.tier=Number(id);render();break;
      case 'board-tier': ui.boardTier=Number(id);render();break;
      case 'place':case 'mission':case 'report':case 'character':show(a,id);break;
      case 'clock':case 'guide':case 'ledger':show(a);break;
      case 'my-character':if(actor())show('character',currentId);else openCreation();break;
      case 'create':openCreation();break;
      case 'create-for':openCreation(id);break;
      case 'successor':
        if((store.mode==='table'||store.playerId===id) && E.canReplace(state,id)) openCreation('',id);
        break;
      case 'role':ui.role=id;ui.notice='';render();break;
      case 'close':closeDrawer();break;
      case 'switch':
        if(store.mode==='club'||!person(id))return;
        setActive(id);toast('Now playing as '+person(id).name+'.');navigate('map');break;
      case 'join':case 'leave':case 'assist':
        if(!actor()){openCreation(id);return;}
        await mutate({type:a,playerId:currentId,missionId:id,...(a==='join'&&ui.role?{role:ui.role}:{})});break;
      case 'advance':{
        if(!store.canAdvance)return;
        const minutes=Number(id);if(!Number.isFinite(minutes)||minutes<1)return;
        await mutate({type:'advance',minutes},before=>{
          const report=state.reports?.[0];
          if(report&&report.id!==before.reports?.[0]?.id){ui.drawer={kind:'report',id:report.id};ui.notice='';}
        });break;
      }
      case 'upgrade':{
        const sid=ui.drawer?.id;if(!sid||(store.mode==='club'&&sid!==store.playerId))return;
        await mutate({type:'upgrade',playerId:sid,stat:id},()=>toast(id+' improved.'));break;
      }
      case 'retry':window.location.reload();break;
      case 'reset-broken':
        if(store.mode==='table'&&window.confirm('Erase the unreadable private practice save and start a new table?')){
          try {await store.act({type:'reset'});window.location.reload();} catch(e){loadError(e);}
        }break;
    }
  }
  root.addEventListener('click',e=>{
    const btn=e.target.closest('[data-action]');
    if(btn&&!btn.disabled){dispatch(btn).catch(error=>{toast(error?.message||'Unable to complete that action.');render();});return;}
    if(e.target.classList.contains('scrim')&&!ui.busy)closeDrawer();
  });
  root.addEventListener('input',e=>{if(e.target.id==='survivor-name'&&ui.draft)ui.draft.name=e.target.value;});
  root.addEventListener('change',e=>{
    if(!ui.draft)return;
    if(e.target.name==='background'){ui.draft.background=e.target.value;render();}
    if(e.target.name==='strength'){ui.draft.strength=e.target.value;render();}
  });
  root.addEventListener('submit',e=>{
    if(e.target.id!=='survivor-form')return;
    e.preventDefault();const draft=ui.draft;if(!draft||ui.busy)return;
    if(store.mode==='club'&&actor()&&!ui.replacing){show('character',currentId);return;}
    const id=ui.replacing || (store.mode==='club'?store.playerId:(window.crypto?.randomUUID?.()||('local-'+Date.now()+'-'+Math.random().toString(36).slice(2,10))));
    if(!id){ui.notice='Club identity is unavailable. Reopen the game from DH Games.';render();return;}
    const target=ui.pendingMission;
    mutate({type:'createSurvivor',playerId:id,name:draft.name.trim(),background:draft.background,strength:draft.strength},()=>{
      const created=state.survivors.find(s=>s.id===id);if(created)setActive(created.id);
      ui.draft=null;ui.notice='';ui.pendingMission='';ui.replacing='';ui.role='';
      if(store.memoryOnly)toast('Storage unavailable. Practice ends when you leave.');
      ui.drawer=target?{kind:'mission',id:target}:null;
      latestTrigger=null;
      if (!target) {
        const ops = root.querySelector('.operations');
        if (ops) ops.scrollTop = 0;
      }
      if(!target){ui.view='map';ui.region=false;ui.tier=1;window.scrollTo(0,0);}
      requestAnimationFrame(() => {
        if(target) document.getElementById('drawer-title')?.focus({preventScroll:true});
        else {
          const cue=root.querySelector('.shift-cue');
          if(!cue)return;
          cue.focus({preventScroll:true});
          if(cue.getBoundingClientRect().bottom > window.innerHeight - 76) cue.scrollIntoView({block:'center'});
        }
      });
    });
  });
  document.addEventListener('keydown',e=>{
    if(!ui.drawer)return;
    if(e.key==='Escape'&&!ui.busy){closeDrawer();return;}
    if(e.key!=='Tab')return;
    const d=root.querySelector('.drawer'),els=Array.from(d?.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]')||[])
      .filter(el => (el.type!=='radio' || el.checked) && el.getClientRects().length);
    if(!els.length)return;
    if(e.shiftKey&&(document.activeElement===els[0]||document.activeElement.id==='drawer-title')){e.preventDefault();els[els.length-1].focus();}
    else if(!e.shiftKey&&document.activeElement===els[els.length-1]){e.preventDefault();els[0].focus();}
  });
  function updateArrival() {
    arrival.update({survivor:actor()?.name, practice:store.canAdvance, memoryOnly:store.memoryOnly, day:day(state.minute)}, () => {
      if (!actor()) openCreation();
      else {
        render();
        root.querySelector('.brand')?.focus({preventScroll:true});
      }
    });
  }
  function loadError(error) {
    if (arrival) arrival.hide();
    else {
      document.getElementById('arrival').hidden = true;
      root.hidden = false;
    }
    root.innerHTML='<main class="page-view"><section class="panel"><h1>Colony unavailable</h1><p>'+esc(error?.message||'Your colony could not be opened.')+'</p>'+trigger('retry','Try again',{icon:'clock'})+(store?.mode==='table'&&/saved playtest/.test(error?.message||'')?trigger('reset-broken','Start a new local table',{cls:'btn secondary'}):'')+'</section></main>';
  }
  async function boot() {
    try {
      if(!E||!store||!arrival||!window.VacancyHub||!window.MotelReturns)throw new Error('The game files could not be loaded. Refresh this page.');
      state=await store.load();if(accessLost)return;currentId=store.mode==='club'?(store.playerId||''):readActive();bindActor();
      updateArrival();
      store.subscribe?.(next=>{
        if(ui.busy||!next||accessLost)return;
        const changed=JSON.stringify(next)!==JSON.stringify(state);
        if(!changed)return;
        state=next;bindActor();
        updateArrival();
        if(root.hidden)return;
        if(ui.drawer?.kind==='create')return;
        render();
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
    state=null;
    document.body.classList.remove('drawer-open');
    loadError(new Error(event.detail||'Reopen Vacancy from DH Games.'));
  });
  boot();
})();
