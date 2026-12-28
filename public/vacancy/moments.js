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

  // The brass tag hangs from an eyelet. Project the actual shell, inlay and
  // raised facets with one camera so the edges catch the light as it turns.
  // This scene only renders during the reveal, with the printed art as fallback.
  function turnKey(canvas) {
    if (!window.CanvasRenderingContext2D || !window.matchMedia || !window.requestAnimationFrame) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(360 * dpr);
    canvas.height = Math.round(166 * dpr);
    ctx.scale(canvas.width / 360, canvas.height / 166);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const tau = Math.PI * 2;
    const tag = [[0,0],[42,26],[42,82],[0,108],[-42,82],[-42,26]];
    const blank = [[-8,0],[8,0],[14,6],[14,24],[7,30],[7,70],[13,73],[13,79],[6,83],
      [11,87],[11,93],[6,98],[-5,98],[-5,30],[-14,24],[-14,6]];
    const star = Array.from({length:10}, (_,i) => {
      const a = i * tau / 10, r = i%2 ? 12 : 26;
      return [Math.sin(a)*r,54-Math.cos(a)*r];
    });
    const curve = (y,r) => Array.from({length:28}, (_,i) =>
      [Math.cos(i*tau/28)*r, y+Math.sin(i*tau/28)*r]);
    const scale = (shape, k) => shape.map(([x,y]) => [x*k,54+(y-54)*k]);
    const metal = (x,y,width,height,colors) => {
      const g=ctx.createLinearGradient(x,y,x+width,y+height);
      colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
      return g;
    };
    const brass=['#66331d','#daa059','#fff4b9','#dca158','#7b3b1a','#ffda83','#fff4bc','#ab592b'];
    function paint(points,fill,stroke,width=1) {
      ctx.beginPath();
      points.forEach(([x,y])=>ctx.lineTo(x,y));
      if (fill) {ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
      if (stroke) {ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
    }

    // Return a local camera for each separately swinging part. Positive Z
    // points toward the viewer. The front face always stays visible.
    function model(x,y,roll,yaw,pitch) {
      const a=Math.cos(roll), b=Math.sin(roll), c=Math.cos(yaw), d=Math.sin(yaw);
      const e=Math.cos(pitch), f=Math.sin(pitch);
      function project([u,v],z) {
        const i=c*u+d*z, j=e*v+f*(d*u-c*z);
        const lens=420/(420-f*v-e*(c*z-d*u));
        return [x+(a*i-b*j)*lens, y+(b*i+a*j)*lens];
      }
      const face=(shape,z,...style)=>paint(shape.map(p=>project(p,z)),...style);
      function solid(shape,back,front,finish) {
        const edge=shape.map(p=>project(p,back));
        const top=shape.map(p=>project(p,front));
        paint(edge,'#74401e','#2e1d15',2);
        for(let n=0;n<shape.length;n++){
          const m=(n+1)%shape.length;
          const dx=edge[m][0]-edge[n][0], dy=edge[m][1]-edge[n][1];
          if(dx*(top[n][1]-edge[n][1])>dy*(top[n][0]-edge[n][0])) {
            const lit=(dx-dy)/Math.hypot(dx,dy);
            paint([edge[n],edge[m],top[m],top[n]],lit>.4?'#d39145':lit>-.5?'#9f5928':'#673317','#482915',.65);
          }
        }
        paint(top,finish,'#391d13',1.2);
      }
      return {face,solid,project};
    }

    const started=performance.now();
    function draw(now) {
      if (!canvas.isConnected) return;
      const t = reduce.matches || document.hidden ? 1 : Math.min(1, Math.max(0,(now-started)/1230));
      const settle = Math.cos(13*t)*(1-t)**3;
      const yaw = -.34-1.04*settle;
      const glint = 50*settle;
      ctx.clearRect(0,0,360,166);
      const light=ctx.createRadialGradient(177,84,12,177,84,124);
      light.addColorStop(0,'#ffcf70ad');light.addColorStop(1,'#ef891800');
      ctx.fillStyle=light;
      ctx.fillRect(0,0,360,166);
      // Dust suspended in the porch lamp. No continuing render loop.
      for (let i=0;i<28;i++) {
        const x=51+(i*79)%235+t*(i%4-2)*3, y=19+(i*41)%129-t*(i%6+8);
        ctx.beginPath();
        ctx.arc(x,y,.5+i%4*.27,0,tau);
        ctx.fillStyle=i%3?'#ffe6aa82':'#ffb953a8';
        ctx.fill();
      }
      const key=model(193,18,-.65-.27*Math.cos(t*16)*(1-t)**2,.36,-.02);
      key.solid(blank,-5,0,metal(187,18,70,87,brass));
      key.face([[0,30],[0,94]],1,null,'#8a481f',2.8);
      key.face([[-2,30],[-2,94]],1,null,'#fff1ac',1.2);
      key.face(curve(11,5),1,'#30231a','#fff2b8',1.3);
      const fob=model(190,25,.25+.28*settle,yaw,.07);
      fob.solid(tag,-9,0,metal(116-glint,34,116,88,brass));
      fob.face(scale(tag,.94),.5,'#422315','#ffe998',1.3);
      fob.face(scale(tag,.87),1,metal(133-glint,46,89,68,['#133735','#2d5d52','#142f29','#0e211e']),'#c18442',1.3);
      fob.face(scale(tag,.78),1.1,null,'#c9a363',.75);
      fob.face(curve(12,6),2,'#27190f','#f8d789',2.4);
      for(const y of [31,77]) for(const x of [-29,29]) {
        fob.face(curve(y,1.5).map(([u,v])=>[u+x,v]),2,'#edc178');
      }
      fob.face(curve(54,29),1.5,'#0e231ddd','#b88a48',1);
      fob.face(curve(54,27),1.6,null,'#936738',.6);
      for (let i=0;i<24;i++) {
        const a=i*tau/24;
        const tick=r=>[Math.sin(a)*r,54+Math.cos(a)*r];
        fob.face([tick(23.5),tick(25.8)],1.8,null,'#ecc68496',.8);
      }
      fob.face(star,2,'#855023','#572913',3);
      const apex = fob.project([0,54],14);
      // Cut star facets pick up the lamp one at a time as the face rotates.
      for(let i=0;i<10;i++){
        const [x,v]=star[i], [u,w]=star[(i+1)%10];
        const shine=Math.cos(Math.atan2(v+w-108,x+u)+2.1+yaw*2+(i%2 ? 1 : -1));
        const index=Math.round((shine+1)*3);
        paint([fob.project([x,v],4),fob.project([u,w],4),apex],brass[index],brass[index],.7);
      }
      fob.face(star,4,null,'#ffdc8b',.95);
      const ring=metal(179,11,24,19,brass);
      for(const [color,width] of [['#322019',6],[ring,4],['#fff3b8',.9]]){
        ctx.beginPath();
        ctx.ellipse(189,22,12,15,-.17,1.78,6.8);
        ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
      }
      // A short reflection travels through the bevel as the tag settles.
      const gleam=Math.max(0,1-Math.abs(t-.44)*5);
      if(gleam>0) {
        const [x,y]=fob.project(tag[5],1);
        ctx.save();
        ctx.translate(x,y);
        ctx.scale(gleam,gleam);
        paint([[0,-16],[2,-2],[19,0],[2,2],[0,16],[-2,2],[-19,0],[-2,-2]],'#fffcdb');
        ctx.restore();
      }
      canvas.hidden=false;
      if(t<1) requestAnimationFrame(draw);
    }
    draw(started);
  }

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
      if (item) return {kind:'shop', scene:'haul', label:'Trading post', title:item.name, line:'In your pack · −' + item.price + ' scrap', item:item.art,
        quantity:to.pack[item.art], balance:to.salvage};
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

  function mount({ snapshot, train, icon, esc, mission, store, openReport, openFind }) {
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
        '<div class="moment-scene"><div class="moment-stage">' + picture('promotion') +
        '<canvas hidden aria-hidden="true"></canvas><span class="moment-glint"></span></div>' +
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
      turnKey(stage.querySelector('canvas'));
      stage.querySelector('h2').focus({preventScroll:true});
      if (first) window.VacancyAudio?.play('level');
    }

    function flash(note) {
      if (open) return;
      clearTimeout(timeout);
      const link=note.item&&openFind&&['shop','find'].includes(note.kind)&&
        snapshot().player?.pack?.[note.item]&&!snapshot().drawer;
      const detail=note.kind==='shop'?'<span class="moment-balance">'+note.quantity+' packed · '+note.balance+' scrap left</span>':'';
      stage.innerHTML = '<div class="moment-slip" data-moment="' + note.kind + '">' +
        '<div class="moment-thumb">' + picture(note.scene) + (note.item ? art(note.item) : '') + '</div>' +
        '<div role="status" aria-atomic="true"><small>' + esc(note.label) + '</small><b>' + esc(note.title) + '</b>' +
        '<span>' + esc(note.line) + '</span>'+detail+(note.xp ? pips(note.xp) : '')+
        (link?'<button type="button" class="moment-pack" data-reward="pack" data-item="'+esc(note.item)+'">'+
          icon('bag')+'Open pack'+icon('chevron')+'</button>':'')+'</div>'+
        closeButton('Dismiss reward') + '</div>';
      timeout = setTimeout(hide, link?6500:4400);
    }

    function refresh() {
      const { state, player, drawer, busy } = snapshot();
      if (!state || !player || player.condition === 'Lost' || app.hidden) {
        pending = null;
        return hide();
      }
      // A pack shortcut must never cover a newer panel or outlive the stack.
      const link=stage.querySelector('.moment-pack');
      if(link&&(drawer||!player.pack?.[link.dataset.item]))hide();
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
      const btn = event.target.closest('[data-reward]');
      if(!open&&btn?.dataset.reward==='pack'){
        const id=btn.dataset.item;
        hide();
        if(!snapshot().busy&&!snapshot().drawer&&snapshot().player)openFind(id);
        return;
      }
      if (!open && event.target.closest('.moment-slip')) return hide();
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
        // The walking counter has its own filed receipt and pack button.
        // Do not replay that purchase as a second reward after leaving it.
        if(action?.type==='hub'&&action.verb==='buy'&&snapshot().drawer?.kind==='walk-service')return;
        const note = change(action,before,after,id,mission);
        if (note) pending = note;
      }
    };
  }
  window.VacancyMoments = { mount, picture };
})();
