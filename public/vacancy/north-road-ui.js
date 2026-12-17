/* North Road uses the existing drawer. Page changes are local. Only act() signs a decision. */
(() => {
  'use strict';
  const N = globalThis.VacancyNorth;
  const lastCall = globalThis.VacancyLastCall;
  const {chapter: D, homecoming: H, map, inn, tune, copy} = globalThis.VacancySpareData;
  const story = D.story;
  const ways = ['ferry', 'signal', 'meeting', 'bus', 'yard'];
  const signed = n => n > 0 ? '+' + n : String(n);

  globalThis.VacancyNorthUI = function road(s, p, ui, h) {
    const {esc, trigger, time, art, go, act, motif} = h;
    const n = s.north, me = p.north ?? {}, reply = N.option(me.answer);
    const held = N.held(p), free = N.free(s, p), active = N.isOpen(s);
    const traced = me.stop || p.staff?.radio || p.staff?.ticket;
    const outcome = D.endings[n.ending], evidence = H.outcome[n.ending];
    const deadline = time(n.deadline ?? N.schedule(s).deadline);
    const opinion = D.votes.find(v => v.id === me.vote);
    const pack = p.goods;
    const [page, detail] = (ui.page || 'home').split(':');
    const text = value => '<p>' + esc(value) + '</p>';
    const fine = value => '<small>' + esc(value) + '</small>';
    const quote = value => '<blockquote>“' + esc(value) + '”</blockquote>';
    const receipt = body => '<div class="sk-road-note">' + body + '</div>';
    const label = (key, value) => '<p class="sk-road-line"><span>' + esc(key) + '</span><b>' + esc(value) + '</b></p>';
    const badge = (id, title) => '<strong class="sk-road-badge">' + motif(id) + esc(title) + '</strong>';
    const next = (target, caption) => go(target, caption, 'sk-road-primary');
    const back = (target = 'home', caption = 'Back to North Road') => go(target, caption, 'sk-road-back');
    const seal = (op, target, title) => act(op, target, title, 'sk-road-primary');
    const busyNote = () => receipt(text(p.condition === 'Ready'
      ? 'Finish your assignment before signing at the motel.' : 'You can read along now. Sign when your survivor is Ready.'));
    const desk = (op, target, title) => free ? seal(op, target, title) : busyNote();
    const lead = (photo, part, title, body) =>
      '<section class="sk-road"><header>' + art(photo, 'sk-road-photo') +
        '<div><span>' + esc(part) + '</span><h3>' + esc(title) + '</h3></div></header>' + body + '</section>';
    const tools = (...entries) => '<div class="sk-road-row">' + entries.join('') + '</div>';
    const trust = () => label('Della’s trust', signed(me.trust));
    const available = () => label('In your pack', pack.food + ' food · ' + pack.water + ' water');
    const routeLink = () => go('map', 'Unfold the road map');
    const clue = p.staff?.radio ? H.opening.radio : p.staff?.ticket ? H.opening.scout :
      'Mile 9. You can hear the wind rattling the glass in the phone booth.';
    const voting = () => active && !reply ? fine(me.eligible
      ? 'The vote is open. Answer Della, then vote by ' + deadline + '.'
      : 'Voting was already open when you arrived. You can still answer Della and help the families until ' + deadline + '.') : '';
    const apology = reply?.id === 'demand' ? H.closing.apology : H.closing.withdrawal;
    const credit = () => me.credited ? 'You already earned Della’s trust bonus.' :
      'Your first trade or delivery earns 1 trust. You can earn this bonus once.';

    function chart() {
      const count = n.yard ? 5 : outcome ? 4 : me.ticket ? 3 : 2;
      const stops = map.nodes.slice(0, count).map((node, i) => ({
        name: (i + 1) + ' · ' + (i === 2 && outcome ? 'Marigold ruins' : node.label),
        point: node.at,
        link: i === 2 && outcome ? 'reveal' : ways[i],
      }));
      const pins = stops.map(({name, point: [x,y], link}, i) =>
        '<button type="button" class="sk-road-pin" aria-label="' + esc(name) + '" data-action="skGo" data-id="' + link +
        '" style="left:' + (100*x/map.viewBox[0]) + '%;top:' + (100*y/map.viewBox[1]) + '%"><b>' + (i+1) + '</b></button>').join('');
      return '<section class="sk-road"><h3>Beyond Six Bells</h3><div class="sk-road-chart" role="group" aria-label="North Road">' +
        pins + '</div>' + fine('Open a stop on the chart or use its number below.') +
        tools(...stops.map(row => go(row.link, row.name))) + back() + '</section>';
    }
    function signal() {
      const passbook = s.colony.town.passbook;
      const history = passbook === 'return' ? D.history.returned : passbook === 'keep' ? D.history.kept :
        passbook === 'held' ? 'The ticket number matches an entry in the ferry list at The Ice Machine.' : D.history.unknown;
      const original=text(H.opening.free)+quote(H.opening.firstWords);
      return lead('mile-nine', 'Part I · Mile 9', 'The call on Inez’s tape',
        (outcome||!me.stop||page==='signal'?original:'<details data-project="north-opening"><summary>Rewind to the first words</summary>'+original+'</details>')+
        text(clue) + text(story.intro) + quote(story.call) +
        receipt(badge('ticket', p.staff?.ticket ? 'The scout’s ticket' : 'A ticket tucked in the cassette case') + text(history)) +
        (outcome || me.ticket ? next('meeting', outcome ? 'Read the first conversation' : 'Follow the road to Marigold')
          : seal('inspect', 'marigold', 'Check the ticket for a stop')) + voting() + routeLink() + (outcome || reply ? back() : ''));
    }
    function opening() {
      if (traced) return signal();
      const hint = page === 'hint' ? receipt(text('That stop is south of the ferry. The caller said nine miles north.')) : '';
      return lead('ferry', 'Part I · Six Bells ferry', 'A message for the motel',
        text(H.opening.free) + quote(H.opening.firstWords) +
        text('Bob slides the route book across the counter. “You find the stop. I’ll find some blankets.”') +
        text('Where was she calling from?') + hint +
        tools(go('hint', 'Mile 4 · South platform'), act('route', '9', 'Mile 9 · North shelter')) +
        fine('Follow the story from the desk. Reading costs no energy or supplies.') + voting());
    }
    function meeting() {
      const previous = s.colony.line?.album?.lunchpail?.ends;
      const memories = H.opening.formerLunch.filter((_,i) => previous?.[i]).map(text).join('');
      const frost = outcome ? 'Della wanted a place for them before the frost.' :
        active && n.mail.still <= s.minute ? 'The first frost has come. There’s ice inside the glass.' :
          'Frost is coming. The glass won’t keep the cold out.';
      const place = outcome && !me.ticket ? 'The clerk’s notes take you from Mile 9 to the Marigold nursery.' : story.meetingPlace;
      const options = outcome ? (reply ? receipt(fine('Your reply') + quote(reply.line) + fine('Della’s answer') + quote(reply.reply)) : '') +
        next('bus', 'Play the last call') + back() : reply ? back('home', 'Read your reply') : next('talk', 'Preview your replies');
      return lead('marigold', outcome ? 'Desk archive · Marigold' : 'Part II · Marigold', 'A room for the night',
        '<div class="sk-fare">' + text(story.ticket) + '<span>' +
          story.times.map((t,i) => '<b role="img" aria-label="' + (i?'Square':'Round') + ' punch at ' + esc(t) + '">' + esc(t) + '</b>').join('') + '</span></div>' +
        text(place + ' ' + story.families) +
        text(story.driver) + text(frost + (outcome?' She asked the motel first.':' Della needs an address for the last bus.')) +
        quote(story.meeting) + options + voting() +
        (memories ? '<details data-project="north-lunch"><summary>From Inez’s lunch pail</summary>' + memories + '</details>' : '') +
        tools(go('signal', 'Replay the call'), routeLink()));
    }
    function talk() {
      const row = N.option(detail);
      if (page === 'answer' && N.mayAnswer(s, p, row)) {
        const delta = row.bond ? signed(row.bond) : 'No change';
        return lead('della', 'Your first reply · Review', 'Answer Della?', quote(row.line) +
          receipt(label('Della’s trust', delta) + label('Supplies spent', 'None') + label('Vote closes', deadline)) +
          (row.bond < 0 ? text('Della will stop trading and taking aid until you apologize. You can still write letters.') : '') +
          text('You can’t change this reply. ' + (!n.deadline ? 'Sending it opens the club vote. Cast your vote separately.' :
            me.eligible ? 'Cast your vote separately after you reply.' : 'You arrived after voting began, so you can’t vote this time.')) +
          desk('answer', row.id, 'Send this reply') + back('talk', 'Choose another reply'));
      }
      const locked = D.answers.filter(a => !N.mayAnswer(s, p, a));
      const more = locked.length ? '<details data-project="north-replies"><summary>Other ways to reply</summary>' +
        locked.map(a => text(a.line) + fine(a.skill + ' ' + a.minimum + ' needed · You have ' + p.stats[a.skill] +
          (a.orFact === 'ledger' ? ' · Or find the ferry passbook' : a.orFact === 'ticket' ? ' · Or send staff to walk the route' : ''))).join('') + '</details>' : '';
      return lead('della', 'Della Shaw · Route 17', 'What do you say?',
        fine('Preview a reply. Your words affect Della’s trust. The motel votes on beds separately.') +
        D.answers.filter(a => N.mayAnswer(s,p,a)).map(a =>
          go('answer:' + a.id, '“' + a.line + '”') + fine((a.skill ? (p.stats[a.skill] >= a.minimum ?
            a.skill + ' ' + a.minimum : a.orFact === 'ticket' ? 'Scout’s ticket' : 'Ferry passbook') + ' · ' : '') +
            (a.bond === 0 ? 'Trust unchanged' : 'Trust ' + signed(a.bond) + (a.bond < 0 ? ' · Counter closes' : '')))).join('') +
        more + back('meeting', 'Read her question'));
    }
    function ballot() {
      const vote = D.votes.find(row => row.id === detail);
      const rule = n.electorate === 1 ? (me.eligible ? copy.solo.body :
        'One survivor was here when the vote began. Their ballot decides it. Without a vote, the motel stays open for trade.') :
        'Shelter or a closed gate needs more than half the votes cast and at least two matching votes. Otherwise the motel trades with Marigold.';
      if (vote && me.eligible) {
        return lead('register', 'Club vote', vote.label, text(vote.help) +
          receipt(label('Current vote', opinion?.label ?? 'None yet') + label('Change until', deadline) + text(rule)) +
          fine('Only the final totals are shared. Voting costs nothing and leaves Della’s trust unchanged.') +
          (opinion === vote ? text('This is already your vote.') : desk('vote', detail, opinion ? 'Change my vote' : 'Cast my vote')) +
          back('ballot', 'Review all options'));
      }
      return lead('marigold', 'Club vote · Until ' + deadline, 'Where should the families stay?',
        text('“I can fit eight cots along that wall,” Bob says. “Give me a hand with the tables and I can fit eight more.”') +
        text('The families need to know where to go when they leave Marigold. Voting costs no supplies or guest beds. Any crate you send is a separate gift.') +
        receipt(text(rule)) +
        (!me.eligible ? text('Only survivors here when voting began can vote. You can still follow the story.') : '') +
        D.votes.map(v => (me.eligible ? go('vote:' + v.id, v.label + (v.id === me.vote ? ' ✓' : '')) : text(v.label)) + fine(v.help)).join('') + back());
    }
    function mail() {
      const letter = H.middle.find(l => l.id === detail && n.mail[l.id] <= s.minute);
      if (letter) {
        const sent = me.letters?.[detail];
        const response = sent != null ? receipt(text('Your reply · “' + letter.choices[sent][0] + '”') + text(letter.choices[sent][1])) :
          active && reply ? text(letter.prompt) + fine('Send one reply by ' + deadline + '. It costs nothing and won’t affect the vote.') +
          letter.choices.map(([caption], i) => act('write', detail + ':' + i, caption)).join('') : fine('Filed without a reply.');
        return lead(({table:'diner', carbon:'ferry', still:'marigold'})[detail], letter.voice + ' · ' + time(n.mail[detail]),
          letter.label, text(lastCall.between[detail]) + quote(letter.body) + response + back('mail', 'All letters') + back());
      }
      return lead('register', 'The night desk', 'Letters under your key',
        H.middle.map((l,i) => n.mail[l.id] > s.minute ? receipt(label('Letter ' + (i+1) + ' · ' + l.voice, time(n.mail[l.id]))) :
          go('mail:' + l.id, l.label) + fine(l.voice + ' · ' + (me.letters?.[l.id] != null ? 'Answered' : active ? 'Awaiting reply' : time(n.mail[l.id])))).join('') +
        fine(active ? 'Write back by ' + deadline + '. You can keep reading after the vote.' : copy.archiveMail.body) + back());
    }
    function relief() {
      if (held) {
        const deliver = page === 'deliver', cancel = page === 'cancel';
        return lead('marigold', 'Evacuation ledger', deliver ? 'Deliver the crate?' : cancel ? 'Break the promise?' : 'Your crate is on hold',
          receipt(label('Reserved', '1 ' + held) + label('Delivery', 'Not sent') + available() + label('Deadline', deadline)) +
          (deliver || cancel ? text(deliver ? 'Marta gets your crate and leaves a note in the passenger book. You can’t take it back.' : copy.break.body) + (deliver ? fine(credit()) : '') +
            desk(page, held, deliver ? 'Give 1 ' + held + ' to Marta' : 'Take the crate back · −1 trust') :
            text('Review the delivery, then sign to send it to Marta. If time runs out, your crate comes back and your trust stays the same.') +
            next('deliver', 'Review delivery') + go('cancel', 'Review withdrawal · −1 trust')) + back());
      }
      const notice = me.aid?.status;
      const blocked = me.trust < 0;
      return lead('marigold', 'Relief desk · One crate', notice ? 'Your promise to Marta' : 'A passenger needs help',
        receipt(available() + trust()) + (notice ? text(notice === 'delivered' ? 'Marta Bell received your ' + me.aid.crate + '. ' + inn.witness[0].line : H.aid[2] + ' You can’t promise another crate.') :
          blocked ? text('Della has closed the counter. Apologize before offering a crate.') :
          text('Marta Bell is packing for the slowest walkers. “If the bus is late I’d like to leave while the children can still see the path.”') +
          fine('Reserve one crate from your pack, then sign to deliver it. You can only do this once.') +
          fine('Withdraw early and lose 1 trust. Leave it until ' + deadline + ' and it comes back without penalty.') +
          (!free ? busyNote() : tune.provisions.filter(k => pack[k] > 0).map(k => seal('pledge', k, 'Reserve 1 ' + k)).join('') ||
            fine('Bring a food or water crate from a mission.'))) + back());
    }
    function exchange() {
      if (page === 'paid' && me.lastGiven) {
        return lead('della', 'Receipt · Exchange ' + me.swaps, 'Crates exchanged', receipt(
          label('Gave', '1 ' + me.lastGiven) + label('Received', '1 ' + N.opposite(me.lastGiven)) + available() + trust()) + back());
      }
      const offer = me.offer;
      function offers() {
        if (!free) return busyNote();
        const calendar = globalThis.ColonyCalendar;
        if (me.swapDay === Math.floor(calendar.civil(s.minute, s) / 1440)) {
          const midnight = calendar.next(s.minute, s, 1440);
          return fine(midnight < n.deadline ? 'You’ve traded today. Come back at ' + time(midnight) + '.' :
            'You’ve traded today. The vote closes before the next trade.');
        }
        const until = Math.min(n.deadline, s.minute + tune.contact.quoteMinutes + (p.staff?.hold ? tune.contact.extraHoldMinutes : 0));
        const choices = tune.provisions.map(item => ({item, reason: N.exchangeError(s,p,item)}));
        const choicesOpen = choices.some(choice => !choice.reason);
        return text('Trade once a day, twice in all. You keep your crate until you confirm.') +
          (choicesOpen ? fine((p.staff?.hold ? 'Asking uses your porter’s hold. ' : '') + 'Ask now to hold the price until ' + time(until) + '.') : '') +
          choices.map(({item,reason}) => reason ? fine(reason) :
            seal('offer', item, 'Offer 1 ' + item + ' for 1 ' + N.opposite(item))).join('');
      }
      const trading = offer ? text('Give 1 ' + offer.give + ' for 1 ' + N.opposite(offer.give) + '. This price expires ' + time(offer.until) + '.') +
        (N.exchangeError(s, p, offer.give) ? fine(N.exchangeError(s, p, offer.give)) :
          fine(credit()) + desk('swap', offer.give + ':' + offer.until, 'Confirm exchange')) : offers();
      return lead('marigold', 'Personal pack · ' + me.swaps + ' of 2 swaps', 'Della’s counter',
        receipt(available() + trust()) + trading + back());
    }
    function response() {
      const waiting = H.middle.filter(l => n.mail[l.id] <= s.minute && me.letters[l.id] == null).length;
      const help = held ? next('relief', 'Deliver or withdraw 1 ' + held) : me.aid ? go('relief', me.aid.status === 'delivered' ? 'Delivered to Marta' : 'Crate returned') :
        me.trust >= 0 ? go('relief', 'Help Marta with a crate') : '';
      const nextMail = H.middle.find(l => n.mail[l.id] > s.minute);
      const mailLabel = waiting ? 'Road mail · ' + waiting + ' unanswered' : nextMail ? 'Next letter · ' + time(n.mail[nextMail.id]) : 'Read your replies';
      const trading = me.trust < 0 ? fine(me.apology ? 'Della won’t trade again. You’ve already apologized once.' : 'Della has closed her counter. You can apologize once.') +
        (!me.apology ? act('amend', 'sorry', 'Apologize to reopen · +1 trust') : '') :
        me.swaps >= tune.contact.exchangesLifetime ? fine('Both trades complete.') :
          go('exchange', me.offer ? 'Review your trade' : 'Trade with Marigold');
      return lead('della', 'Della Shaw · Marigold', 'Della’s answer',
        quote(reply.reply) + receipt(label('Your reply', 'Sent') + trust() +
          label('Your vote', opinion?.label ?? (me.eligible ? 'Not cast yet' : 'Joined after voting began')) +
          (me.aid ? label('Marta’s crate',held ? 'Held · not delivered' : me.aid.status === 'delivered' ? 'Delivered' : 'Returned') : '') +
          label('Vote closes', deadline)) +
        (me.eligible ? next('ballot', opinion ? 'Review or change vote' : 'See voting choices') : text('You can still exchange letters. Only survivors here at the start can vote.')) +
        (held ? help + fine('Send it by ' + deadline + ' or it comes back to your pack.') :
          opinion || !me.eligible ? fine('The clerk will file the result and Della’s next call when voting closes. You can leave the desk.') : '') +
        go('mail', mailLabel) + (held ? '' : help) + trading +
        '<details data-project="north-reply"><summary>Your first reply</summary>' + quote(reply.line) + (me.apology ? text(apology) : '') + '</details>' +
        tools(routeLink(), go('signal', 'Replay the call')));
    }
    function witnessFile() {
      const market = globalThis.VacancyMarket;
      return lead('register', 'The evacuation ledger', 'The passengers’ notes',
        fine('These notes are optional. Open a sealed note with one charge from a brass ticket punch. The Trading Post sells them at level 2.') +
        inn.witness.map(row => receipt(badge('ticket', row.name) + fine(row.item) +
          (row.id === 'marta' && me.aid?.status === 'delivered' ? fine('Marta left this with your delivery receipt.') + text(row.line) :
            me.punches?.includes(row.id) ? text(row.line) :
            market?.has(p, 'punch') ? desk('punch', row.id, 'Reveal a note · 1 punch') :
              fine('Sealed')))).join('') + back());
    }
    function closeBook() {
      const tally = D.votes.map(v => label(v.label, n.counts[v.id])).join('');
      const decision = window.VacancyStory.decision(n);
      const deskNote = {
        allied: 'Bob finds the folding cots in the laundry. By lunch he has a row of cots made up along each wall of the diner.',
        wary: 'Bob writes TRADE on the slate. He leaves the space beside BEDS blank. Inez tries Union Market for a place to sleep.',
        hostile: 'Bob slides the bolt across the gate. From the phone by the window you hear Inez asking how many cots they have up at Mercy Hill.'
      };
      const aid = me.aid;
      const crate = aid?.status === 'returned' ? 'Your ' + aid.crate + ' crate came back. Trust unchanged.' :
        aid?.status === 'delivered' ? 'Marta signed for your ' + aid.crate + '. She left you a note in the evacuation ledger.' :
        aid?.status === 'broken' ? 'You took back the ' + aid.crate + '. Marta repacked for the walk.' : '';
      return lead('register', 'Club decision · ' + time(n.deadline), outcome.name,
        (!reply ? text('Della Shaw called the motel from Mile 9. Eight families were sleeping in the Marigold greenhouses. They needed beds before the frost.') : '') +
        receipt(text(decision) + tally + (opinion ? label('Your vote', opinion.label) : '') +
          (n.ending === 'wary' && n.electorate > 1 ? fine('Shelter or closure needed at least two matching votes and more than half the votes cast.') : '')) +
        text(deskNote[n.ending]) + (crate ? receipt(text(crate)) : '') +
        next('bus', 'Play Della’s recording') + go('recap', 'Read the short version') +
        tools(go('signal', 'Hear the first call'), go('mail', 'Road mail')) + (me.matched ? back() : ''));
    }
    function mercy() {
      if (!me.matched || n.ending !== 'hostile') return '';
      return me.relief ? receipt(text(H.closing.relief)) :
        receipt(text('Eddie left the gym’s address in the book. You can write to the families for free. The motel gate stays shut.') +
          act('relief', 'mercy', 'Send a letter to Mercy Hill'));
    }
    function ending() {
      const note = reply ? receipt(text(D.personal[String(me.trust)]) +
        (me.apology && reply.id === 'demand' ? '' : text(reply.callback)) +
        (me.apology ? text(apology) : '')) : '';
      const games = s.colony.line?.album?.halftime?.ends;
      const hill = n.ending === 'hostile' ? H.opening.formerHill.filter((_,i) => games?.[i]).map(text).join('') : '';
      return lead(outcome.art, 'Part III · ' + outcome.name, outcome.title,
        (page === 'recap' ? text('At six the bus reached the lay-by with nobody at the wheel. Eddie, the morning driver, had seen it take the bend too fast. He ran ahead to warn Della.') +
          text('Eight families got out on foot. The county’s lost property machines killed the two night workers who went back to turn off the heat. Their names were Sal Finch and Ada Pike.') : '') +
        fine(outcome.speaker) + quote(outcome.first) + text(outcome.body) +
        (me.matched ? next('kept', 'Review your keepsake') :
          text('How did the county know where to send that bus? The clerk has a lead.') + next('clue', evidence.action)) +
        note + text(outcome.permanent) +
        (hill ? '<details data-project="north-hill"><summary>From Mercy Hill</summary>' + hill + '</details>' : '') +
        mercy() +
        go('mail', 'Read road mail') + back());
    }
    function match() {
      return lead(outcome.art, evidence.place, evidence.action, text(evidence.line) +
        (page === 'hint' ? receipt(text(evidence.hint)) : '') +
        fine(n.yard ? 'The club found the yard. Match your own clue for a keepsake and the end of the story. Tries are free.' :
          'Match the clue to hear the ending, keep a souvenir and open a new stop for the club. Tries are free.') +
        evidence.options.map((caption, i) => i === evidence.right ? act('match', String(i), caption) : go('hint', caption)).join('') +
        act('match', String(evidence.right), 'Let the clerk solve it for me', 'sk-road-back') + back('end', 'Read the entry again'));
    }
    function kept() {
      return lead(outcome.art, evidence.place, 'A return address',
        text(outcome.evidence) + (n.ending === 'allied' ? text(H.closing.coat) : '') +
        receipt(badge(H.gift[n.ending], evidence.keepsake) + text(evidence.visit)) +
        next('yard', 'Follow the clue to Yard 17') + fine('Read the ending here for free. No raid required.') +
        mercy() + go('end', 'Read the motel register') + back());
    }
    function yard() {
      const raid = s.colony.town.raid;
      const underway = raid?.baseId === 'yard-17';
      const complete = lastCall.archive(s);
      const retired = complete && s.colony.town.yard?.won;
      return lead('yard', 'Municipal Return Yard', 'Return to sender', text(lastCall.yardLead) + text(story.yard) +
        fine('The night clerk') + quote(H.closing.witness) +
        (me.matched ? next('last:0','Stay for the roll call') :
          text('The motel traced the bus here. Play Della’s recording and match your own clue to hear the rest.')+next('decision','Open the register'))+
        fine('The ending is free. '+(retired ? 'All nine files are back at the motel.' : 'Reviewing the optional raid costs nothing.')) +
        (complete ? trigger('story','Read “'+complete.title+'” in the watch log',{id:'watch',icon:'book',cls:'sk-btn'}) : '') +
        (retired ? '' : trigger('raids', underway ? 'View the Yard 17 crew' : 'Review Yard 17', {id:underway ? raid.id : 'yard-17', icon:'compass', cls:'sk-btn'})) +
        (retired || underway ? '' : fine(copy[s.colony.town.yard?.won ? 'replay' : 'yard'].body)) + back());
    }
    function breakfast() {
      return lead('diner', 'The following morning', 'What stayed at the motel', text(evidence.morning) +
        receipt(badge(H.gift[n.ending], evidence.keepsake)) + next('yard', 'Hear the roll call at Yard 17') +
        tools(go('kept', 'My keepsake'), go('end', outcome.name + ' · Revisit'), go('witnesses', 'Passengers'), go('mail', 'Road mail')) +
        tools(go('decision', 'Review the club vote'), routeLink()) + tools(go('signal', 'Hear the first call'), go('bus', 'Replay the recording')));
    }

    function lastPages(){
      const pages=lastCall.pages(s,p), index=Number(detail);
      const scene=pages[index];
      if(!scene)return breakfast();
      const final=index===pages.length-1;
      const notes=[scene.reply,...(scene.notes||[])].filter(Boolean);
      const post=notes.length?'<details class="sk-road-post" data-project="north-post"><summary>Under your key · '+esc(scene.keepsake)+'</summary>'+
        notes.map(text).join('')+'</details>':'';
      const beats='<span class="sk-taps" aria-hidden="true"><i></i><i></i></span>';
      const lines=scene.lines.map((line,i)=>{
        if((index===2||final)&&i===3)return '<p class="sk-last-knocks">'+beats+esc(line)+'</p>';
        return text(line);
      }).join('');
      const onward=final?trigger('nav',scene.button,{id:'map',cls:'sk-btn sk-road-primary'}):next('last:'+(index+1),scene.button);
      return lead(scene.art,'The roll call · '+(index+1)+' of '+pages.length,scene.title,
        '<div class="sk-last-pages">'+lines+'</div>'+post+
        (final?'<div class="sk-last-end">The Last Bus from Marigold · End</div>':'')+
        onward+tools(back(index?'last:'+(index-1):'yard','Previous page'),back('home','North Road'))+
        (final?trigger('story','More stories at the motel',{id:'stories',icon:'book',cls:'sk-btn sk-road-back'}):''));
    }

    // A refresh can cross the deadline while a player is viewing a confirmation.
    // Obsolete local screens fall back to the newly available chapter.
    if (page === 'map' && (traced || outcome)) return chart();
    if (page === 'ferry') return lead('ferry', 'Six Bells', 'Inez’s crossing', text(H.opening.ordinary) +
      fine('You can listen from the motel. No ferry shift or energy needed.') + back('map', 'Back to the map'));
    if (page === 'signal' && (traced || outcome)) return signal();
    if (page === 'meeting' && (me.ticket || outcome)) return meeting();
    if (page === 'mail' && (outcome || active && reply)) return mail();
    if (outcome) {
      if (page === 'decision') return closeBook();
      if (page === 'bus') return lead('last-bus', 'The lay-by · Della Shaw', 'The empty bus',
        text(lastCall.decisionBridge) + quote(story.last) + text(story.loss) +
        receipt(text(H.closing.news)) + next('reveal', 'Follow the tracks back to Marigold') + back());
      if (page === 'reveal') return lead('ruins', 'Marigold ruins', 'Under the glass',
        text('Boot prints, big and small, lead away from the greenhouses. At the back, someone took the panes out whole. There isn’t a shard on the path.') +
        lastCall.walk.map(text).join('') + art('sweeper', 'sk-road-strip') + text(story.reveal) + text(H.closing.safe) +
        text(lastCall.vigil) + next('end', 'Read the motel register') + back());
      if (page === 'end' || page === 'recap') return ending();
      if (page === 'yard' && n.yard) return yard();
      if (me.matched) {
        if (page === 'last') return lastPages();
        if (page === 'kept') return kept();
        if (page === 'witnesses') return witnessFile();
        return breakfast();
      }
      return page === 'clue' || page === 'hint' ? match() : closeBook();
    }
    if (!me.ticket) return opening();
    if (!reply) return page === 'talk' || page === 'answer' ? talk() : meeting();
    if (page === 'vote' || page === 'ballot') return ballot();
    if (page === 'exchange' || page === 'paid') return exchange();
    if (['relief','deliver','cancel'].includes(page)) return relief();
    return response();
  };
})();
