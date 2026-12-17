// Reward art lives outside #app so minute ticks cannot restart a reveal.
(() => {
  'use strict';
  const stage = document.getElementById('reward-stage');
  const app = document.getElementById('app');
  const { amount, art } = window.VacancyPack;
  const { items } = window.VacancyLoot;
  const picture = scene => '<svg class="moment-picture" viewBox="0 0 360 166" aria-hidden="true" focusable="false">' +
    '<use href="assets/keepsakes.svg#' + scene + '"/></svg>';
  const pips = n => '<span class="moment-marks" aria-hidden="true">' +
    Array.from({length:6}, (_, i) => '<i' + (i<n ? ' class="lit"' : '') + '></i>').join('') + '</span>';

  // Small celebrations only come from a newly confirmed change. Never replay the
  // colony journal on load or use a (possibly shared) name to identify a player.
  function change(action, before, after, playerId, mission) {
    const me = s => s.survivors.find(p => p.id === playerId);
    const from = me(before), to = me(after);
    if (!from || !to || to.condition !== 'Ready' || action?.type === 'createSurvivor') return;
    if (action?.type === 'upgrade') {
      const stat = action.stat;
      const val = p => stat === 'Energy' ? p.maxEnergy : p.stats[stat];
      if (val(to) > val(from)) return {
        kind:'upgrade', scene:'upgrade', label:'Training complete',
        title:stat === 'Energy' ? 'Max energy' : stat,
        line:amount(val(from)) + ' → ' + amount(val(to)) + '  ·  +¼ permanent'
      };
    }
    if (action?.type === 'hub' && action.verb === 'buy') {
      const item = items[action.target.split('/')[0]];
      if (item) return {kind:'shop', scene:'haul', label:'Trading post', title:item.name, line:'In your pack · −' + item.price + ' scrap', item:item.art};
    }
    if (action?.type === 'patch' && to.patch?.solved > (from.patch?.solved || 0)) {
      return {kind:'switchboard', scene:'postcard', label:'Switchboard', title:'Lines connected',
        line:to.salvage > from.salvage ? '+1 scrap' : to.patch.solved + ' boards solved'};
    }
    if (to.level !== from.level) return;
    const duty=to.staff?.reports?.[0];
    if (after.reports[0]?.id === before.reports[0]?.id) {
      if(!action&&duty&&from.staff?.jobs?.some(job=>job.ends===duty.minute)&&
        !from.staff.reports?.some(r=>r.minute===duty.minute&&r.title===duty.title)){
        return {kind:'duty',scene:'postcard',label:'Duty slip',title:duty.title,line:'Under your key · My people'};
      }
      return;
    }
    const known = new Set(before.reports.map(r => r.id));
    const recent = after.reports.filter(r => !known.has(r.id));
    const xp = to.xp - from.xp;
    const track = xp > 0 ? '+' + xp + ' XP · ' + to.xp + '/6 to level ' + (to.level+1) : '';
    const find = recent.flatMap(r => r.finds || []).find(f => (f.keyNo?f.keyNo===to.keyNo:f.playerId===playerId) && items[f.id]);
    const raid = recent.find(r => r.raidResult && r.raidResult.total >= r.raidResult.target &&
      window.VacancyRaids.events(before).some(e => e.id === r.eventId && window.VacancyRaids.member(e,playerId)));
    if (raid) {
      const defended = raid.missionId === 'defense';
      const event = before.colony.town[raid.missionId];
      // The yard pays supplies only on the first win. Use the filed receipt,
      // including route bonuses, rather than the advertised base reward.
      const haul=raid.tokens.reduce((total,token)=>{
        const amount=token.match(/(?:^| · )\+(\d+) shared suppl(?:y|ies)(?: · First win)?$/);
        return total+(amount?Number(amount[1]):0);
      },0);
      const archive=raid.tokens.find(token=>token.startsWith('Archive · '));
      return {kind:'raid', scene:defended ? 'upgrade' : 'haul', label:defended ? 'Motel watch' : event.name,
        title:raid.outcome, line:defended?'All stores safe':haul?'+'+haul+' shared supplies':archive||'See the raid report'};
    }
    const own = recent.find(r=>window.MotelReturns.mine(to,r)||
      (!r.crewKeys&&before.runs[r.missionId]?.crew.some(c=>c.playerId===playerId)));
    const job = own && mission(own.missionId);
    const stranded = own && window.VacancyBriefing.rescueTarget(after,own);
    if (stranded) return {kind:'rescue',scene:'postcard',label:'Failed crossing',title:stranded.name+' is stranded',
      line:'Finish a rescue by '+window.ColonyEngine.clock(stranded.rescueBy,after)+'.'};
    if(own?.outcome==='Rescued')return {kind:'relief',scene:'delivery',label:'Back at the motel',
      title:own.tokens.find(t=>t.endsWith(' rescued'))||'Rescued',line:own.crew.join(', ')+' brought them home.'};
    if(own?.outcome==='Did not depart')return {kind:'released',scene:'postcard',label:own.title,
      title:own.outcome,line:'No one spent energy or supplies. Check the Journal.'};
    if(own?.missionId==='resettle')return {kind:'relief',scene:'delivery',label:'A new home',
      title:own.tokens[0],line:'The keys and packs came with us. Check the new rooms.'};
    if(own?.outcome==='Failure')return {kind:'setback',scene:'postcard',label:own.title,
      title:'The crew fell short',line:'Check the Journal for injuries and what came back.'};
    if (job?.line && job.stage && !before.colony.line?.album[job.line]?.ends[job.stage-1] &&
      after.colony.line?.album[job.line]?.ends[job.stage-1]) {
      const both=own.tokens.includes('Both endings found');
      const favors=own.tokens.filter(token=>token==='+1 favor').length;
      return {kind:'postcard',scene:'postcard',label:both?'Both endings found':'New postcard',title:job.name,
        line:favors?'+'+favors+(favors===1?' favor':' favors')+' for the motel':'Journal · Postcard album'};
    }
    if (own && before.colony.requests) {
      const card = window.VacancyRequests.cards(before).find(c =>
        after.colony.requests[c.id].completed > c.completed && own.tokens.some(t => t.startsWith(c.title + ' · ')));
      if (card) return {kind:'request',scene:'delivery',label:'Request filled',title:card.title,line:card.person + ' · See journal'};
    }
    if (find) return {kind:'find', scene:'haul', label:'Found on the road', title:items[find.id].name,
      line:track || 'Added to your pack', item:find.id, xp:to.xp};
    if (xp > 0) return {kind:'practice',scene:'upgrade',label:'Practice',title:job?.name || 'Shift complete',line:track,xp:to.xp};
  }

  function mount({ snapshot, train, icon, esc, mission, store, openReport }) {
    let open, pending, timeout, returnFocus, dismissed;
    let presented;
    const key = s => 'vacancy:level-seen:' + store.roomId + ':' + s.colony.established;
    function alreadySeen(s, id) {
      if (dismissed === id) return true;
      try { return localStorage.getItem(key(s)) === id; } catch { return false; }
    }

    function hide() {
      clearTimeout(timeout);
      stage.replaceChildren();
      if (!open) return;
      open = null;
      app.removeAttribute('inert');
      document.body.classList.remove('moment-open');
      const target = returnFocus?.isConnected && returnFocus !== document.body ? returnFocus :
        app.querySelector('#drawer-title') || app.querySelector('.nav-item.active');
      returnFocus = null;
      target?.focus({preventScroll:true});
    }

    function close(upgrade) {
      const { state, player } = snapshot();
      if (!open || !player || player.promotion?.reportId !== open.id) return hide();
      const reportId = open.id;
      dismissed = reportId;
      try { localStorage.setItem(key(state), reportId); } catch { /* Server receipt still works. */ }
      hide();
      // The club transport serializes this with training, retains an uncertain
      // receipt for retry and publishes the newest state. Never spend a point here.
      store.act({type:'dismissPromotion',playerId:player.id,reportId}).catch(() => {
        if (!app.hidden && !open && snapshot().player?.id === player.id) {
          flash({kind:'sync',scene:'postcard',label:'Connection',title:'Closed on this device',line:'Reconnect to sync with the club.'});
        }
      });
      if (upgrade && player.condition === 'Ready' && player.points) train();
      else window.VacancyAudio?.play('close');
    }

    const closeButton = label => '<button type="button" data-reward="dismiss" class="moment-close" aria-label="' + label + '">' + icon('close') + '</button>';
    function promote(player) {
      const { reportId, from, level, missionId } = player.promotion;
      const ready = player.condition === 'Ready';
      const gain = level - from;
      const title = mission(missionId)?.name;
      const points = '+' + gain + (gain === 1 ? ' point' : ' points');
      const first = !open;
      if (first) returnFocus = document.activeElement;
      open = { id:reportId, ready };
      pending = null;
      clearTimeout(timeout);
      app.setAttribute('inert','');
      document.body.classList.add('moment-open');
      stage.innerHTML = '<div class="moment-shade"><section class="level-ticket" role="dialog" aria-modal="true" ' +
        'aria-labelledby="moment-title" aria-describedby="moment-gains moment-choice" data-moment="promotion">' +
        '<div class="moment-scene">' + picture('promotion') + '<span class="moment-glint"></span>' +
        '<div class="moment-ribbon">Level up</div></div>' +
        '<div class="level-stub"><div class="moment-origin">' + esc(player.name) + (title ? ' · ' + esc(title) : '') + '</div>' +
        '<h2 id="moment-title" tabindex="-1"><span>Level ' + from + '</span>' + icon('chevron') + 'Level ' + level + '</h2>' +
        '<div id="moment-gains"><span>' + art('skill') + points + '</span><span>' + art('energy') + 'Energy refilled</span></div>' +
        '<div class="moment-xp"><b>' + player.xp + '/6 XP</b>' + pips(player.xp) + '<span>Next · Lv. ' + (level+1) + '</span></div>' +
        '<p id="moment-choice">' + (ready ? 'One point adds ¼ to max energy or a skill.' : 'You’re stranded. Your point is safe until you get home.') + '</p>' +
        '<div class="moment-actions">' +
        (ready ? '<button type="button" data-reward="upgrade" class="btn">Choose upgrade' + icon('chevron') + '</button>' : '') +
        '<button type="button" data-reward="dismiss" class="btn secondary">' + (ready ? 'Later' : 'Got it') + '</button></div></div>' +
        closeButton('Close level up') + '</section></div>';
      stage.querySelector('h2').focus({preventScroll:true});
      if (first) window.VacancyAudio?.play('level');
    }

    function flash(note) {
      if (open) return;
      clearTimeout(timeout);
      stage.innerHTML = '<div class="moment-slip" data-moment="' + note.kind + '">' +
        '<div class="moment-thumb">' + picture(note.scene) + (note.item ? art(note.item) : '') + '</div>' +
        '<div role="status" aria-atomic="true"><small>' + esc(note.label) + '</small><b>' + esc(note.title) + '</b>' +
        '<span>' + esc(note.line) + '</span>' + (note.xp ? pips(note.xp) : '') + '</div>' +
        closeButton('Dismiss reward') + '</div>';
      timeout = setTimeout(hide, 4400);
    }

    function refresh() {
      const { state, player, drawer, busy } = snapshot();
      if (!state || !player || player.condition === 'Lost' || app.hidden) {
        pending = null;
        return hide();
      }
      const notice = player.promotion;
      const earned = notice && notice.level === player.level && player.points > 0 && !alreadySeen(state,notice.reportId);
      if (open && (!earned || notice.reportId !== open.id)) hide();
      if (busy || document.hidden) return;
      if (open) {
        if (open.ready !== (player.condition === 'Ready')) promote(player);
        return;
      }
      // A rescue, loss or evacuation comes before the promotion it earned.
      // Use the saved receipt on a cold start, too. Never take over a puzzle.
      if(drawer?.kind==='report'){
        presented=drawer.id;
        if(['rescue','relief','released','setback','practice'].includes(pending?.kind))pending=null;
      }
      if(earned&&(!drawer||drawer.kind==='clock')){
        const receipt=window.MotelReturns.pending(state,player).find(r=>r.id===notice.reportId);
        if(!drawer&&receipt&&receipt.id!==presented&&window.MotelReturns.priority(receipt,player)>=8){
          presented=receipt.id;
          return openReport(receipt.id);
        }
        return promote(player);
      }
      const postcard=drawer?.kind==='report'&&pending?.kind==='postcard';
      if (pending && (!drawer || postcard || ['mission','clock','character','patch','line'].includes(drawer.kind))) {
        const next = pending;
        pending = null;
        if (next.kind==='rescue' && !state.survivors.some(s=>s.condition==='Stranded')) return;
        flash(next);
      }
    }

    stage.addEventListener('click', event => {
      if (!open && event.target.closest('.moment-slip')) return hide();
      const btn = event.target.closest('[data-reward]');
      if (!btn) return;
      if (open) close(btn.dataset.reward === 'upgrade');
      else hide();
    });
    stage.addEventListener('focusin', () => { if (!open) clearTimeout(timeout); });
    stage.addEventListener('focusout', () => {
      if (!open && stage.querySelector('.moment-slip')) timeout = setTimeout(hide, 1800);
    });
    document.addEventListener('keydown', event => {
      if (!open) {
        if (event.key === 'Escape' && stage.querySelector('.moment-slip')) {
          event.preventDefault();
          hide();
        }
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        close(false);
      } else if (event.key === 'Tab') {
        const buttons = [...stage.querySelectorAll('button')];
        const i = buttons.indexOf(document.activeElement);
        const next = i < 0 ? (event.shiftKey ? buttons.length-1 : 0) : (i + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
        event.preventDefault();
        buttons[next].focus();
      }
    });
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('storage', event => {
      const { state } = snapshot();
      if (state && event.key === key(state)) refresh();
    });
    // Once the player moves on, a short receipt should never cover the next screen.
    app.addEventListener('click', () => { if (!open && stage.childElementCount) hide(); }, true);
    return {
      refresh,
      active: () => !!open,
      clear() { pending = null; hide(); },
      settled(action, before, after, id) {
        const note = change(action,before,after,id,mission);
        if (note) pending = note;
      }
    };
  }
  window.VacancyMoments = { mount, picture };
})();
