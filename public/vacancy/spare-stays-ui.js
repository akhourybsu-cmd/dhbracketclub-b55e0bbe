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
        '</strong>' + cap('Day ' + entry.date + ' · Signed by ' + entry.by) + '</span>';
      if (!full) return '<button type="button" class="sk-stay-gift" data-action="skGo" data-id="read.' +
        esc(entry.id) + '">' + heading + icon('chevron') + '</button>';
      return banner(story, 'From the guestbook') + quote(story.letter) + cap('The motel wrote back') +
        '<p>“' + esc(answer) + '”</p><p>' + esc(ending) + '</p><div class="sk-stay-gift">' + heading + '</div>';
    }

    function humanWork() {
      if (book.lastHuman === today) return note('A crew already helped today. Staff can still help. Crew returns count again at midnight.');
      if (letter.id === 'second-ticket') {
        // A route already reserved by someone else may have no free seats.
        // Prefer a second trip the player can actually choose.
        const lines = s.colony.line.channels;
        const free = c => !globalThis.VacancyLine.jobs(c.call).some(m => s.runs[m.id]);
        const target = lines.find(c => c.branch && free(c)) || lines.find(c => c.branch) || lines.find(free) || lines[0];
        return note(letter.human) +
          trigger('line', target.branch ? 'View the second trip' : 'Open Night Line', { id: lines.indexOf(target), icon: 'radio' });
      }
      return note(letter.human) + letter.humanIds.map(id => {
        const m = E.MISSIONS.find(m => m.id === id);
        const status = E.status(s, id);
        if (status.phase === 'locked') return note(status.reason);
        const label = status.phase === 'active' ? m.name + ' · Back ' + time(status.endsAt) : m.name;
        return trigger('mission', label, { id, icon: id === 'clinic' ? 'plus' : 'wave' });
      }).join('');
    }
    function work() {
      if (s.colony.displaced) return note('The rooms are flooded. The clerk saved the guestbook.') +
        trigger('mission', 'Find shelter first', { id: 'resettle', icon: 'home' });
      const offers = Object.values(G.offers(s));
      return '<div class="sk-stay-work">' + cap('One successful crew return per club day') +
        humanWork() + '</div>' + (offers.length ?
          '<div class="sk-stay-work">' + cap('Staff · 1 food or water each from your pack') +
          offers.map(job => note(job.name)).join('') +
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
        stamps.push(stamp(duty?.name || job[1], duty ? 'Back ' + time(duty.ends) : 'On duty', false));
      }
      body = banner(letter, 'Errands complete · ' + credits.length + ' of 2') + quote(letter.letter);
      if (stamps.length) body += '<ul class="sk-stay-slips">' + stamps.join('') + '</ul>';
      if (remaining) {
        body += note(remaining === 1 ? 'One more errand needs a hand.' : 'Help twice to write back for the motel. Use crews, staff or both.') + work();
      } else if (stamps.length > credits.length) {
        body += note('Both errands covered. Wait for the last worker to return before signing.');
        if (assignments.length) body += trigger('spare', 'My people', { id:'staff', icon:'users', cls:'btn secondary' });
      } else {
        const block = G.reason(s, p);
        const index = letter.answers.findIndex((_, i) => ui.page === 'sign.' + letter.id + '.' + i);
        if (block) body += note(block);
        else if (index !== -1) body += cap('One reply from the whole motel') + quote(letter.answers[index][0]) +
          note('Signing ends this stay for everyone. Your reply stays in the book with the guest’s keepsake.') +
          act('sign', letter.id + '.' + index, 'Sign for the motel') + go('home', 'Review both replies', 'sk-stay-back');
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
