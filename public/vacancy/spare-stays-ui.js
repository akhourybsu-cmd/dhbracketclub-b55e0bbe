(() => {
  'use strict';
  const pictures = { 'quiet-end': 'register', breakfast: 'diner', 'second-ticket': 'mile-nine' };
  const souvenirs = { 'quiet-end': 'screen', breakfast: 'meal', 'second-ticket': 'ticket' };
  const letters = globalThis.VacancySpareData.inn.stays;
  globalThis.VacancyStaysUI = (s, p, ui, h) => {
    const { esc, icon, art, act, go, trigger, motif, time } = h;
    const E = globalThis.ColonyEngine, G = globalThis.VacancyStays;
    const letter = G.current(s), book = s.stays, today = E.day(s.minute, s);
    const { signed, credits } = book;
    const cap = title => '<small class="sk-stay-cap">' + esc(title) + '</small>';
    const note = text => '<p class="sk-stay-note">' + esc(text) + '</p>';
    const quote = text => '<blockquote>“' + esc(text) + '”</blockquote>';
    const banner = (story, status) => '<div class="sk-stay-banner">' + art(pictures[story.id], 'sk-stay-photo') +
      '<div>' + cap(status) + '<h3>' + esc(story.title) + '</h3></div></div>';
    const stamp = (label, status, received) => '<li class="' + (received ? 'sk-stay-earned' : '') + '">' +
      icon(received ? 'check' : 'clock') + '<span>' + esc(label) + '</span><b>' + esc(status) + '</b></li>';
    const page = body => '<div class="sk-stay">' + body + '</div>';

    function keepsake(entry, full) {
      const story = letters.find(l => l.id === entry.id);
      const [answer, ending] = story.answers[entry.choice];
      const heading = motif(souvenirs[story.id]) + '<span><strong>' + esc(story.keepsake) +
        '</strong>' + cap('Day ' + entry.date + ' · ' + entry.by) + '</span>';
      if (!full) return '<button type="button" class="sk-stay-gift" data-action="skGo" data-id="read.' +
        esc(entry.id) + '">' + heading + icon('chevron') + '</button>';
      return banner(story, 'From the guestbook') + quote(story.letter) + cap('The motel wrote back') +
        '<p>“' + esc(answer) + '”</p><p>' + esc(ending) + '</p><div class="sk-stay-gift">' + heading + '</div>';
    }

    function humanWork() {
      if (book.lastHuman === today) return note('A crew already helped today. Send staff now or finish another shift tomorrow.');
      if (letter.id === 'second-ticket') {
        const branch = s.colony.line.channels.findIndex(c => c.branch);
        return note('Listen for the missing passenger. Finish either ending of a Night Line call successfully.') +
          trigger('line', branch === -1 ? 'Pick up the line' : 'Choose an ending', { id: Math.max(0, branch), icon: 'radio' });
      }
      const why = letter.id === 'breakfast' ? 'Bring provisions back from the ferry for breakfast.' :
        'Keep the room dry or bring up clean water.';
      return note(why) + letter.humanIds.map(id => {
        const m = E.MISSIONS.find(m => m.id === id);
        const status = E.status(s, id);
        return status.phase === 'locked' ? note(status.reason) : trigger('mission', m.name, { id, icon: id === 'clinic' ? 'plus' : 'wave' });
      }).join('');
    }
    function work() {
      if (s.colony.displaced) return trigger('mission', 'Find a new foothold', { id: 'resettle', icon: 'home' });
      const offers = Object.values(G.offers(s));
      return '<div class="sk-stay-work">' + cap('One successful crew return per club day') +
        humanWork() + '</div>' + (offers.length ?
          '<div class="sk-stay-work">' + cap('Staff · 1 food or water each from your pack') +
          note(offers.map(job => job.name).join('  /  ')) +
          trigger('spare', p.staff?.people?.length ? 'My people · Plan duties' : 'How to hire staff', { id: 'staff', icon: 'users', cls: 'btn secondary' }) + '</div>' : '') +
        note('Guests wait as long as you need. They use no staff keys or shared beds.');
    }

    const chosen = signed.find(entry => ui.page === 'read.' + entry.id);
    if (chosen) return page(keepsake(chosen, true) + go('home', 'Back to the guestbook'));

    let body = '';
    if (letter) {
      const remaining = G.remaining(s);
      const assignments = p.staff?.jobs.filter(job => job.guestId === letter.id) || [];
      const stamps = credits.map(c => stamp(c.label, 'Day ' + c.date, true));
      for (const [i, job] of letter.staff.entries()) {
        const post = 'stay' + i;
        if (s.staff?.stays?.[post] !== letter.id) continue;
        const duty = assignments.find(order => order.post === post);
        stamps.push(stamp(job[1], duty ? 'Back ' + time(duty.ends) : 'On duty', false));
      }
      body = banner(letter, 'Motel errands · ' + credits.length + ' of 2') + quote(letter.letter);
      if (stamps.length) body += '<ul class="sk-stay-slips">' + stamps.join('') + '</ul>';
      if (remaining) {
        body += note(remaining === 1 ? 'One more errand needs a hand.' : 'Help twice to write back. Crews and staff can share the work.') + work();
      } else if (stamps.length > credits.length) {
        body += note('Both errands covered. You can sign when the last staff slip arrives.');
        if (assignments.length) body += trigger('spare', 'My people', { id:'staff', icon:'users', cls:'btn secondary' });
      } else {
        const block = G.reason(s, p);
        const index = letter.answers.findIndex((_, i) => ui.page === 'sign.' + letter.id + '.' + i);
        if (block) body += note(block);
        else if (index !== -1) body += cap('One reply from the whole motel') + quote(letter.answers[index][0]) +
          note('Signing ends this stay for everyone. Your reply stays in the book with the guest’s keepsake.') +
          act('sign', letter.id + '.' + index, 'Sign for the motel') + go('home', 'Change my answer', 'sk-stay-back');
        else body += cap('Choose a reply to review') + letter.answers.map(([line], i) => go('sign.' + letter.id + '.' + i, line)).join('');
      }
    } else {
      const latest = signed.at(-1);
      if (latest) body = keepsake(latest, true);
      body += note(book.opens === null ? 'All three guests signed out. Their keepsakes are here whenever you come back.' :
        'The next guest arrives Monday at noon, club time. Day ' + E.day(book.opens, s) + '.');
    }
    const prior = letter ? signed : signed.slice(0, -1);
    if (prior.length) body += cap('On the shelf') + [...prior].reverse().map(entry => keepsake(entry, false)).join('');
    return page(body);
  };
})();
