/* North Road uses the existing drawer. Page changes are local. Only act() signs a decision. */
(() => {
  'use strict';
  const N = globalThis.VacancyNorth;
  const {chapter: D, homecoming: H, map, inn, tune, copy} = globalThis.VacancySpareData;
  const story = D.story;
  const ways = ['ferry', 'signal', 'meeting', 'bus', 'yard'];
  const signed = n => n > 0 ? '+' + n : String(n);

  globalThis.VacancyNorthUI = function road(s, p, ui, h) {
    const {esc, icon, trigger, time, art, go, act, motif} = h;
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
    const desk = (op, target, title) => free ? seal(op, target, title) : receipt(text('Return ready and free to sign at the desk.'));
    const lead = (photo, part, title, body) =>
      '<section class="sk-road"><header>' + art(photo, 'sk-road-photo') +
        '<div><span>' + esc(part) + '</span><h3>' + esc(title) + '</h3></div></header>' + body + '</section>';
    const tools = (...entries) => '<div class="sk-road-row">' + entries.join('') + '</div>';
    const trust = () => label('Della’s trust', signed(me.trust));
    const available = () => label('Available', pack.food + ' food · ' + pack.water + ' water');
    const routeLink = () => go('map', 'Unfold the road map');
    const clue = p.staff?.radio ? H.opening.radio : p.staff?.ticket ? H.opening.scout : H.opening.free;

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
      const callback = passbook === 'return' ? 'returned' : passbook === 'keep' ? 'kept' : 'unknown';
      return lead('mile-nine', 'Part I · Mile 9', 'A second voice',
        text(clue) + text(story.intro) + quote(story.call) + receipt(badge('ticket', 'Six Bells · 09') + text(D.history[callback])) +
        (outcome || me.ticket ? text(story.ticket) + next(outcome ? 'reveal' : 'meeting', outcome ? 'Follow the tracks' : 'Follow the road to Marigold')
          : seal('inspect', 'marigold', 'Check the ticket')) + routeLink() + (outcome || reply ? back() : ''));
    }
    function opening() {
      if (traced) return signal();
      const hint = page === 'hint' ? receipt(text('South takes you back to town. Look for nine miles north.')) : '';
      return lead('ferry', 'Part I · Six Bells', 'A note from Inez', text(H.opening.baseLunch) +
        quote('Play this where you can hear the pauses.') +
        text('The clerk mentions a shelter nine miles north of the ferry. Which stop is it?') + hint +
        go('hint', 'Mile 4 · South platform') + act('route', '9', 'Mile 9 · North shelter') +
        fine('Read the route book for free. No staff, energy or supplies needed.'));
    }
    function meeting() {
      const previous = s.colony.line?.album?.lunchpail?.ends;
      const detail = previous?.some(Boolean) ? text(H.opening.formerLunch[previous[1] ? 1 : 0]) : '';
      return lead('marigold', 'Part II · Marigold', 'The price of a seat',
        receipt(badge('ticket', 'One fare · Marigold') + text(story.ticket)) +
        detail + text('Della Shaw, the former driver of Route 17, waits by the greenhouse gate.') + quote(story.meeting) +
        (reply ? back('home', 'Read your reply') : next('talk', 'Choose your words')) + tools(go('signal', 'Replay the call'), routeLink()));
    }
    function talk() {
      const row = N.option(detail);
      if (page === 'answer' && N.mayAnswer(s, p, row)) {
        const delta = row.bond ? signed(row.bond) : 'No change';
        return lead('della', 'Your first reply · Review', 'Answer Della?', quote(row.line) +
          receipt(label('Personal trust', delta) + label('Vote', 'Separate') + label('Cost', 'Free')) +
          text(n.deadline ? 'The club vote closes ' + deadline + '.' :
            'The first reply opens voting for your club. If you answer now, voting closes ' + deadline + ', motel time.') +
          (!n.deadline || me.eligible ? '' : text(copy.lateVoter.body)) +
          desk('answer', row.id, 'Send this reply') + back('talk', 'Choose another reply'));
      }
      const locked = D.answers.filter(a => !N.mayAnswer(s, p, a));
      const more = locked.length ? '<details><summary>Other ways to reply</summary>' +
        locked.map(a => text(a.line) + fine(a.skill + ' ' + a.minimum + ' needed · You have ' + p.stats[a.skill] +
          (a.orFact === 'ledger' ? ' · Or find the ferry passbook' : a.orFact === 'ticket' ? ' · Or send a scout' : ''))).join('') + '</details>' : '';
      return lead('della', 'Della Shaw · Route 17', 'What do you say?',
        fine('Preview a reply. Only the first one you send counts.') +
        D.answers.filter(a => N.mayAnswer(s,p,a)).map(a =>
          go('answer:' + a.id, '“' + a.line + '”') + fine((a.skill ? (p.stats[a.skill] >= a.minimum ?
            a.skill + ' ' + a.minimum : a.orFact === 'ticket' ? 'Scout’s ticket' : 'Ferry passbook') + ' · ' : '') +
            (a.bond === 0 ? 'Trust unchanged' : 'Trust ' + signed(a.bond) + (a.bond < 0 ? ' · Counter closes' : '')))).join('') +
        more + back('meeting', 'Read her question'));
    }
    function ballot() {
      const vote = D.votes.find(row => row.id === detail);
      if (vote && me.eligible) {
        return lead('register', 'Your recommendation', vote.label, text(vote.help) +
          receipt(label('Change until', deadline) + label('Club bill', 'No change') + label('Guest beds', 'No change')) +
          fine('Della remembers your own reply separately.') + desk('vote', detail, 'File recommendation') + back('ballot', 'Review all options'));
      }
      return lead('marigold', 'Club decision · Until ' + deadline, 'Which road home?',
        text(copy.clubScope.body) + receipt(text(n.electorate === 1 && me.eligible ? copy.solo.body : copy.vote.body)) +
        (!me.eligible ? text(copy.lateVoter.body) : '') +
        D.votes.map(v => (me.eligible ? go('vote:' + v.id, v.label + (v.id === me.vote ? ' ✓' : '')) : text(v.label)) + fine(v.help)).join('') + back());
    }
    function mail() {
      const letter = H.middle.find(l => l.id === detail && n.mail[l.id] <= s.minute);
      if (letter) {
        const sent = me.letters?.[detail];
        const response = sent != null ? receipt(text('You sent “' + letter.choices[sent][0] + '”') + text(letter.choices[sent][1])) :
          active && reply ? text(letter.prompt) + letter.choices.map(([caption], i) => act('write', detail + ':' + i, caption)).join('') +
          fine('One note per letter. Your vote and supplies stay the same.') : fine('Filed without a reply.');
        return lead(({table:'diner', carbon:'ferry', still:'marigold'})[detail], letter.voice + ' · ' + time(n.mail[detail]),
          letter.label, quote(letter.body) + response + back('mail', 'All letters') + back());
      }
      return lead('register', 'The night desk', 'Letters under your key',
        H.middle.map(l => n.mail[l.id] > s.minute ? receipt(label('Next post', time(n.mail[l.id]))) :
          go('mail:' + l.id, l.label) + fine(l.voice + ' · ' + (me.letters?.[l.id] != null ? 'Answered' : time(n.mail[l.id])))).join('') +
        fine(active ? 'Catch up any time. Replies close ' + deadline + '.' : copy.archiveMail.body) + back());
    }
    function relief() {
      if (held) {
        const deliver = page === 'deliver', cancel = page === 'cancel';
        return lead('marigold', 'Evacuation ledger', deliver ? 'Deliver the crate?' : cancel ? 'Break the promise?' : 'Your crate is on hold',
          receipt(label('Reserved', '1 ' + held) + available() + label('Deadline', deadline)) +
          (deliver || cancel ? text(deliver ? copy.aid.body : copy.break.body) +
            desk(page, held, deliver ? 'Give 1 ' + held + ' to Marta' : 'Take the crate back · −1 trust') :
            text('Confirm delivery before the deadline. If time runs out, your crate comes back and your trust stays the same.') +
            next('deliver', 'Review delivery') + go('cancel', 'Review breaking the promise')) + back());
      }
      const notice = me.aid?.status;
      return lead('marigold', 'Relief desk · One crate', 'A passenger needs help',
        receipt(available() + trust()) + (notice ? text(notice === 'delivered' ? H.aid[0] + ' ' + inn.witness[0].line : H.aid[2]) :
          text('Reserve a crate now. Sign again to deliver it. Breaking a promise costs one trust. If you miss the deadline, the crate returns for free.') +
          tune.provisions.map(k => pack[k] > 0 ? desk('pledge', k, 'Reserve 1 ' + k) : '').join('') +
          (pack.food || pack.water ? '' : fine('Bring a food or water crate from a mission.'))) + back());
    }
    function exchange() {
      if (page === 'paid' && me.lastGiven) {
        return lead('della', 'Receipt · Exchange ' + me.swaps, 'Crates exchanged', receipt(
          label('Gave', '1 ' + me.lastGiven) + label('Received', '1 ' + N.opposite(me.lastGiven)) + available() + trust()) + back());
      }
      const offer = me.offer;
      const trading = offer ? text('Give 1 ' + offer.give + ' for 1 ' + N.opposite(offer.give) + '. This price expires ' + time(offer.until) + '.') +
        (N.exchangeError(s, p, offer.give) ? fine(N.exchangeError(s, p, offer.give)) :
          desk('swap', offer.give + ':' + offer.until, 'Confirm exchange')) :
        text('Trade once per club date, twice in all. Asking holds a price for one hour. You keep your crate until you sign.') +
        (p.staff?.hold ? fine('Your porter will extend this price by up to one day, until the vote closes.') : '') +
        tune.provisions.map(k => N.exchangeError(s,p,k) ? fine(N.exchangeError(s,p,k)) :
          desk('offer', k, 'Ask for ' + N.opposite(k) + ' in return for ' + k)).join('');
      return lead('marigold', 'Personal pack · ' + me.swaps + ' of 2 swaps', 'Della’s counter',
        receipt(available() + trust()) + trading + back());
    }
    function response() {
      const waiting = H.middle.filter(l => n.mail[l.id] <= s.minute && me.letters[l.id] == null).length;
      const help = held ? next('relief', 'Review 1 ' + held + ' on hold') : me.aid ? go('relief', 'Read your promise') :
        me.trust >= 0 ? go('relief', 'Offer a crate') : '';
      return lead('della', 'Della Shaw · Marigold', 'She remembers',
        quote(reply.reply) + receipt(trust() + label('Vote closes', deadline) + label('Your ballot', opinion?.label ?? (me.eligible ? 'Open' : 'Not on roll'))) +
        (me.eligible ? next('ballot', opinion ? 'Review your vote' : 'Consider the club vote') : text(copy.lateVoter.body)) +
        go('mail', waiting ? 'Road mail · ' + waiting + ' unanswered' : 'Road mail') + help +
        (me.trust < 0 && !me.apology ? act('amend', 'sorry', 'I owe you an apology. · Trust +1') :
          me.trust >= 0 ? go('exchange', me.offer ? 'Review your price' : 'Trade with Marigold') : '') +
        fine('Only the first exchange or delivery earns one trust.') +
        '<details><summary>Your first reply</summary>' + quote(reply.line) + (me.apology ? text(H.closing.apology) : '') + '</details>' +
        tools(routeLink(), go('signal', 'Replay the call')));
    }
    function witnessFile() {
      const market = globalThis.VacancyMarket;
      return lead('register', 'The evacuation ledger', 'Passengers on foot',
        inn.witness.map(row => receipt(badge('ticket', row.name) + fine(row.item) +
          (me.punches?.includes(row.id) || row.id === 'marta' && me.aid?.status === 'delivered' ? text(row.line) :
            market?.has(p, 'punch') ? desk('punch', row.id, 'Reveal a note · 1 punch') :
              fine('A brass ticket punch reveals a note.')))).join('') + back());
    }
    function closeBook() {
      const tally = D.votes.map(v => label(v.label, n.counts[v.id])).join('');
      return lead('register', 'Club decision · ' + time(n.deadline), outcome.name,
        receipt(tally) + text(reply ? copy.closedVote.body : copy.lateJoin.body) +
        (me.aid?.status === 'returned' ? receipt(text('Your ' + me.aid.crate + ' crate came back. Trust unchanged.')) : '') +
        next('bus', 'Play Della’s recording') + go('recap', 'Read the short version') + go('mail', 'Desk mail'));
    }
    function ending() {
      const note = reply ? receipt(text(D.personal[String(me.trust)]) +
        text(me.apology ? H.closing.apology : reply.callback)) : '';
      return lead(outcome.art, 'Part III · ' + outcome.name, outcome.title,
        (page === 'recap' ? text(story.loss) + text(story.reveal) + text(H.closing.safe) : '') +
        fine(outcome.speaker) + quote(outcome.first) + text(outcome.body) +
        (me.matched ? next('kept', 'Review your keepsake') : next('clue', evidence.action)) +
        note + text(outcome.permanent) +
        (me.matched && n.ending === 'hostile' ? me.relief ? text(H.closing.relief) :
          act('relief', 'mercy', 'Send a letter to Mercy Hill') : '') +
        go('mail', 'Read the letters') + back());
    }
    function match() {
      return lead(outcome.art, evidence.place, evidence.action, text(evidence.line) +
        (page === 'hint' ? receipt(text(evidence.hint)) : '') +
        evidence.options.map((caption, i) => i === evidence.right ? act('match', String(i), caption) : go('hint', caption)).join('') +
        fine('Try again for free or ask the clerk to finish the record.') +
        act('match', String(evidence.right), 'Ask the clerk to show me', 'sk-road-back') + back('end', 'Read the entry again'));
    }
    function kept() {
      return lead(outcome.art, evidence.place, outcome.task, receipt(badge(H.gift[n.ending], evidence.keepsake)) +
        text(outcome.evidence) + text(evidence.visit) + next('yard', 'Read the Yard 17 account') + go('end', 'Read the motel register') + back());
    }
    function yard() {
      const raid = s.colony.town.raid;
      return lead('yard', 'Municipal Return Yard', 'Return to sender', text(story.yard) +
        text(H.closing.help) + trigger('raids', 'Review Yard 17', {id:raid?.baseId === 'yard-17' ? raid.id : 'yard-17', icon:'compass', cls:'sk-btn sk-road-primary'}) +
        fine(copy.yard.body) + back());
    }
    function breakfast() {
      return lead('diner', 'The following morning', 'What stayed at the motel', text(evidence.morning) +
        receipt(badge(H.gift[n.ending], evidence.keepsake)) + next('yard', 'Read the Yard 17 account') +
        tools(go('kept', 'My keepsake'), go('end', outcome.name + ' · Revisit'), go('witnesses', 'Passengers'), go('mail', 'Letters')) +
        routeLink() + go('bus', 'Replay the recording'));
    }

    // A refresh can cross the deadline while a player is viewing a confirmation.
    // Obsolete local screens fall back to the newly available chapter.
    if (page === 'map' && (traced || outcome)) return chart();
    if (page === 'ferry') return lead('ferry', 'Six Bells', 'Inez’s crossing', text(H.opening.ordinary) +
      fine('The original ferry shift is still on the Board. This recording costs no energy.') + back('map', 'Back to the map'));
    if (page === 'signal' && (traced || outcome)) return signal();
    if (page === 'mail' && (outcome || active && reply)) return mail();
    if (outcome) {
      if (page === 'bus') return lead('last-bus', 'The lay-by · Della Shaw', 'The empty bus', quote(story.last) + text(story.loss) +
        receipt(text(H.closing.news)) + next('reveal', 'Follow the tracks') + back());
      if (page === 'reveal') return lead('ruins', 'Marigold ruins', 'Under the glass',
        text(story.reveal) + art('sweeper', 'sk-road-strip') + text(H.closing.safe) + next('end', 'Read the motel register') + back());
      if (page === 'end' || page === 'recap') return ending();
      if (page === 'yard' && n.yard) return yard();
      if (me.matched) {
        if (page === 'kept') return kept();
        if (page === 'witnesses') return witnessFile();
        return breakfast();
      }
      return page === 'clue' || page === 'hint' ? match() : closeBook();
    }
    if (!me.ticket) return opening();
    if (page === 'meeting') return meeting();
    if (!reply) return page === 'talk' || page === 'answer' ? talk() : meeting();
    if (page === 'vote' || page === 'ballot') return ballot();
    if (page === 'exchange' || page === 'paid') return exchange();
    if (['relief','deliver','cancel'].includes(page)) return relief();
    return response();
  };
})();
