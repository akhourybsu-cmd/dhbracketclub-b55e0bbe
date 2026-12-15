// Goods at the cart belong to the leader. An offer tags one exact tool in
// its owner's locker until the club commits an exchange or releases the tag.
(() => {
  'use strict';
  const W = globalThis.VacancyWorld;
  const { market: limits, stock } = globalThis.VacancySpareData.tune;
  const spec = id => stock.find(x => x.id === id);
  const day = s => Math.floor(globalThis.ColonyCalendar.civil(s.minute,s) / 1440);
  const fresh = () => ({ locker: [], purchased: {}, slips: [] });
  const locker = p => p?.market?.locker ?? [];
  const find = (p,id) => locker(p).find(x => x.id === id);
  const person = (s,id) => s.survivors.find(p => p.id === id);
  const offers = s => s.market?.offers ?? [];
  const price = ask => W.goods.includes(ask) ? '1 ' + ask : ask + ' scrap';
  const stamp = item => item.serial + '-' + (item.charges ?? 'gear');
  const stale = 'That offer changed. Check the current terms.';
  function init(s) {
    s.market ??= { seq: 0, offers: [] };
    return s;
  }
  function has(p,id) {
    const item = find(p,id);
    return !!item && !item.held && (item.charges === null || item.charges > 0 || !!p.staff?.repair);
  }
  const yardGear = p => stock.filter(x => x.charges === null && has(p,x.id)).map(x => x.id);

  // Jobs quote availability before approval. Only a committed job spends a
  // charge. A red posting keeps its exact form of payment for withdrawal.
  function use(p,id) {
    const item = find(p,id);
    if (!has(p,id) || item.charges === null) throw Error('That tool is unavailable.');
    if (p.staff?.repair) {
      p.staff.repair = false;
      return 'voucher';
    }
    item.charges--;
    return 'charge';
  }
  function refund(p,id,payment) {
    const item = find(p,id);
    if (payment === 'voucher' && !p.staff.repair) p.staff.repair = true;
    else if (item && item.charges < spec(id).charges) item.charges++;
  }
  const reserved = (p,id) => p.staff?.jobs?.some(j => j.tool === id && j.refundable);
  function worn(p,id) {
    return locker(p).find(x => (!id || x.id === id) && !x.held && !reserved(p,x.id)
      && x.charges !== null && x.charges < spec(x.id).charges);
  }
  const canRepair = (p,id) => !!worn(p,id);
  function repair(p,id) {
    const item = worn(p,id);
    if (!item) return false;
    item.charges++;
    return item.id;
  }

  function access(s,p) {
    if (s.colony.displaced) return 'Resettle to reopen the post.';
    if (W.level(s,'trade') < limits.level) return 'Build the cart yard at Trading Post II.';
    if (!W.open(s,'trade')) return 'Restore the materials delivery to reopen the post.';
    if (p?.condition !== 'Ready' || globalThis.VacancyRaids.busy(s,p.id) ||
       Object.values(s.runs).some(r => r.crew.some(row => row.playerId === p.id) || r.assistants.includes(p.id)))
      return 'Return from your assignment to trade.';
    return '';
  }
  function room(p,id) {
    if (find(p,id)) return 'You already own one.';
    return locker(p).length >= limits.lockerSlots ? 'Your locker is full.' : '';
  }
  function buyReason(s,p,id) {
    const item = spec(id);
    if (!item) return 'Choose a tool on the shelf.';
    return access(s,p) || room(p,id)
      || (p.market?.purchased[id] === day(s) ? 'Restocks at midnight.' : '')
      || (p.salvage < item.ask ? 'Need ' + (item.ask - p.salvage) + ' more scrap.' : '');
  }
  function locked(s,p,item) {
    if (!item) return 'That tool changed. Check your locker.';
    if (item.held || p.staff?.jobs?.some(j => j.tool === item.id)) return 'Already reserved.';
    return access(s,p);
  }
  function canReceive(p,ask) {
    if (!W.goods.includes(ask)) return p.salvage + Number(ask) <= limits.existingScrapCap;
    // Leave room for both red-posting refunds and North Road pledges.
    return p.goods[ask] < globalThis.VacancyNorth.packLimit(p,ask);
  }
  function offerReason(s,p,item) {
    return locked(s,p,item) || (offers(s).some(o => o.from === p.id) ? 'One outgoing offer at a time.' : '')
      || (!s.survivors.some(q => q !== p && q.condition !== 'Lost') ? 'Another survivor needs to check in first.' : '');
  }
  function acceptReason(s,p,o) {
    const owner = person(s,o.from);
    if (o.to !== p.id || o.expires <= s.minute || !owner || owner.condition === 'Lost') return stale;
    const blocked = access(s,p) || room(p,o.item);
    if (blocked) return blocked;
    if (W.goods.includes(o.ask) ? !p.goods[o.ask] : p.salvage < Number(o.ask)) return 'You need ' + price(o.ask) + '.';
    if (o.full || !canReceive(owner,o.ask)) return 'The seller’s pack is full.';
    return '';
  }
  function slip(s,p,text) {
    p.market ??= fresh();
    p.market.slips.unshift({minute:s.minute,text});
    if (p.market.slips.length > 12) p.market.slips.pop();
  }
  function close(s,o,status) {
    const owner = person(s,o.from), recipient = person(s,o.to);
    const item = find(owner,o.item);
    if (item?.held === o.id) delete item.held;
    s.market.offers = offers(s).filter(x => x.id !== o.id);
    const text = spec(o.item).name + ' · ' + status + ' · #' + o.id;
    for (const p of [owner,recipient]) if (p && p.condition !== 'Lost') slip(s,p,text);
  }
  function next(s) {
    return Math.min(Infinity,...offers(s).map(o => o.expires));
  }
  function tick(s) {
    for (const o of offers(s)) {
      if (o.expires <= s.minute) close(s,o,'Expired');
      else if (find(person(s,o.from),o.item)?.held !== o.id || !person(s,o.to) ||
        [o.from,o.to].some(id => person(s,id)?.condition === 'Lost')) close(s,o,'Returned');
    }
  }
  function act(s,p,a) {
    if (!p || p.id !== a.playerId || person(s,p.id) !== p) throw Error('Choose your survivor.');
    if (typeof a.target !== 'string' || !a.target || a.target.length > 240) throw Error('Check the posting.');
    init(s);
    const {op,target} = a;
    if (op === 'cancel' || op === 'decline' || op === 'accept') {
      const o = offers(s).find(x => x.id === target);
      if (!o || (op === 'cancel' ? o.from : o.to) !== p.id || o.expires <= s.minute) throw Error(stale);
      if (op !== 'accept') return close(s,o,op === 'cancel' ? 'Withdrawn' : 'Declined');
      const owner = person(s,o.from), item = find(owner,o.item);
      if (!item || item.held !== o.id || stamp(item) !== o.stamp) throw Error(stale);
      const why = acceptReason(s,p,o);
      if (why) throw Error(why);
      // The only payment paths debit personal stock. Held items keep their
      // remaining charges and receive a new serial on change of ownership.
      if (W.goods.includes(o.ask)) {
        p.goods[o.ask]--;
        owner.goods[o.ask]++;
      } else {
        p.salvage -= Number(o.ask);
        owner.salvage += Number(o.ask);
      }
      owner.market.locker = locker(owner).filter(x => x !== item);
      p.market ??= fresh();
      p.market.locker.push({id:item.id,charges:item.charges,serial:++s.market.seq});
      close(s,o,'Traded for ' + price(o.ask));
      return;
    }
    if (op === 'buy') {
      const item = stock.find(x => x.id + '/' + day(s) === target);
      if (!item) throw Error('Check today’s stock.');
      const why = buyReason(s,p,item.id);
      if (why) throw Error(why);
      p.market ??= fresh();
      p.salvage -= item.ask;
      p.market.purchased[item.id] = day(s);
      p.market.locker.push({id:item.id,charges:item.charges,serial:++s.market.seq});
      slip(s,p,item.name + ' · Bought for ' + item.ask + ' scrap');
      return;
    }
    const [tag,ask,...parts] = target.split('/');
    const item = locker(p).find(x => stamp(x) === tag);
    const why = locked(s,p,item);
    if (why) throw Error(why);
    const row = spec(item.id);
    if (op === 'sell' && target === tag) {
      if (!canReceive(p,row.buyback)) throw Error('Make room in your scrap purse.');
      p.market.locker = locker(p).filter(x => x !== item);
      p.salvage += row.buyback;
      slip(s,p,row.name + ' · Sold for ' + row.buyback + ' scrap');
      return;
    }
    if (op !== 'offer') throw Error('Unknown market action.');
    const problem = offerReason(s,p,item);
    if (problem) throw Error(problem);
    const receiver = person(s,parts.join('/'));
    if (!receiver || receiver === p || receiver.condition === 'Lost') throw Error('Choose another survivor.');
    if (!W.goods.includes(ask) && (!/^[1-9]$/.test(ask) || Number(ask) > row.ask)) throw Error('Choose a listed price.');
    if (!canReceive(p,ask)) throw Error('Leave space for the payment.');
    const id = 'O' + (++s.market.seq);
    item.held = id;
    s.market.offers.push({id,from:p.id,to:receiver.id,stamp:tag,item:item.id,charges:item.charges,
      ask,expires:s.minute + limits.hours*60});
    slip(s,p,row.name + ' · Held for ' + receiver.name + ' · #' + id);
  }

  // Apply only to a deep copy. The recipient needs the quoted charges and
  // whether payment fits, never the other member's locker or private slips.
  function view(s,playerId) {
    if (!s.market) return;
    delete s.market.seq;
    s.market.offers = offers(s).filter(o => o.from === playerId || o.to === playerId);
    for (const o of s.market.offers) {
      const owner = person(s,o.from);
      if (owner && !canReceive(owner,o.ask)) o.full = true;
    }
    for (const p of s.survivors) if (p.id !== playerId) delete p.market;
  }
  globalThis.VacancyMarket = {init,act,next,tick,view,has,use,refund,canRepair,repair,yardGear,
    stock,limits,day,spec,price,stamp,offers,locker,access,buyReason,offerReason,acceptReason,locked,canReceive};
})();
