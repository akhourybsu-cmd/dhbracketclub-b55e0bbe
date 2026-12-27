// The player keeps the desk. The survivor stays with their assigned crew.
(() => {
  'use strict';
  const D = window.VacancyDesk, P = window.VacancyDeskPuzzles;
  const jobs = {
    route: ['Delivery map', 'Plan the truck’s stops', 'Each dot is a house expecting a delivery. The driver has just enough fuel for one pass.', 'You read the turns over the radio. The driver repeats them back, house by house.'],
    water: ['Water cans', 'Measure a ration', 'The diner’s measuring jug cracked. The cook marked the ration with a gold line.', 'The cook pours the measure into the soup pot and hands the empty cans back.'],
    keys: ['Room keys', 'Hang four keys', 'The heaters share fuses. Each row and each column can take one warm room.', 'Four keys on the hooks. Four warm rooms. The lights stayed on.']
  };
  const sketches = {
    route: '<path fill="#b7bc90" d="m4 12 18-6 18 6 18-6v40l-18 6-18-6-18 6z"/><path fill="#eee0b5" d="M22 6v40l18 6V12z"/><path fill="none" stroke="#507e80" stroke-width="5" d="m6 21 9 5 8-2 15 7 17-5"/><path d="M11 41V30l17 5V17l20 4" fill="none" stroke="#974634" stroke-width="3" stroke-dasharray="3 4"/><circle cx="11" cy="41" r="4" fill="#406353"/><path d="M47 24v-15l10 5-10 4" fill="#c85437" stroke="#803f28" stroke-width="2"/>',
    water: '<path d="M14 18 22 7h20l7 11" fill="none" stroke="#c2d1b2" stroke-width="5"/><rect x="10" y="15" width="43" height="41" rx="7" fill="#4a7977"/><path d="M10 31h43v18q0 7-7 7H17q-7 0-7-7z" fill="#345456"/><path d="M14 52V23q0-4 4-4h31" stroke="#a6d4bf" stroke-width="3" fill="none"/><path fill="#b0dfd7" d="M32 23Q17 40 32 44Q47 40 32 23"/><path stroke="#f6ce80" stroke-width="3" d="M44 25h6m-5 7h5m-6 7h6m-5 7h5"/>',
    keys: '<g transform="rotate(30 32 32)"><path fill="#cc744a" d="M34 13q11-6 16 3l5 17-7 17-11-2-9-17z"/><path fill="#ffca83" d="M35 25h14v13H35z"/><path fill="none" stroke="#fce1a2" stroke-width="4" d="M22 25q-7-18 7-20q15-2 13 14"/><path d="M21 15a11 11 0 0 1 4 21v20H13v-6h4v-5h-4v-5h4v-4a11 11 0 0 1 4-21" fill="#deb467" stroke="#936233" stroke-width="2"/><circle cx="21" cy="24" r="4" fill="#3a4739"/></g>'
  };
  const art = kind => '<svg class="fd-art" aria-hidden="true" viewBox="0 0 64 62">' + sketches[kind] + '</svg>';
  // Each full card reveals the next entry in the clerk’s log. Keep these in
  // order so an existing room key picks up at the same place after a reload.
  const register = [
    'I found a red suitcase under the coat hooks and put it in lost property. No name. Somebody had tied a bus ticket to the handle. Bellwether, one way.',
    'Bob held the ticket up to the light. “I’d know that ticket punch anywhere. See the little star? My school bus driver gave me one of these every Friday.”',
    'Bob used to take his ticket stub to the diner. “Good for a slice of pie,” he said. I asked if all the kids got one. He thought a minute. “Must’ve.”',
    'I asked on the radio who’d lost a suitcase. A girl rang from Six Bells. “The red one? Gran left it there for you. Sit on the lid and try the latch.”',
    'I sat down hard on the suitcase. The latch sprang loose. Twelve clean pillowcases, each with an address stitched along the hem in blue thread. I got out the delivery map.',
    'I rang the mill. “Mine’s the one with the roses,” a woman said. “If you find one with ducks on it, that’s my sister’s.” Under the roses, a row of yellow ducks.',
    'The girl called back. “We slept in all those places after the flood. We used the pillowcases to carry our things. Gran promised we’d get them back to everybody.”',
    'We sent eleven home on the water truck. The driver brought back a bag of peaches and a message from the mill. “The ducks got there fine.”',
    'The twelfth address was ours. Bob turned the pillowcase inside out. A child had sewn his name along the seam. The second B was backwards.',
    'He remembered them then. A girl and her gran, in late on foot. “I gave them one night,” he said. He stood there folding that pillowcase for a long time.',
    'The girl and her gran came by at dusk with twelve thank-you notes. Bob propped the suitcase open on the counter and put up a sign. “Going their way? Take one.”',
    'Bob’s letter had a little star punched in one corner. “Dear Bobby, I used to pay for your Friday pie on Thursday. Six years I drove that bus and you never caught me.” He carried two slices of peach pie over to their booth.'
  ];
  const empty = { counts: {}, stamps: [], cards: 0 };
  // One small, replaceable draft per job. Never store rewards or club state here.
  const drafts = new Map();
  const keyFor = (s, p, kind) => ['vacancy:desk:1', window.ColonyStore.roomId, s.colony.established, p.id, kind].join(':');
  function draft(s, p, kind) {
    const key = keyFor(s, p, kind), ticket = String(D.serial(p, kind));
    let work = drafts.get(key);
    if (work?.ticket === ticket) return work;
    const board = D.board(s, p, kind);
    work = { ticket, board, key, moves: P.start(board), hint: null };
    try {
      const saved = JSON.parse(sessionStorage.getItem(key));
      if (saved?.ticket === ticket && P.inspect(board, saved.moves).valid) work.moves = saved.moves;
    } catch { /* Continue in memory if storage is disabled. */ }
    drafts.set(key, work);
    return work;
  }

  // If filing shaved off the last minute, the run has already left the
  // board. Never point at a different crew that took the same job later.
  function filedReport(s,p,last) {
    if (!last.shift) return;
    const [id,start,serial] = last.shift.split('@');
    const dispatch = serial === '0' ? 'legacy-' + start : Number(serial);
    const match = r => r?.missionId === id && r.dispatchId === dispatch && r.crewKeys?.includes(p.keyNo);
    return s.reports.find(match) || (match(p.reportRead?.saved) ? p.reportRead.saved : undefined);
  }

  // From a dead end, find the nearest earlier move with a legal continuation.
  // Work on the local replay only. The player decides when to undo.
  function clueFor(work) {
    if (work.hint === null) return '';
    if (work.hint >= 0) return 'Follow the star. Hints are free.';
    for (let steps=1; steps<=work.moves.length; steps++) {
      if (P.hint(work.board,work.moves.slice(0,-steps)) !== null) {
        return 'Undo ' + steps + (steps === 1 ? ' move' : ' moves') + ', then tap Hint.';
      }
    }
    return 'Reset to start again.';
  }

  function ui(s, p, { trigger, esc, icon, time, mission }) {
    const available = D.open(s, p);
    if (!available) return { link: () => '', detail: () => null };
    const q = D.quote(s, p), desk = p.desk || empty;
    const shift = q.run && mission(q.run.missionId);
    const save = q.minutes ? 'Save ' + q.minutes + ' min' : '';
    const stampText = kind => desk.stamps.includes(kind) ? (save ? 'Repeat job' : 'Practice only') :
      desk.stamps.length === D.kinds.length - 1 ? 'Finish your card' : 'Earn a stamp';
    const stamps = desk.stamps;
    const total = D.kinds.reduce((n, k) => n + D.serial(p, k), 0);
    const back = () => trigger('desk', 'All jobs', {icon:'board', cls:'btn secondary'});
    const note = i => '<blockquote class="fd-note"><small>The red suitcase · ' + (i+1) + ' / ' + register.length +
      (i === register.length-1 ? ' · End' : '') +
      '</small>' + esc(register[i]) + '</blockquote>';
    const returnTime = q.run && time(q.run.endsAt);
    const ticket = kind => stamps.includes(kind) ? 'Stamped' : stamps.length === 2 ? 'Last stamp' : 'Open';
    const recruiting = q.run?.phase === 'recruiting';
    const waiting = recruiting && shift.minCrew > q.run.crew.length;
    const times = !shift ? '' : (recruiting ? 'Starts ' + esc(time(q.run.departsAt)) + ' · ' : '') +
      'Due ' + esc(returnTime);
    const partner = waiting ? '<span class="fd-partner">One more volunteer needed to leave.</span>' : '';
    const rewards = D.rewards(s,p);
    const scrapNote = p.salvage >= 99 ? 'Scrap full (99).' : rewards.scrap ?
      'You earn 1 scrap on your first card after midnight and noon.' :
      'Next scrap at ' + (rewards.period % 2 ? 'midnight.' : 'noon.');
    const supplyNote = rewards.supply ? 'The motel gets 1 supply for the first card anyone fills today.' :
      'The motel already got today’s supply.';
    function link() {
      return '<button type="button" class="fd-link" data-action="desk">' + art('keys') +
        '<span><b><span class="desk-prefix">Work the </span>front desk</b><small>' + (save ? save + ' on your shift' : stamps.length + '/3 stamps') +
        ' · 0 energy cost</small></span>' + icon('chevron') + '</button>';
    }
    function menu() {
      const payout = [rewards.scrap ? '+1 scrap' : '', rewards.supply ? '+1 shared supply' : ''].filter(Boolean).join(' · ');
      const page = desk.cards < register.length ? 'The red suitcase · Page ' + (desk.cards+1) + '/' + register.length : '';
      const punches = D.kinds.map(k => stamps.includes(k) ? '<i class="punched">' + icon('check') + '</i>' : '<i></i>').join('');
      const forecast = shift
        ? '<strong>' + esc(shift.name) + '</strong><span>' + times + '</span>' + partner +
          (save ? '<b>' + save + ' for the crew</b><span>File any job, even a repeat. ' +
            (recruiting ? 'The start time stays fixed. ' : '') + 'Crew saved ' + q.saved + ' of ' + q.limit + ' min.</span>' :
            '<b>' + (q.limit ? 'Crew saved all ' + q.limit + ' min.' : 'Too short to cut time.') + ' You can still earn stamps.</b>')
        : '<strong>Three jobs, three stamps</strong><span>' + (window.VacancyRaids.busy(s,p.id) ?
          'You can earn stamps while on watch or raiding. The timer stays the same.' :
          'Solve a puzzle, then file the job. During a shift, filing can also bring the crew back sooner.') + '</span>';
      return {
        kicker: 'Motel · 0 energy cost', title: 'Front desk',
        body: '<div class="fd-ticket">' + icon('clock') + '<div>' + forecast + '</div></div>' +
          '<div class="fd-jobs">' + D.kinds.map(k => {
            const work = draft(s,p,k), ready = P.verify(work.board, work.moves);
            return '<button type="button" data-action="desk-open" data-id="' + k + '">' + art(k) +
              '<span><b>' + jobs[k][0] + '</b><small>' + (ready ? 'Ready to file' : work.moves ? 'Resume job' : jobs[k][1]) +
              '</small></span><em class="' + (stamps.includes(k) ? 'is-stamped' : '') + '">' +
              (stamps.includes(k) ? icon('check') : '') + ticket(k) + '</em></button>';
          }).join('') + '</div>' +
          '<div class="fd-card"><div class="fd-card-head"><strong>Shift card · ' + stamps.length + '/3</strong>' +
          '<div aria-hidden="true" class="fd-punches">' + punches + '</div></div><span>File one of each job to fill your card.</span>' +
          '<b>' + [payout || 'No payout on this card',page].filter(Boolean).join('<br>') + '</b>' +
          '<small>' + scrapNote + ' ' + supplyNote + '</small></div>' +
          '<div class="fd-history"><span>' + total + (total === 1 ? ' job' : ' jobs') + ' · ' + desk.cards + (desk.cards === 1 ? ' card' : ' cards') + '</span>' +
          (desk.cards ? trigger('desk-book','Read the suitcase log',{icon:'book',cls:'btn secondary'}) : '') + '</div>',
        foot: q.run ? trigger('mission','View shift',{id:q.run.missionId,icon:'clock',cls:'btn secondary'})
          : trigger('nav','Assignments',{id:'board',icon:'board',cls:'btn secondary'})
      };
    }
    function controls(work) {
      const solved = P.verify(work.board, work.moves);
      const tools = trigger('desk-undo','Undo',{disabled:!work.moves,label:'Undo the last move',cls:'btn secondary'}) +
        trigger('desk-reset','Reset',{disabled:!work.moves,label:'Restart this puzzle. Keep your stamps.',cls:'btn secondary'}) +
        trigger('desk-hint','Hint',{disabled:solved,label:'Show one free hint',cls:'btn secondary'});
      const clue = clueFor(work);
      return window.VacancyDeskBoards.render(work.board,work.moves,work.hint) +
        '<div class="fd-tools">' + tools + '</div><div role="status" class="fd-clue">' + clue + '</div>';
    }
    function detail(panel, kind) {
      if (panel === 'desk') return menu();
      if (panel === 'desk-book') return {
        kicker:'Motel log · ' + Math.min(register.length,desk.cards) + '/' + register.length,
        title:'The red suitcase', body: register.slice(0,desk.cards).map((_, i) => note(i)).join('') +
          (desk.cards < register.length ? '<p>Fill the next shift card for another page.</p>' : ''), foot:back()
      };
      if (panel === 'desk-receipt') {
        const last = desk.last;
        if (!last) return menu();
        const next = D.kinds.find(k => !stamps.includes(k) && k !== last.kind) || D.kinds.find(k => !stamps.includes(k));
        const payout = [last.scrap ? '+1 scrap' : '',last.supply ? '+1 shared supply' : ''].filter(Boolean);
        // Teammates may have saved more time while this receipt was open.
        const adjusted = q.run && (last.shift ? last.shift === q.shift :
          last.mission === q.run.missionId && q.run.endsAt <= last.endsAt && s.minute < last.endsAt);
        const report = !adjusted && filedReport(s,p,last);
        const stoodDown = report?.outcome === 'Did not depart';
        const status = adjusted ? times : stoodDown ? 'Did not depart' : 'Shift ended';
        const slip = report ? trigger('report','Read shift report',{id:report.id,icon:'journal',cls:'btn secondary fd-result'}) : '';
        const paid = payout.length ? '<b>' + payout.join(' · ') + '</b>' :
          last.full ? '<b>No payout on this card</b><span>' + scrapNote + ' ' + supplyNote + '</span>' : '';
        return {
          kicker:'Front desk · ' + total + ' filed', title:last.full ? 'Card complete' : 'Job filed',
          body:'<div class="fd-receipt' + (last.full ? ' fd-gold' : '') + '" role="status">' +
            (last.full ? '<div class="moment-scene">' + window.VacancyMoments.picture('delivery') +
              '<span class="moment-glint"></span><div class="moment-ribbon">Card ' + desk.cards + ' · 3/3</div></div>' : art(last.kind)) +
            '<strong>' + (stoodDown ? 'Crew stood down' : last.minutes ? last.minutes + ' min saved' :
            last.full ? 'All three stamps' : last.fresh ? stamps.length + '/3 stamps' : 'Already stamped') + '</strong>' +
            (last.minutes && !last.full ? '<span>' + (last.fresh ? stamps.length + '/3 stamps' : 'Already stamped') + '</span>' : '') +
            (last.minutes ? '<span>' + esc(mission(last.mission).name) + ' · ' + status + '</span>' + (adjusted ? partner : '') : '') +
            '<p>' + jobs[last.kind][3] + '</p>' + paid + '</div>' + slip +
            (last.full && desk.cards <= register.length ? note(desk.cards-1) +
              (desk.cards > 1 ? trigger('desk-book','Read from the beginning',{icon:'book',cls:'btn secondary'}) : '') : '') +
            (!last.full && !last.fresh ? '<p>File '+jobs[next][0]+' for your next stamp.</p>' :
              shift || report ? '' : '<p>No active shift. You can keep filling cards.</p>'),
          foot:trigger('desk-open',jobs[next][0],{id:next, icon:'chevron'}) + back()
        };
      }
      if (!D.kinds.includes(kind)) return menu();
      const work = draft(s,p,kind);
      return {
        kicker:(save ? save + ' · ' : '') + stampText(kind),
        title: jobs[kind][0],
        body:'<div class="fd-work" data-ticket="' + work.ticket + '">' + controls(work) + '</div>' +
          '<p class="fd-story">' + jobs[kind][2] + '</p>',
        foot:trigger('desk-submit', 'File job', {icon:'check',id:work.ticket,disabled:!P.verify(work.board,work.moves)}) + back()
      };
    }
    function edit(kind, btn) {
      const work = draft(s,p,kind), container = btn.closest('.fd-work');
      if (!container || container.dataset.ticket !== work.ticket) return;
      const action = btn.dataset.action, i = Number(btn.dataset.id);
      const { board, moves, ticket } = work;
      work.hint = null;
      if (action === 'desk-hint') work.hint = P.hint(board,moves) ?? -1;
      if (action === 'desk-play') work.moves = P.play(board,moves,i);
      if (action === 'desk-reset') work.moves = '';
      if (action === 'desk-undo') work.moves = moves.slice(0,-1);
      try { sessionStorage.setItem(work.key, JSON.stringify({ ticket, moves:work.moves })); } catch { /* In memory only. */ }
      const panel = btn.closest('.drawer'), submit = panel.querySelector('[data-action=desk-submit]');
      const solved = P.verify(board,work.moves);
      const focused = btn === document.activeElement;
      container.innerHTML = controls(work);
      submit.disabled = !solved;
      panel.querySelector('.drawer-foot .notice')?.remove();
      if (focused) {
        const matching = [...container.querySelectorAll('button:enabled')].find(b =>
          b.dataset.action === action && b.dataset.id === btn.dataset.id);
        const focus = solved ? submit : work.hint === -1 ? container.querySelector('[data-action=desk-undo]') :
          container.querySelector('.vd-hint') || matching || container.querySelector('button:enabled');
        focus?.focus({preventScroll:true});
      }
      window.VacancyAudio?.play(solved ? 'checkin' : action === 'desk-hint' ? 'relay' : 'tick');
    }
    function submission(kind, id) {
      const work = draft(s,p,kind);
      if (id !== work.ticket || !P.verify(work.board,work.moves)) return null;
      return {type:'desk',playerId:p.id,kind,ticket:id,shift:q.shift,moves:work.moves};
    }
    function counter(){
      const shelf=D.kinds.map(k=>{
        const work=draft(s,p,k);
        const status=P.verify(work.board,work.moves)?'Ready to file':work.moves?'Resume':ticket(k);
        return '<button type="button" data-action="desk-open" data-id="'+k+'">'+art(k)+'<strong>'+jobs[k][0]+
          '</strong><span>'+status+'</span></button>';
      }).join('');
      return {kicker:'0 energy · '+stamps.length+'/3 stamps',title:'Front desk',
        body:'<div class="walk-puzzles">'+shelf+'</div><p class="walk-forecast">'+
          (save?save+' for the crew.':stamps.length===2?'Finish the third job to fill your card.':'Solve and file one of each job to fill your card.')+'</p>',
        foot:trigger('walk-details','Shift card & rewards',{icon:'journal',cls:'btn secondary'})};
    }
    return {link,detail,edit,submission,counter};
  }
  // The story log reads the same pages, including when the desk is closed.
  ui.pages = p => register.slice(0, p?.desk?.cards || 0);
  window.VacancyDeskUI = ui;
})();
