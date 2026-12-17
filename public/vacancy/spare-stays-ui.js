(() => {
  'use strict';
  const pictures = { 'quiet-end': 'register', breakfast: 'diner', 'second-ticket': 'mile-nine' };
  const souvenirs = { 'quiet-end': 'screen', breakfast: 'meal', 'second-ticket': 'ticket' };
  const letters = globalThis.VacancySpareData.inn.stays;

  // These notes travel with the signed keepsakes. Even the last one can be
  // read before Marian reaches the motel, so it must leave the reunion open.
  function letterBack(record) {
    if (!record || (record.choice !== 0 && record.choice !== 1)) return;
    const first = record.choice === 0;
    switch (record.id) {
      case 'quiet-end':
        return first ? {
          from: 'Mrs. Honeysuckle',
          body: 'I’m keeping Honeysuckle for the mail. I can hear my mother now. “And how long, may I ask, have you been married to a shrub?”'
        } : {
          from: 'The guest at the quiet end',
          body: 'That morning at six I read my letter right through to the end. Then I read it again. Both times with my back to the door.'
        };
      case 'breakfast':
        return {
          from: 'The man in the window booth',
          body: first
            ? 'I made my tea last all the way to the end of the line. My brother used to finish his at the first stop. Said the second one was too bumpy.'
            : 'That wobble in the pencil line by the gate is mine. I drew the last bit with my left hand. I needed the other one to wave.'
        };
      case 'second-ticket':
        return {
          from: 'The man with two tickets',
          body: first
            ? 'I nearly wrote “Love” in the box for the fare. I sign all my notes to Marian that way, even the ones that just say we’re out of milk.'
            : 'Three springs running I put a stake beside that pear tree. Every time, Marian waited till I’d gone inside and pulled it out.'
        };
    }
  }

  // The signed book survives a move and the loss of old shift reports.
  function finale(s) {
    const signed = s.stays?.signed;
    if (signed?.length !== letters.length) return null;
    const replies = new Map(signed.map(entry => [entry.id, entry.choice]));
    if (!letters.every(({id, answers}) => Number.isInteger(replies.get(id)) && answers[replies.get(id)])) return null;
    return {
      title: 'The booth by the window',
      lines: [
        replies.get('second-ticket') === 0
          ? 'A woman traces the M on the ticket by the phone. “That’s my husband’s writing.” She reads the line he squeezed in under her name. “Oh, thank God. He’s at my sister’s.”'
          : '“It leaned like that the day I planted it.” The woman in the doorway touches the drawing of the pear tree. “I’m Marian. He’s gone to my sister’s.”',
        replies.get('quiet-end') === 0
          ? 'You unfold the screen Mrs. Honeysuckle left behind. In the privacy of that little room, Marian gives you the address.'
          : 'It’s six, the hour the clerk still keeps for private mail. Behind the folding screen, Marian gives you the address.',
        replies.get('breakfast') === 0
          ? 'The low road is under water. You turn the breakfast tray over. Marian traces the old route scratched into the tin. “I can get there from the top of the hill.”'
          : 'The low road is under water. On the breakfast tray, the pencil line turns uphill at the little gate. You copy the route onto a napkin for her.',
        'A few mornings later you’re filling the sugar bowls when the man who left the ticket asks for the booth by the window.',
        '“How many?” you ask, without looking up.',
        '“Two,” say Marian and her husband at exactly the same time.'
      ]
    };
  }

  globalThis.VacancyStaysUI = (s, p, ui, h) => {
    const { esc, icon, art, act, go, trigger, motif, time } = h;
    const E = globalThis.ColonyEngine, G = globalThis.VacancyStays;
    const letter = G.current(s), book = s.stays, today = E.day(s.minute, s);
    const { signed, credits } = book;
    const cap = title => '<small class="sk-stay-cap">' + esc(title) + '</small>';
    const note = text => '<p class="sk-stay-note">' + esc(text) + '</p>';
    const quote = text => '<blockquote>“' + esc(text) + '”</blockquote>';
    const banner = (story, status, picture = pictures[story.id]) => '<div class="sk-stay-banner">' + art(picture, 'sk-stay-photo') +
      '<div>' + cap(status) + '<h3>' + esc(story.title) + '</h3></div></div>';
    const stamp = (label, status, received) => '<li class="' + (received ? 'sk-stay-earned' : '') + '">' +
      icon(received ? 'check' : 'clock') + '<span>' + esc(label) + '</span><b>' + esc(status) + '</b></li>';
    const page = body => '<div class="sk-stay">' + body + '</div>';

    function keepsake(entry, full) {
      const story = letters.find(l => l.id === entry.id);
      if (!story || !Number.isInteger(entry.choice) || !story.answers[entry.choice]) return '';
      const heading = motif(souvenirs[story.id]) + '<span><strong>' + esc(story.keepsake) +
        '</strong>' + cap('Day ' + entry.date + ' · Signed by ' + window.VacancyWorld.signedBy(entry,p)) + '</span>';
      if (!full) return '<button type="button" class="sk-stay-gift" data-action="skGo" data-id="read.' +
        esc(entry.id) + '">' + heading + icon('chevron') + '</button>';
      const [answer, ending] = story.answers[entry.choice];
      const back = letterBack(entry);
      const insert = back ? '<details class="sk-stay-postscript" data-project="guest-note-' + esc(story.id) + '">' +
        '<summary><span>' + cap('A note left behind') + esc(back.from) + '</span>' + icon('chevron') + '</summary>' +
        '<blockquote>' + esc(back.body) + '</blockquote></details>' : '';
      return banner(story, 'From the guestbook') + quote(story.letter) + cap('The motel wrote back') +
        '<p>“' + esc(answer) + '”</p><p>' + esc(ending) + '</p><div class="sk-stay-gift">' + heading + '</div>' + insert;
    }

    function humanWork() {
      if (book.lastHuman === today) return note('A crew already helped today. Staff can still help. Crew returns count again at midnight.');
      if (letter.id === 'second-ticket') {
        // An open second trip is best. A recruiting one may still have room.
        const lines = s.colony.line.channels.map(({call,branch},id) => {
          const jobs = globalThis.VacancyLine.jobs(call).filter(m => Boolean(m.stage) === branch);
          const run = jobs.map(m => s.runs[m.id]).find(Boolean);
          return { id, branch, run, canJoin: jobs.some(m => !E.canJoin(s,p.id,m.id)) };
        });
        const target = lines.find(c => c.branch && !c.run && c.canJoin) || lines.find(c => c.branch && c.canJoin) ||
          lines.find(c => c.canJoin) || lines.find(c => c.branch) || lines[0];
        const cue = !target.branch ? 'Finish the first trip to open two routes. Then take one of them.' :
          target.run?.phase === 'active' ? 'A second trip is out. Due back ' + time(target.run.endsAt) + '.' :
          target.run ? 'A crew has picked a route. Sign-ups close ' + time(target.run.departsAt) + '.' :
          'The first trip is done. Choose one of the two routes.';
        return note(letter.human) + note(cue) +
          trigger('line', target.branch ? 'View the second trip' : 'Open Night Line', { id: target.id, icon: 'radio' });
      }
      return note(letter.human) + letter.humanIds.map(id => {
        const m = E.MISSIONS.find(m => m.id === id);
        const status = E.status(s, id);
        if (status.phase === 'locked') return note(m.name + ' · ' + status.reason);
        const active = status.phase === 'active';
        const label = m.name + (active ? ' · Back ' + time(status.endsAt) :
          status.phase === 'recruiting' ? ' · Leaves ' + time(status.departsAt) : ' · ' + m.energy + ' energy');
        const reason = !active && !status.crew.some(c => c.playerId === p.id) && E.canJoin(s,p.id,id);
        return trigger('mission', label, { id, icon: id === 'clinic' ? 'plus' : 'wave' }) + (reason ? note(reason) : '');
      }).join('');
    }
    const relocate = () => trigger('mission', 'Find shelter first', { id: 'resettle', icon: 'home' });
    function work() {
      if (s.colony.displaced) return note('The clerk saved the guestbook. Find shelter before taking another errand.') + relocate();
      const offers = Object.values(G.offers(s));
      return '<div class="sk-stay-work">' + cap('One successful crew return per club day') +
        humanWork() + '</div>' + (offers.length ?
          '<div class="sk-stay-work">' + cap('Staff · 1 food or water each from your pack') +
          offers.map(job => note(job.name + ' · ' + job.trade + ' 60 min')).join('') +
          note('Any other worker takes 90 minutes. Look under Motel duties.') +
          trigger('spare', p.staff?.people?.length ? 'My people · Plan duties' : 'How to hire staff', { id: 'staff', icon: 'users', cls: 'btn secondary' }) + '</div>' : '') +
        note('Guests wait as long as you need. They use no staff keys or shared beds.');
    }

    const chosen = signed.find(entry => ui.page === 'read.' + entry.id);
    if (chosen) return page(keepsake(chosen, true) + go('home', 'Back to the guestbook'));
    const last = finale(s);
    if (last && ui.page === 'finale') {
      return page(banner(last, 'The last page', 'diner') +
        '<article class="sk-stay-finale">' + last.lines.map(line => '<p>' + esc(line) + '</p>').join('') + '</article>' +
        (globalThis.VacancyGuidance?.finish(s,'All three guests left a keepsake. Their letters are in the guestbook.')||'')+
        go('home', 'Back to the guestbook'));
    }

    let body = '';
    if (letter) {
      const remaining = G.remaining(s);
      const assignments = p.staff?.jobs.filter(job => job.guestId === letter.id) || [];
      const personOnDuty = duty => [p.staff.people.find(w => w.id === duty.id)?.name,duty.name].filter(Boolean).join(' · ');
      const stamps = credits.map(c => stamp(c.label, 'Day ' + c.date, true));
      let lastDue = 0;
      for (const [i, job] of letter.staff.entries()) {
        const post = 'stay' + i;
        if (s.staff?.stays?.[post] !== letter.id) continue;
        const duty = assignments.find(order => order.post === post);
        const due = duty?.ends ?? s.staff.guestSlips?.[post];
        lastDue = Math.max(lastDue,due || 0);
        stamps.push(stamp(duty ? personOnDuty(duty) : job[1], duty ? 'Back ' + time(duty.ends) :
          'On duty' + (due ? ' · Back ' + time(due) : ''), false));
      }
      body = banner(letter, credits.length + ' of 2 errands returned') + quote(letter.letter);
      if (stamps.length) body += '<ul class="sk-stay-slips">' + stamps.join('') + '</ul>';
      if (remaining) {
        body += note(remaining === 1 ? 'One more errand needs a hand.' : 'Help twice to write back for the motel. Send staff, bring a crew back on two different days, or do one of each.') + work();
      } else if (stamps.length > credits.length) {
        body += note('Both errands covered. Wait for the last worker to return before signing.' +
          (lastDue ? ' Check back at ' + time(lastDue) + '.' : ''));
        if (assignments.length) body += trigger('spare', 'My people', { id:'staff', icon:'users', cls:'btn secondary' });
      } else {
        const block = G.reason(s, p);
        const index = letter.answers.findIndex((_, i) => ui.page === 'sign.' + letter.id + '.' + i);
        if (block) body += note(block) + (s.colony.displaced ? relocate() : '');
        else if (index !== -1) body += cap('One reply from the whole motel') + quote(letter.answers[index][0]) +
          note('Signing ends this stay for everyone. You can’t change the reply. It stays here with the guest’s keepsake.') +
          act('sign', letter.id + '.' + index, 'Sign for the motel') + go('home', 'Review both replies', 'sk-stay-back');
        else body += cap('Choose a reply to review') + letter.answers.map(([line], i) => go('sign.' + letter.id + '.' + i, line)).join('');
      }
    } else {
      const latest = signed.at(-1);
      if (latest) body = keepsake(latest, true);
      if (last) body += go('finale', 'Read the last page · Marian');
      else if (book.opens !== null) body += note('The next guest arrives Monday at noon, club time. Day ' + E.day(book.opens, s) + '.');
    }
    const prior = letter ? signed : signed.slice(0, -1);
    if (prior.length) body += cap('On the shelf') + [...prior].reverse().map(entry => keepsake(entry, false)).join('');
    return page(body);
  };
  globalThis.VacancyStaysUI.finale = finale;
  globalThis.VacancyStaysUI.letterBack = letterBack;
})();
