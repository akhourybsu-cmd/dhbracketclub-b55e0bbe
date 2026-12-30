// The open page carries an unsigned draft. Only the host accepts a key, pays a
// duty, runs the clock or draws a result. Requote on every render, including sync.
(function(root) {
  'use strict';

  const route = (page, fields) => fields ? page + '~' + JSON.stringify(fields) : page;
  const isRed = post => post === 'solo' || post === 'pair';
  const field = ['walk', 'parcel', 'safe', 'pair', 'solo'];
  const symbols = { supper:'meal', radio:'radio', walk:'compass', repair:'tool', recover:'plus', hold:'crate',
    safe:'map', pair:'users', solo:'pin', parcel:'bag' };

  // Later applicants can share a face and a trade with a former worker.
  // Only the original member of staff tells that person's story.
  function biography(w) {
    const { chapter, inn } = root.VacancySpareData;
    const original = chapter.people.find(b => b.id === w.portrait && b.name === w.name);
    return original || inn.roleNotes[w.trade];
  }
  function memory(w) {
    const { inn } = root.VacancySpareData;
    const bio = biography(w);
    const named = !!bio?.id;
    return {
      memory:w.history >= 3 && bio?.memory ? '“' + bio.memory + '”' : '',
      scene:w.history >= 6 ? bio?.returnLine || '' : '',
      patch:w.history >= 10 ? inn.roleNotes[w.trade]?.patch || '' : '',
      exchange:w.history >= 10 && named ? inn.tenDutyScenes[bio.id] : []
    };
  }

  root.VacancyStaffUI = function(s, p, ui, h) {
    const { esc, icon, trigger, duration, time, art, go, act } = h;
    const A = root.VacancyStaff, E = root.ColonyEngine, W = root.VacancyWorld;
    const { inn, tune } = root.VacancySpareData;
    const book = A.state(p), status = A.status(s,p), key = A.nextKey(s,p);
    const applicants = A.applicants(s,p), posts = A.postsFor(s,p);
    const { people, jobs, rooms, reports, memorial } = book;
    const [page, payload] = ui.page.split('~');
    const args = payload ? JSON.parse(payload) : {};
    const { id, post, rows = [] } = args;
    const person = wid => people.find(w => w.id === wid);
    const worker = person(id);
    const applicant = applicants.find(w => w.id === id);
    const name = w => w.name.split(' ')[0];
    const shift = w => jobs.find(j => j.id === w.id || j.partner === w.id);
    const ready = w => !shift(w) && A.availableAt(s,w) <= s.minute;
    const busy = (draft,w) => draft.some(r => r.id === w.id || r.partner === w.id);
    const unused = draft => people.filter(w => ready(w) && !busy(draft,w));
    const others = rows.filter(r => r.id !== id);
    const detail = w => [w.trade,w.second].filter(Boolean).join(' · ');
    const specialty = trade => {
      if (trade === 'Radio operator' && (p.north?.stop || book.ticket || s.north?.ending))
        return 'Can record the call in 60 minutes. You’ve already found the stop.';
      if (trade === 'Porter' && s.north?.ending)
        return 'Can hold trade offers for longer. The North Road counter has closed.';
      return root.VacancySpareData.chapter.people.find(w => w.trade === trade)?.benefit;
    };
    const purpose = (key,def) => {
      if (def.guestId) {
        const guest = inn.stays.find(g => g.id === def.guestId);
        return 'One of two errands for “' + guest.title + '”. Check the guestbook when the worker returns.';
      }
      switch (key) {
        case 'supper': return 'Covers one missing shared supply at midnight. An unused plate expires.';
        case 'radio': return p.north?.stop || book.ticket || s.north?.ending ? 'Keep a copy of the Mile 9 call at the desk.' :
          'Find the caller’s stop. Open North Road to check the ticket.';
        case 'walk': return book.note ? 'Counts as a safe walk. You can only keep one route note at a time.' :
          'Get a route note. It improves the odds on your next search for the case or a risky trip for the coat.' +
          (book.ticket || p.north?.ticket || s.north?.ending ? '' : ' Find the ticket for North Road.');
        case 'repair': return 'Restore one charge to the first worn tool available in your locker when the shift ends.';
        case 'recover': return 'Cut up to 6 hours off staff recovery. A patient still needs 2 hours to rest. Once per injury.';
        case 'hold': return 'Keep your next North Road price for up to a day longer. The hold ends when voting closes.';
        case 'parcel': return book.parcel ? (book.greenhouse ? inn.parcel.success : inn.parcel.empty) :
          inn.parcel.description + ' Read the duty slip to see what came back.';
        case 'safe': return book.lotDay == null ? 'Find the coat tag today. Return another day for the coat.' :
          'You found the tag. One more safe trip brings the coat home.';
        case 'pair': return 'Try for the coat in one trip. The lead sets the pace and is the only one who can be hurt.';
        case 'solo': return 'Try for the coat in one trip. The worker could die.';
        default: return def.detail;
      }
    };
    const supplies = goods => goods.food + ' food · ' + goods.water + ' water';
    const when = w => 'Free ' + time(A.availableAt(s,w));
    const count = n => n === 1 ? '1 duty' : n + ' duties';
    const menu = (to,label) => go(to,label,'sk-reg-sub');
    const back = () => menu('home','Back to the register');
    const note = msg => msg ? '<p class="sk-reg-note">' + esc(msg) + '</p>' : '';
    const warn = msg => msg ? '<p class="sk-reg-warn" role="status">' + esc(msg) + '</p>' : '';
    const say = body => '<blockquote>“' + esc(body) + '”</blockquote>';
    const line = (label,value) => '<div><span>' + esc(label) + '</span><strong>' + esc(value) + '</strong></div>';
    const ticket = body => '<div class="sk-reg-ticket">' + body + '</div>';
    const title = (kicker,label) => '<div class="sk-reg-title"><small>' + esc(kicker) + '</small><h3>' + esc(label) + '</h3></div>';
    const banner = (image,kicker,label) => '<div class="sk-reg-scene">' + art(image,'sk-reg-scene-art') + title(kicker,label) + '</div>';
    const nav = (target,body,cls = '',selected) =>
      '<button type="button" data-action="skGo" data-id="' + esc(target) + '" class="sk-btn sk-reg-nav ' + cls + '"' +
      (selected === undefined ? '' : ' aria-pressed="' + selected + '"') + '>' + body + '</button>';
    const block = (label,sub,extra = '') => '<span class="sk-reg-lines"><b>' + esc(label) + '</b>' +
      (sub ? '<span>' + esc(sub) + '</span>' : '') + extra + '</span>';
    const face = w => '<span class="sk-reg-face" aria-hidden="true">' + art(w.portrait,'sk-reg-pic') + '</span>';
    const pair = (w,sub,extra='') => face(w) + block(w.name,sub,extra);
    const identity = (w,kicker) => '<div class="sk-reg-bio">' + face(w) + '<div>' + title(kicker,w.name) + note(detail(w)) + '</div></div>';
    const tag = n => '<span class="sk-reg-key"><span>0' + n + '</span></span>';
    const links = items => '<div class="sk-reg-links">' + items.join('') + '</div>';
    const lost = () => warn('The register changed. Check the latest list before signing.') + back();
    const entry = (w,msg) => nav(route('record',{id:w.id}),pair(w,detail(w),'<em>' + esc(msg) + '</em>') + icon('chevron'));
    const pack = () => '<div class="sk-reg-pack"><span>' + icon('meal') + p.goods.food + ' food</span><span>' +
      icon('wave') + p.goods.water + ' water</span><span>' + icon('tool') + p.salvage + ' scrap</span></div>';
    const choosePost = w => route('posts',{ id:w.id, rows });
    const withdrawn = job => job.withdrawUntil && job.withdrawUntil > s.minute;
    const withdrawal = job => act('withdraw',job.token,'Withdraw before ' + time(job.withdrawUntil),'sk-reg-withdraw');

    function occupied(w) {
      const job = shift(w);
      if (!job) return entry(w,ready(w) ? 'Ready for a duty' : when(w));
      const signed = withdrawn(job);
      const line = signed ? 'Leaves ' + time(job.withdrawUntil) : 'Back ' + time(job.ends);
      const progress = Math.max(0,Math.min(1,(s.minute - job.starts)/(job.ends - job.starts)));
      const meter = '<progress value="' + progress + '" max="1" aria-label="Duty progress"></progress>';
      return '<div class="sk-reg-active">' + nav(route('record',{ id:w.id }),pair(w,job.name,
        '<em>' + esc(line) + '</em>' + meter) + icon('chevron')) +
        (signed && job.id === w.id ? withdrawal(job) : '') + '</div>';
    }

    function emptyKey() {
      const cost = key.offer.scrap;
      const { level,housing,duties } = key.offer;
      const caption = status.home || (key.reason ? 'Survivor level ' + level + ' · Housing ' + housing +
        (duties ? ' · ' + count(duties) : '') + (cost ? ' · ' + cost + ' scrap' : '') : cost ? cost + ' personal scrap' : 'Free · housing open');
      return nav('key',tag(key.number) + block(rooms ? 'Fit another room' : 'Your first staff key',caption) +
        icon(key.reason ? 'lock' : 'chevron'),'sk-reg-empty');
    }

    function home() {
      const available = people.filter(ready);
      const open = status.free > 0;
      const roster = people.map(occupied).join('');
      const intro = !rooms ? note('Recruit a worker for each room you fit. They can run errands while you’re away.') :
        open && !people.length ? note('Your room is ready. Pick a worker to move in for free.') : '';
      const pick = available.length === 1 ? choosePost(available[0]) : 'plan';
      const start = !available.length ? '' : status.reason ? warn(status.reason) :
        p.goods.food + p.goods.water ? go(pick,'Plan duties') :
          note('One food or water per person. Try the cistern for water.') +
          trigger('nav','Find work',{id:'board',cls:'sk-btn'});
      const first = people.length ? people.length + ' on staff · ' + available.length + ' ready' : 'Staff rooms';
      const fresh = reports[0];
      const slip = fresh ? nav('slips',icon('journal') + block(fresh.title,'Duty slips · ' + time(fresh.minute)) + icon('chevron'),'sk-reg-slip-link') : '';
      const stops = [
        book.ticket || book.radio ? trigger('spare','North Road',{id:'north',cls:'sk-btn sk-reg-sub'}) : '',
        root.VacancyStays.current(s) ? trigger('spare','Guestbook',{id:'stays',cls:'sk-btn sk-reg-sub'}) : ''
      ];
      const pending = status.reopens > s.minute ? note('A key returns to the hook at ' + time(status.reopens) + '.') : '';
      return banner('register','Level ' + p.level + '   /   ' + count(book.duties),first) + pack() +
        intro + start + roster + pending + slip +
        (open ? nav('slate',tag(people.length+1) + block('Meet the applicants',status.free + (status.free === 1 ? ' spare key' : ' spare keys')) + icon('chevron'),'sk-reg-empty') : '') +
        (key.offer ? emptyKey() : '') +
        links([!open && rooms ? menu('slate','Interviews') : '',menu('bill','Tonight’s bill'),...stops]) +
        '<details><summary>How staff keys work</summary>' +
        note('Your staff run errands. Other survivors join your crew. Guests leave requests in the guestbook.') +
        note('Each shift costs one food or water crate from your pack. No survivor energy. Each worker gets one start per club day, at least 12 hours apart.') +
        note('A worker with the right trade finishes 30 minutes sooner. Read the duty slips for results. Successful shifts count toward new rooms and training.') +
        '</details>';
    }

    function fitting() {
      const o = key.offer;
      if (!o) return lost();
      const check = (label,have,required) => required ? line(label,(have >= required ? '✓ ' : '') + have + ' / ' + required) : '';
      return banner('register','Key 0' + key.number,'Fit a room') +
        ticket(check('Level',p.level,o.level) + check('Housing',W.level(s,'housing'),o.housing) +
          check('Successful duties',book.duties,o.duties) + check('Personal scrap',p.salvage,o.scrap)) +
        note('One key makes room for one worker.' + (o.scrap ? ' Only the scrap is spent.' : ' Fitting this room is free.')) +
        (key.reason ? warn(key.reason) + (key.missing.includes('housing') || !W.open(s,'housing') ?
          trigger('hub-place','View Housing',{id:'housing',cls:'sk-btn'}) : '') :
          note('The room stays yours. You can hand out the key now or interview people later.') +
          act('key',String(key.number),o.scrap ? 'Fit room for ' + o.scrap + ' scrap' : 'Fit my first room · Free')) + back();
    }

    function slate() {
      return title('Interviews   /   ' + status.free + ' spare','Who gets the key?') +
        note(applicants.length ? 'New faces at midnight. Pin one interview to keep it on the list. You can hire later.' : 'Come back tomorrow for the next interviews.') +
        applicants.map(w => nav(route('interview',{id:w.id}),pair(w,w.trade,book.pin === w.id ? '<em>Interview pinned</em>' : '') + icon('chevron'))).join('') +
        (!status.free && key.offer ? emptyKey() : '') + back();
    }

    function interview(w) {
      if (!w) return lost();
      const b = biography(w);
      const pinned = book.pin === w.id;
      return identity(w,'Interview') + say(b.interview) + note(specialty(w.trade)) +
        ticket(line('Signing and days off','Free') + line('Per shift','1 food or water crate') + line('Starts','Once per day · 12h apart')) +
        (status.home ? warn(status.home) : status.free ? note('Hiring fills one room. You choose their first duty later.') + act('hire',w.id,'Give ' + name(w) + ' a key') :
          note('You need a spare room. Pin this interview for later.')) +
        act('pin',pinned ? '' : w.id,pinned ? 'Unpin interview' : book.pin ? 'Replace pinned interview' : 'Pin interview','sk-reg-sub') +
        menu('slate','Keep interviewing');
    }

    function record(w) {
      if (!w) return lost();
      const job = shift(w);
      let action;
      if (job) {
        // Guest errands leave the list of open postings as soon as they are assigned.
        const place = job.guestId ? 'Guest room' : posts[job.post]?.place;
        const lead = job.id === w.id;
        const partner = person(lead ? job.partner : job.id);
        action = ticket(line('Duty',job.name) + (place ? line('At',place) : '') +
            (partner ? line(lead ? 'Partner' : 'Lead',partner.name) : '') +
            line('Paid','1 ' + (lead ? job.pay : job.extra) + ' crate') +
            line('Back',time(job.ends)) + line('Earliest next start',time(A.availableAt(s,w)))) +
          note(job.guestId ? 'Check the guestbook when this errand is done.' : purpose(job.post,posts[job.post])) +
          (withdrawn(job) ? note('Withdraw now to recover the crates and shifts.') + withdrawal(job) :
            !isRed(job.post) ? menu(route('recall',{id,token:job.token}),'Call back…') : note('The party has left. No recall.'));
      } else if (!ready(w)) {
        action = ticket(line(w.restUntil > s.minute ? 'Recovering' : 'Off duty',when(w))) +
          note('One start per club day. Allow 12 hours between starts and time to heal.');
      } else {
        action = status.reason ? warn(status.reason) : go(choosePost(w),'Choose a duty');
      }
      const earned = memory(w);
      const first = earned.memory ? title('Three duties','A memory') + '<blockquote>' + esc(earned.memory) + '</blockquote>' :
        note('A memory opens after three successful duties.');
      const second = w.history < 3 ? '' : w.history < 6 ? note('A second trade opens at six duties.') :
        title('Six duties',w.second ? w.second + ' training' : 'Learn a second trade') + note(earned.scene) +
        (w.second ? note(specialty(w.second)) : status.home || !ready(w) ? note(status.home || 'Choose a trade when ' + name(w) + ' is rested and free.') :
          links(w.apprenticeships.map(trade => menu(route('learn',{id,trade}),trade))));
      const patch = earned.patch ? title('Ten duties','Service patch') + note(earned.patch) +
        earned.exchange.map(note).join('') : '';
      return identity(w,count(w.history) + ' complete') + action + first + second + patch +
        (ready(w) && !status.home ? menu(route('transfer',{id}),'Arrange a transfer…') : '') + back();
    }

    function personnel(w) {
      if (!w) return lost();
      const job = shift(w);
      if (page === 'recall' && (!job || job.token !== args.token || isRed(job.post))) return lost();
      if (page === 'learn' && !w.apprenticeships.includes(args.trade)) return lost();
      return identity(w,'Confirm') + (page === 'recall' ?
        ticket(line('Duty',job.name) + line('Back',time(job.ends))) +
          warn('End this duty without a result. You lose today’s shift and 1 ' + job.pay +
            ' crate' + (job.note && !job.tool ? ' plus the route note' : job.payment === 'voucher' ? ' plus the spare charge' : job.tool ? ' plus the tool charge' : '') + '.') +
          act('withdraw',job.token,'Call back ' + name(w),'sk-reg-danger') :
        page === 'learn' ? note(specialty(args.trade)) + note('Training is free. You can’t change this choice. ' + name(w) + ' keeps both skills.') +
          act('train',w.id + ':' + args.trade,'Train as ' + args.trade) :
          warn(w.name + ' will leave for good. You keep the room and receive no scrap.') +
          act('transfer',w.id,'Confirm farewell','sk-reg-danger')) + menu(route('record',{id}),'Go back');
    }

    function slips() {
      const offset = args.offset || 0;
      const chunk = reports.slice(offset,offset+4);
      return title('Duty slips   /   ' + count(book.duties) + ' complete','Under your key') +
        chunk.map(r => '<article class="sk-reg-slip"><small>' + esc(time(r.minute)) + '</small><h4>' +
          esc(r.title) + '</h4>' + note(r.text) + '</article>').join('') +
        links([offset > 0 ? menu(route('slips',{offset:offset-4}),'Newer') : '',
          offset + 4 < reports.length ? menu(route('slips',{offset:offset+4}),'Older') : '']) +
        (memorial.length ? title('In memory','The empty hooks') +
          ticket(memorial.map(r => line(r.name,count(r.history) + ' · ' + time(r.minute))).join('')) : '') + back();
    }

    function bill() {
      const {due,production,projected:free,paid,plate,short,left,kitchen,damage} = E.night(s);
      const supper = kitchen ? (plate ? '1 covered' : 'Not needed') + (kitchen === 'ready' ? ' · Ready' : ' · Cooking') : 'None';
      return banner('diner','Forecast   /   Midnight','Tonight’s bill') +
        ticket(line('After usual savings',due + ' due') + line('Free supplies + harvest',free + production) + line('Paid from stores',paid) +
          line('Emergency plate',supper) + line('Still missing',short) + line('Free after midnight',left)) +
        (short ? warn(damage ? 'Another short night costs the motel 1 shelter.' : 'Two short nights in a row cost the motel 1 shelter.') : '') +
        note('A warm supper covers one missing supply. If the motel has enough at midnight, the plate expires.') +
        note('The forecast counts signed kitchen work. Donations and crew returns can change the bill.') +
        trigger('ledger','Motel status',{icon:'home',cls:'sk-btn'}) + back();
    }

    function draftRow(w,key,pay) {
      const row = { id:w.id,post:key,pay };
      if (key === 'solo') row.name = w.name;
      if (isRed(key) || key === 'parcel') row.note = !!(book.note || root.VacancyMarket?.has(p,'pencil'));
      if (posts[key].guestId) row.guestId = posts[key].guestId;
      return row;
    }

    function chooseWorker() {
      return title('Today’s plan','Whose key?') + pack() +
        unused(rows).map(w => nav(choosePost(w),pair(w,detail(w)) + icon('chevron'))).join('') +
        (rows.length ? menu(route('review',{rows}),'Back to review') : back());
    }

    function duties(w) {
      const road = page === 'field';
      const matching = post => [w.trade,w.second].includes(post.trade);
      const allPosts = Object.entries(posts).filter(([k]) => field.includes(k) === road)
        .sort(([,a],[,b]) => Number(matching(b)) - Number(matching(a)));
      const button = ([key,def]) => {
        // Quote against the whole draft. Two jobs can compete for the last
        // cart charge, so the second job may take longer than it would alone.
        const {reason, job} = preview(w,key);
        const length = job && duration(job.ends - s.minute);
        const text = isRed(key) ? length + ' incl. ' + tune.risk.redWithdrawMinutes + ' min to withdraw' : length;
        const flag = key === 'pair' ? ' · Injury risk' : key === 'solo' ? ' · Permanent loss possible' :
          matching(def) ? ' · ' + def.trade : '';
        return nav(route('crate',{ id,post:key,rows }),icon(reason ? 'lock' : symbols[key] || 'home') +
          block(def.name,reason || text + flag,reason ? '' : '<span>' + esc(purpose(key,def)) + '</span>') + icon('chevron'),
          'sk-reg-duty' + (reason ? ' sk-reg-blocked' : isRed(key) ? ' sk-reg-risk' : matching(def) ? ' sk-reg-match' : ''));
      };
      const marked = key => ['safe','pair','solo'].includes(key);
      const lot = road ? title('Driver’s coat   /   Bus lot',book.coat ? 'Coat recovered' : 'Which way in?') +
        (book.coat ? note('The coat is back at the motel.') : note(book.lotDay == null ? 'The driver’s coat hangs behind the wheel. Two trips on separate days will bring it home safely.' : 'The clerk copied the tag. One more marked road trip brings the coat home safely.') +
          allPosts.filter(([k]) => marked(k)).map(button).join('') +
          (rooms < 2 || book.safeWalks < 3 ? note('For a one-trip attempt, fit two rooms and finish three walks. Route walks and marked road trips count. ' + book.safeWalks + ' done.') : '')) : '';
      const cancel = rows.length ? menu(route('review',{rows}),'Back to review') : back();
      return identity(w,'Choose a duty') + links([
        nav(route('posts',{id,rows}),icon('home') + ' Motel','sk-reg-tab',!road),
        nav(route('field',{id,rows}),icon('compass') + ' Field','sk-reg-tab',road)
      ]) + note('From your pack · 1 food or water per worker. ' + (road ? 'One staff party on the road at a time.' : 'No survivor energy.')) +
        (road && book.note ? note('Route note ready. Staff will use it on the case or a risky trip for the coat.') : '') +
        allPosts.filter(([k]) => !marked(k)).map(button).join('') + lot + cancel;
    }

    // Quote the actual order. A spare charge goes to the first tool, which
    // may belong to a different worker in the same plan.
    const spare = (job,orders) => !!(book.repair && job?.tool && orders.find(order => order.tool) === job);
    const toolCost = (job,orders) => job?.tool ? root.VacancyMarket.spec(job.tool).name +
      (spare(job,orders) ? ' · Uses spare charge' : ' −1 charge') : job?.note ? 'Uses route note' : '';
    function odds(row) {
      if (!isRed(row.post) && row.post !== 'parcel') return '';
      const {success,empty,injured,lost} = A.risk(row.post === 'parcel' ? 'uncertain' : row.post,row.note);
      const values = [[success,'Success','good'],[empty,'Empty return','empty'],[injured,'24h rest','hurt'],[lost,'Permanent loss','lost']].filter(([n]) => n);
      const faces = values.map(([n,,cls]) => ('<i class="sk-reg-' + cls + '"></i>').repeat(n)).join('');
      return '<div class="sk-reg-roll"><div aria-hidden="true">' + faces + '</div>' +
        values.map(([n,text,cls]) => '<span><i class="sk-reg-' + cls + '"></i>' + text + ' ' + n + ' in 12</span>').join('') +
        (row.note ? note((book.note ? 'Your route note' : 'The route pencil') +
          (row.post === 'parcel' ? ' cuts the chance of coming back empty' : ' cuts the risk of injury') +
          ' from 2 in 12 to 1 in 12.' + (row.post === 'solo' ? ' The chance of death stays the same.' : '')) :
          note('Walk the route first for a note. It cuts ' + (row.post === 'parcel' ? 'the chance of an empty return' : 'injury risk') +
          ' to 1 in 12.' + (row.post === 'solo' ? ' It can’t prevent a death.' : ''))) + '</div>';
    }

    function quote(draft) {
      try { return A.plan(s,p,draft); }
      catch(error) { return { reason:error.message }; }
    }
    const packLeft = rows => rows.reduce((stock,row) => {
      stock[row.pay]--;
      if (row.partner) stock[row.extra]--;
      return stock;
    },{ food:p.goods.food,water:p.goods.water });

    function preview(w,post,choices = {}) {
      const left = packLeft(others);
      const current = rows.find(r => r.id === id && r.post === post);
      const row = draftRow(w,post,choices.pay || current?.pay || (left.food > 0 ? 'food' : 'water'));
      const pairPost = post === 'pair';
      const partners = unused(others).filter(q => q !== w);
      if (pairPost && partners.length) {
        row.partner = choices.partner || current?.partner || partners[0].id;
        row.extra = choices.extra || current?.extra || (left.water > Number(row.pay === 'water') ? 'water' : 'food');
      }
      const partner = person(row.partner);
      const proposed = [...others,row];
      const q = quote(proposed);
      const reason = pairPost && !partner ? 'Choose two workers who are free today.' :
        q.reason === root.VacancySpareData.copy.redLocked.body ? 'Needs two keys and three safe walks.' : q.reason;
      return { left,row,pairPost,partners,partner,proposed,q,reason,job:q.orders?.find(j => j.id === id) };
    }

    function crate(w) {
      if (!posts[post]) return lost();
      const { left,row,pairPost,partners,partner,proposed,q,reason,job } = preview(w,post,args);
      const link = changes => route('crate',{rows,id,post,pay:row.pay,partner:row.partner,extra:row.extra,...changes});
      const pay = (employee,field) => '<div class="sk-reg-pay"><strong>' + esc(employee.name) + '</strong>' +
        links(['food','water'].map(k => nav(link({[field]:k}),icon(k === 'water' ? 'wave' : 'meal') +
          '1 ' + k,'sk-reg-tab',row[field] === k))) + '</div>';
      const patient = person(job?.patient);
      const cost = toolCost(job,q.orders);
      const benefit = patient ? line('Care for',patient.name) :
        cost ? line('Automatic',cost) : '';
      const pickPartner = pairPost && partners.length ? title('Both use a shift','Who goes along?') +
        partners.map(q => nav(link({partner:q.id}),pair(q,detail(q)), 'sk-reg-choice',q.id === row.partner)).join('') : '';
      const riskText = post === 'solo' ? warn(w.name + ' could die. ' + (book.lotDay == null ?
          'The safe route takes two visits on separate days.' : 'You have the tag number. One more marked trip is safe.')) :
        pairPost ? warn(name(w) + ' could be injured. Both workers come home.') :
        post === 'safe' ? note('No injury risk.') : '';
      return title(posts[post].place,posts[post].name) + note(purpose(post,posts[post])) +
        riskText + odds(row) + pickPartner + note('Available for this duty · ' + supplies(left)) +
        pay(w,'pay') + (partner ? pay(partner,'extra') : '') +
        (reason ? warn(reason) : ticket(benefit + line('Back',time(job.ends)) + line('Left in pack',supplies(q.left))) +
          go(route('review',{rows:proposed}),'Review plan')) +
        menu(route(field.includes(post) ? 'field' : 'posts',{id,rows}),'Choose another duty') +
        (rows.some(r => r.id === id) ? menu(others.length ? route('review',{rows:others}) : 'home','Remove duty') : '') +
        (rows.length ? menu(route('review',{rows}),'Back to review') : back());
    }

    function review() {
      if (!rows.length || rows.some(r => !person(r.id) || (r.partner && !person(r.partner)))) return lost();
      const q = quote(rows);
      // Bind the exact tool (including none) to the signed quote. If another
      // device changes the locker in transit, the host can reject the order.
      const signed = q.orders && JSON.stringify(rows.map((r,i) => ({...r,tool:q.orders[i].tool})));
      const red = rows.find(r => isRed(r.post));
      const solo = red?.post === 'solo';
      const casualty = red && person(red.id);
      const n = rows.length + Number(red?.post === 'pair');
      const assignments = rows.map(r => {
        const w = person(r.id);
        const job = q.orders?.find(j => j.id === r.id);
        const tool = toolCost(job,q.orders);
        const receipt = (w,pay) => pair(w,posts[r.post]?.name || 'Posting closed',
          '<em>1 ' + pay + (job ? ' · Back ' + esc(time(job.ends)) : '') + (w.id === r.id && tool ? ' · ' + esc(tool) : '') + '</em>');
        return nav(route('crate',{id:w.id,post:r.post,rows}),receipt(w,r.pay) + icon('chevron')) +
          (r.partner ? nav(route('crate',{id:w.id,post:r.post,rows}),receipt(person(r.partner),r.extra) + icon('chevron')) : '');
      }).join('');
      const add = unused(rows);
      const addButton = !add.length || red ? '' :
        menu(add.length === 1 ? route('posts',{id:add[0].id,rows}) : route('plan',{rows}),'Add a duty');
      const summary = q.reason ? warn(q.reason) : ticket(line('Pay now',supplies(q.used)) +
        line('Left in pack',supplies(q.left)) + line('Your energy',E.availableEnergy(s,p.id) + ' · unchanged') +
        line('Still free on staff',add.map(name).join(', ') || 'Nobody') +
        q.orders.map(job=>{
          const next = A.availableAt(s,{...person(job.id),lastDay:job.day,lastAt:job.starts});
          return line([job.id,job.partner].filter(Boolean).map(id=>name(person(id))).join(' & ') + ' · next shift',
            time(Math.max(next,job.ends)) + (isRed(job.post)?' if unharmed':''));
        }).join('')) +
        (!q.left.food && !q.left.water ? note('This spends your last provision.') : '');
      if (page === 'sign' && red && !q.reason) {
        const warning = solo ? 'If ' + casualty.name + ' dies, the room opens next midnight. Their name stays in the memorial.' :
          casualty.name + ' could need 24 hours of rest. Both people will come home.';
        const trip = q.orders.find(job => isRed(job.post));
        return title('Bus lot   /   Final decision',solo ? 'Send ' + name(casualty) + ' alone?' : 'Send both people?') +
          warn(warning) + odds(red) + note(toolCost(trip,q.orders)) + summary +
          note('Withdraw the bus lot party before ' + time(trip.withdrawUntil) +
            ' for a full refund. After departure there’s no recall.' + (rows.length > 1 ? ' Other duties start now and cannot be refunded.' : '')) +
          act('dispatch',signed,solo ? 'Risk ' + casualty.name + '’s life' : 'Send the pair','sk-reg-danger') +
          menu(route('review',{rows}),'Go back');
      }
      const sign = q.reason ? '' : red ? go(route('sign',{rows}),'Review ' + name(casualty) + '’s risk','sk-reg-danger') :
        act('dispatch',signed,'Start ' + count(rows.length));
      return title(n + (n === 1 ? ' person' : ' people') + '   /   ' + time(s.minute),'Before you sign') +
        assignments + addButton + summary +
        (q.reason ? '' : (red ? odds(red) : note('A recall ends the duty without a refund.')) + sign) +
        menu('home','Discard plan');
    }

    function show() {
      switch(page) {
        case 'key': return fitting();
        case 'slate': return slate();
        case 'interview': return interview(applicant);
        case 'record': return record(worker);
        case 'recall': case 'transfer': case 'learn': return personnel(worker);
        case 'slips': return slips();
        case 'bill': return bill();
        case 'plan': return chooseWorker();
        case 'field': case 'posts': return worker ? duties(worker) : lost();
        case 'crate': return worker ? crate(worker) : lost();
        case 'review': case 'sign': return review();
        default: return home();
      }
    }
    return '<div class="sk-reg">' + show() + '</div>';
  };
  root.VacancyStaffUI.memory = memory;
})(globalThis);
