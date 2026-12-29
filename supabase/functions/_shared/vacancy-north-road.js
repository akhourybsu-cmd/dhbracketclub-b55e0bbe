/* North Road. ColonyEngine advances the same club clock for play and offline catch-up.
   Personal letters, recommendations and the one-crate escrow belong to the room key. */
(() => {
  'use strict';
  const cal = globalThis.ColonyCalendar;
  const {chapter, homecoming, tune} = globalThis.VacancySpareData;
  const policy = tune.contact;
  const valid = (condition, message) => { if (!condition) throw Error(message); };
  const provisions = tune.provisions;
  const date = s => Math.floor(cal.civil(s.minute, s) / 1440);
  const opposite = item => item === 'food' ? 'water' : 'food';
  const room = p => p.north ??= {trust: 0, letters: {}, swaps: 0};
  const option = id => chapter.answers.find(row => row.id === id);
  const held = p => p.north?.aid?.status === 'held' && p.north.aid.crate;
  const capacity = (p, item) => tune.market.existingGoodsCapPerKind - Number(held(p) === item);
  const packLimit = (p, item) => (globalThis.VacancyStaff?.capacity(p, item) ?? tune.market.existingGoodsCapPerKind)
    - Number(held(p) === item);
  const isOpen = s => s.north?.deadline > s.minute && !s.north.ending;

  function init(s) {
    s.north ??= {chapter: policy.chapter, yard: false};
    return s;
  }
  function view(s, viewer) {
    for (const p of s.survivors) if (p.id !== viewer) delete p.north;
    return s;
  }
  function free(s, p) {
    return p?.condition === 'Ready' && !globalThis.VacancyRaids.busy(s, p.id) &&
      !Object.values(s.runs).some(r => r.crew.some(row => row.playerId === p.id) || r.assistants.includes(p.id));
  }
  // Recompute each civil noon rather than adding 24h across a DST transition.
  function schedule(s) {
    let noon = s.minute;
    const mail = {};
    for (let i = 1; i <= policy.daysAfterNextNoon + 1; i++) {
      noon = cal.next(noon, s, 1440, 720);
      for (const letter of homecoming.middle) if (letter.day === i) mail[letter.id] = noon;
    }
    return {mail, deadline: noon};
  }
  function open(s, record) {
    const members = s.survivors.filter(p => p.condition !== 'Lost');
    for (const p of members) room(p).eligible = true;
    Object.assign(s.north, schedule(s), {electorate: members.length});
    record(s, 'north', 'A call from Marigold', 'Voting open', chapter.story.meeting,
      ['North Road', globalThis.ColonyEngine.clock(s.north.deadline, s)],
      'Your recommendation is separate from your reply to Della. Read the call in the Journal.');
  }
  function next(s) {
    const n = s.north;
    if (!n?.deadline || n.ending) return Infinity;
    return Math.min(n.deadline, ...Object.values(n.mail).filter(m => m > s.minute),
      ...s.survivors.map(p => p.north?.offer?.until ?? Infinity));
  }
  function refund(p, status) {
    const crate = held(p);
    if (crate) {
      p.goods[crate]++;
      p.north.aid.status = status;
    }
  }
  function tick(s, record) {
    const n = s.north;
    if (!n?.deadline || n.ending) return;
    for (const p of s.survivors) if (p.north?.offer?.until <= s.minute) delete p.north.offer;
    if (s.minute < n.deadline) return;

    const counts = {shelter: 0, trade: 0, close: 0};
    for (const p of s.survivors) {
      const personal = p.north;
      if (personal?.eligible && personal.vote) counts[personal.vote]++;
      refund(p, 'returned');
    }
    const cast = counts.shelter + counts.trade + counts.close;
    const minimum = Math.max(Math.min(2, n.electorate), Math.floor(cast / 2) + 1);
    n.ending = counts.shelter >= minimum ? 'allied' : counts.close >= minimum ? 'hostile' : 'wary';
    n.counts = counts;
    record(s, 'north', 'The last bus from Marigold', 'Voting closed', homecoming.opening.after,
      [cast + (cast === 1 ? ' vote' : ' votes')], 'Open North Road for the recording. The clerk keeps every letter.');
  }
  function mayAnswer(s, p, row) {
    if (!row) return false;
    if (!row.skill) return true;
    if (row.orFact === 'ticket' && p.staff?.ticket) return true;
    if (row.orFact === 'ledger' && ['held', 'return', 'keep'].includes(s.colony.town.passbook)) return true;
    const score = p.stats[row.skill];
    return score >= row.minimum && score <= 4 && Number.isInteger(score * 4);
  }
  function changeTrust(personal, by) {
    const [min, max] = policy.bondRange;
    personal.trust = Math.min(max, Math.max(min, personal.trust + by));
  }
  function rewardTrust(personal) {
    if (personal.credited) return;
    changeTrust(personal, 1);
    personal.credited = true;
  }
  function exchangeError(s, p, item) {
    const personal = p.north;
    if (!isOpen(s) || !personal?.answer) return 'Talk to Della before trading.';
    if (personal.trust < 0) return 'Make amends to reopen the counter.';
    if (personal.swaps >= policy.exchangesLifetime) return 'Both exchanges are in the book.';
    if (personal.swapDay === date(s)) return 'Come back on another club date.';
    if (!provisions.includes(item) || !(p.goods[item] > 0)) return 'Bring a spare crate of ' + item + '.';
    const receive = opposite(item);
    if (p.goods[receive] >= packLimit(p, receive)) return 'Make room for 1 ' + receive + '.';
    return '';
  }
  function act(s, p, a, record) {
    init(s);
    valid(p && p.id === a.playerId && p.condition !== 'Lost', 'Return to the motel with your survivor first.');
    const n = s.north, personal = room(p), {op, target} = a;
    const canMove = () => valid(free(s, p), 'Return ready and free to sign at the desk.');
    const inWindow = () => valid(personal.answer && isOpen(s), 'The desk is closed. Check your letters.');
    switch (op) {
      case 'route':
        valid(!personal.stop && target === '9' && !n.ending, 'Check the number on the shelter.');
        personal.stop = true;
        personal.routeAt = s.minute;
        return;
      case 'inspect':
        valid(!personal.ticket && !n.ending && (personal.stop || p.staff?.ticket || p.staff?.radio)
          && target === 'marigold', 'Follow the call to Mile 9 first.');
        personal.stop = personal.ticket = true;
        personal.routeAt ??= s.minute;
        return;
      case 'answer': {
        canMove();
        const choice = option(target);
        valid(personal.ticket && !personal.answer && !n.ending && mayAnswer(s, p, choice),
          'Check your ticket and available replies. Only your first answer counts.');
        if (!n.deadline) open(s, record);
        valid(isOpen(s), 'Voting has ended.');
        personal.answer = choice.id;
        personal.answerAt = s.minute;
        changeTrust(personal, choice.bond);
        return;
      }
      case 'vote':
        inWindow();
        canMove();
        valid(personal.eligible && chapter.votes.some(row => row.id === target), 'Only the opening roll can vote.');
        personal.vote = target;
        return;
      case 'write': {
        inWindow();
        const letter = homecoming.middle.find(row => row.choices.some((_, i) => target === row.id + ':' + i));
        valid(letter && s.minute >= n.mail[letter.id] && personal.letters[letter.id] == null, 'That letter is sealed.');
        personal.letters[letter.id] = Number(target.split(':')[1]);
        return;
      }
      case 'amend':
        inWindow();
        valid(personal.trust < 0 && !personal.apology && target === 'sorry', 'The clerk has already filed your reply.');
        personal.apology = true;
        changeTrust(personal, 1);
        return;
      case 'offer': {
        inWindow();
        canMove();
        valid(!personal.offer && provisions.includes(target), 'Review your current offer.');
        const reason = exchangeError(s, p, target);
        valid(!reason, reason);
        const bonus = p.staff?.hold ? policy.extraHoldMinutes : 0;
        const until = Math.min(n.deadline, s.minute + policy.quoteMinutes + bonus);
        if (bonus) p.staff.hold = false;
        personal.offer = {give: target, until};
        return;
      }
      case 'swap': {
        inWindow();
        canMove();
        const offer = personal.offer;
        valid(offer && offer.until > s.minute && target === offer.give + ':' + offer.until,
          'The price has changed. Check the counter.');
        const error = exchangeError(s, p, offer.give);
        valid(!error, error);
        p.goods[offer.give]--;
        p.goods[opposite(offer.give)]++;
        personal.swapDay = date(s);
        personal.lastGiven = offer.give;
        personal.swaps++;
        delete personal.offer;
        rewardTrust(personal);
        return;
      }
      case 'pledge':
        inWindow();
        canMove();
        valid(personal.trust >= 0 && !personal.aid && provisions.includes(target) && p.goods[target] > 0,
          'Choose one unpromised crate. The desk takes one promise per member.');
        // All other actions see only spendable goods. Retain a pack slot for return.
        p.goods[target]--;
        personal.aid = {crate: target, status: 'held'};
        return;
      case 'deliver':
      case 'cancel':
        inWindow();
        canMove();
        valid(!!held(p) && held(p) === target, 'No such crate is waiting for you.');
        if (op === 'cancel') {
          refund(p, 'broken');
          changeTrust(personal, -1);
        } else {
          personal.aid.status = 'delivered';
          rewardTrust(personal);
        }
        return;
      case 'match':
        valid(n.ending && !personal.matched && target === String(homecoming.outcome[n.ending].right),
          'Read the witness note again. Hints are free.');
        personal.matched = true;
        personal.matchAt = s.minute;
        if (!n.yard) {
          n.yard = true;
          record(s, 'north', 'A new stop on North Road', 'Yard 17', homecoming.closing.witness,
            ['County raids'], homecoming.closing.help);
        }
        return;
      case 'relief':
        valid(n.ending === 'hostile' && personal.matched && !personal.relief && target === 'mercy',
          'The gym has no message waiting for you.');
        personal.relief = true;
        return;
      case 'punch': {
        canMove();
        const market = globalThis.VacancyMarket;
        valid(personal.matched && globalThis.VacancySpareData.inn.witness.some(row => row.id === target)
          && !personal.punches?.includes(target) && market?.has(p, 'punch'), 'Check your ticket punch and witness file.');
        market.use(p, 'punch');
        (personal.punches ??= []).push(target);
        return;
      }
      default: throw Error('Choose an available North Road action.');
    }
  }
  function label(s, p) {
    const personal = p?.north, n = s.north;
    if (personal?.matched) return 'Yard 17 · Witnesses';
    if (n?.ending) return 'Read the roll call';
    if (!personal?.ticket) return personal?.stop || p?.staff?.ticket || p?.staff?.radio ? 'Check the fare' : 'Read the route book';
    if (!personal.answer) return 'Meet Della Shaw';
    if (held(p)) return 'A crate is waiting';
    if (personal.eligible && !personal.vote) return 'Vote by ' + globalThis.ColonyEngine.clock(n.deadline, s);
    const mail = homecoming.middle.filter(m => s.minute >= n.mail[m.id] && personal.letters[m.id] == null);
    return mail.length ? mail.length + ' unanswered' : 'Marigold · Mail';
  }
  function after(op, target) {
    if (op === 'write') return 'mail:' + target.split(':')[0];
    if (op === 'punch') return 'witnesses';
    if (op === 'offer') return 'exchange';
    if (op === 'pledge') return 'relief';
    if (op === 'swap') return 'paid';
    if (op === 'match') return 'kept';
    if (op === 'relief') return 'end';
    return 'home';
  }
  globalThis.VacancyNorth = {init, act, next, tick, view, schedule, free, option, mayAnswer, isOpen, capacity, packLimit, after,
    held, exchangeError, opposite, label};
})();
