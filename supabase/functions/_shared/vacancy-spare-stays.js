// The guestbook belongs to the motel. Residents and paid staff keep their own rooms.
(() => {
  'use strict';
  const letters = globalThis.VacancySpareData.inn.stays;
  const posts = ['stay0', 'stay1'];
  const calendar = globalThis.ColonyCalendar;
  const day = s => Math.floor(calendar.civil(s.minute, s) / 1440) + 1;

  function init(s) {
    s.stays ??= { opens: 0, credits: [], signed: [] };
    return s;
  }
  function current(s) {
    return s.stays && s.minute >= s.stays.opens ? letters[s.stays.signed.length] : undefined;
  }
  function nextMonday(s) {
    // The club's civil minute zero can be a different day from its UTC origin.
    // The first Monday in the Unix calendar was 4 days after the epoch.
    const origin = s.calendar ? s.calendar.origin + s.calendar.delta : Math.floor(s.syncedAt / 60000) - s.minute;
    return calendar.next(s.minute, s, 7 * 1440, 4 * 1440 + 720 - origin);
  }
  function pending(s, letter) {
    return posts.filter(key => s.staff?.stays?.[key] === letter.id);
  }
  function remaining(s) {
    const letter = current(s);
    return letter ? Math.max(0, 2 - s.stays.credits.length - pending(s, letter).length) : 0;
  }
  function offers(s) {
    const letter = current(s);
    if (!remaining(s)) return {};
    const jobs = {};
    for (const [i, post] of posts.entries()) {
      if (s.staff?.stays?.[post] || s.stays.credits.some(c => c.post === post)) continue;
      const [trade, name] = letter.staff[i];
      jobs[post] = { name, trade, guestId: letter.id };
    }
    return jobs;
  }
  function finish(s, p, post, guestId) {
    const letter = current(s);
    if (!letter || guestId !== letter.id || !posts.includes(post) || s.staff?.stays?.[post] !== guestId) throw Error('That guest has checked out.');
    // A live crew can finish both errands before the staff member returns.
    // The duty still counts for that employee, without spilling into the next stay.
    if (s.stays.credits.length < 2 && !s.stays.credits.some(c => c.post === post)) {
      s.stays.credits.push({ post, date: day(s), label: letter.staff[posts.indexOf(post)][1] });
    }
    return s.stays.credits.length === 2 ? 'A reply is waiting in the guestbook.' : 'Guestbook · 1 of 2';
  }

  function human(s, run, mission, result, tokens) {
    const letter = current(s);
    if (!letter || s.stays.credits.length >= 2 || s.stays.lastHuman === day(s)) return;
    const id = mission.line && mission.stage ? 'night-line-ending' : mission.id;
    if (!letter.humanIds.includes(id) || !['Complete', 'Costly success', 'Clean success', 'Exceptional success'].includes(result.outcome)) return;
    if (s.runs[mission.id] !== run || run.phase !== 'active' || run.endsAt > s.minute || !run.crew.length || run.guestCredited) return;
    run.guestCredited = true;
    s.stays.lastHuman = day(s);
    s.stays.credits.push({ date: day(s), label: mission.name });
    tokens.push('Guestbook · ' + s.stays.credits.length + ' of 2');
  }
  function reason(s, p) {
    const letter = current(s);
    if (!letter) return 'No letter is waiting.';
    if (s.stays.credits.length < 2) return 'Help the guest twice first.';
    if (pending(s, letter).length) return 'The clerk is waiting for the last staff slip.';
    if (s.colony.displaced) return 'Find a new foothold before signing the guestbook.';
    if (p?.condition !== 'Ready' || globalThis.VacancyRaids.busy(s, p.id) ||
      Object.values(s.runs).some(r => r.crew.some(c => c.playerId === p.id) || r.assistants.includes(p.id))) {
      return 'Any free survivor at the motel can sign.';
    }
    return '';
  }
  function act(s, p, a, record) {
    if (!p || p.id !== a.playerId || a.op !== 'sign') throw Error('Choose a reply as your own survivor.');
    const block = reason(s, p);
    if (block) throw Error(block);
    const letter = current(s);
    const choice = letter.answers.findIndex((_, i) => a.target === letter.id + '.' + i);
    if (choice < 0) throw Error('That reply is no longer available. Check the guestbook.');
    const [reply, ending] = letter.answers[choice];
    s.stays.signed.push({ id: letter.id, choice, by: p.name, keyNo:p.keyNo, date: day(s) });
    s.stays.credits = [];
    s.stays.opens = s.stays.signed.length < letters.length ? nextMonday(s) : null;
    record(s, 'stays', letter.title, 'Answered', '“' + reply + '” ' + ending,
      [letter.keepsake], 'The guest left a keepsake in the room.', [p.name]);
    s.reports[0].crewKeys=[p.keyNo];
  }
  globalThis.VacancyStays = { init, current, remaining, offers, finish, human, reason, act };
})();
