(() => {
  'use strict';
  window.VacancyMarketUI = (s,p,ui,{esc,icon,go,act,time,trigger}) => {
    const M = window.VacancyMarket, W = window.VacancyWorld;
    const [page,key,ask,...parts] = ui.page.split('/');
    const locker = M.locker(p), slips = p.market?.slips ?? [];
    const offers = M.offers(s).filter(o => o.from === p.id || o.to === p.id);
    const person = id => s.survivors.find(q => q.id === id);
    const contact = id => {
      const who=person(id);
      if(!who)return 'Former resident';
      return s.survivors.some(other=>other.id!==id&&other.name===who.name)?window.ColonyEngine.keyName(who):who.name;
    };
    const available = s.survivors.filter(q => q.id !== p.id && q.condition !== 'Lost');
    const where = (target,label) => go(target,label,'sk-shop-back');
    const home = () => where('home','Back to the counter');
    const panel = (label,body) => '<div class="sk-shop"><div class="sk-shop-sign"><h3>' + label +
      '</h3><span>' + icon('tool') + 'You · ' + p.salvage + ' scrap</span></div>' + body + '</div>';
    const note = text => text ? '<p class="sk-shop-note">' + esc(text) + '</p>' : '';
    const stop = text => '<p class="sk-shop-stop" role="status">' + esc(text) + '</p>';
    const list = (body,cls='') => '<div class="sk-shop-list ' + cls + '">' + body + '</div>';
    const paper = body => '<div class="sk-shop-paper">' + body + '</div>';
    const picture = id => '<svg aria-hidden="true" viewBox="0 0 48 48"><use href="#sk-' + esc(id) + '"/></svg>';
    const leaf = (id,text,sub) => '<span class="sk-shop-art">' + picture(id) + '</span><span><strong>' + esc(text) +
      '</strong><small>' + esc(sub) + '</small></span>';
    const nav = (target,body) => '<button type="button" data-action="skGo" data-id="' + esc(target) +
      '" class="sk-btn sk-shop-link">' + body + '</button>';
    const charges = n => n === null ? 'Reusable' : n === 0 ? 'Empty · 0 charges' : n === 1 ? '1 charge' : n + ' charges';
    const price = ask => M.price(ask) + (W.goods.includes(ask) ? ' crate' : '');
    const balance = ask => W.goods.includes(ask) ? p.goods[ask] + ' ' + ask : p.salvage + ' scrap';
    const benefit = {
      pencil:'Better field odds',
      cart:'Walk or hold · −20 min',
      carrier:'Supper · 60 min',
      punch:'Read witness notes'
    };
    const use = {
      pencil:'Without a route note, staff use one charge. It cuts the chance of losing the brown case or getting hurt at the bus lot from 2 in 12 to 1 in 12. Solo loss stays at 1 in 12.',
      cart:'Staff use one charge to finish a route walk or parcel hold 20 minutes sooner.',
      carrier:'Staff without the Cook trade use one charge to keep supper warm in 60 minutes instead of 90.',
      punch:'After matching your clue on North Road, open Passengers. Spend one charge per card to read an extra note.'
    };
    const detail = item => {
      const row = M.spec(item.id);
      return '<div class="sk-shop-feature">' + leaf(row.id,row.name,charges(item.charges)) + '</div>' +
        note(use[item.id] || row.description) + note(item.charges < row.charges ?
          'In My people, assign “Sort the tool cart” to restore one charge to the first worn tool available.' : '');
    };
    const row = item => nav('item/' + M.stamp(item),leaf(item.id,M.spec(item.id).name,
      item.held ? 'On hold' : charges(item.charges)) + icon('chevron'));
    const posting = o => nav('offer/' + o.id,leaf(o.item,M.spec(o.item).name,
      (o.from === p.id ? 'For ' + contact(o.to) : 'From ' + contact(o.from)) + ' · ' + price(o.ask) + ' · ' + charges(o.charges)) + icon('chevron'));
    const slip = entry => '<div><small>' + esc(time(entry.minute)) + '</small><span>' + esc(entry.text) + '</span></div>';
    const record = entries => paper(entries.map(slip).join(''));
    const stale = () => panel('Counter updated',stop('That item or offer changed. Check the latest list.') + home());
    const item = locker.find(x => M.stamp(x) === key);
    const block = M.access(s,p);
    const needsYard = !s.colony.displaced && W.level(s,'trade') < M.limits.level;
    function access(reason) {
      if (reason !== block || s.colony.displaced) return reason;
      if (needsYard) return 'Upgrade the Trading post to level ' + M.limits.level + ' to open the cart yard.';
      if (W.open(s,'trade') && p.condition !== 'Ready') return 'Your survivor must be ready and back at the motel to trade.';
      return reason;
    }

    if (page === 'history') return panel('Receipts',record(slips) + home());
    if (page === 'shelf') {
      const cards = M.stock.map(x => {
        const owned = locker.find(i => i.id === x.id);
        const caption = owned ? (owned.held ? 'On hold' : 'In locker') : p.market?.purchased?.[x.id] === M.day(s) ? 'Back at midnight' : x.ask + ' scrap';
        return nav(owned ? 'item/' + M.stamp(owned) : 'buy/' + x.id,leaf(x.id,x.name,caption) +
          '<span class="sk-shop-use">' + esc(benefit[x.id] || 'Yard 17 · Reusable') + '</span>');
      }).join('');
      return panel('Tool shelf',list(cards,'sk-shop-cards') + note('You keep these tools in your own locker. Buy each once per club day. The Armory rack is shared.') + home());
    }
    if (page === 'buy') {
      const product = M.spec(key);
      if (!product) return stale();
      const reason = M.buyReason(s,p,key);
      return panel('Tool shelf',detail(product) + paper('<b>' + product.ask + ' scrap</b><span>Buyback · ' + product.buyback + ' scrap</span>') +
        (reason ? stop(access(reason)) : act('buy',key + '/' + M.day(s),'Buy for ' + product.ask + ' scrap')) +
        where('shelf','All tools'));
    }
    if (page === 'offer') {
      const o = offers.find(x => x.id === key);
      if (!o) return stale();
      const mine = o.from === p.id;
      const reason = mine ? '' : M.acceptReason(s,p,o);
      const payment = price(o.ask);
      return panel(mine ? 'Reserved' : 'Review offer',detail({id:o.item,charges:o.charges}) +
        paper('<b>' + (mine ? 'For ' + esc(contact(o.to)) : 'From ' + esc(contact(o.from))) + '</b>' +
          '<span>You ' + (mine ? 'receive ' + payment + ' if accepted' : 'pay ' + payment) + '</span>' +
          (!mine ? '<span>In your pack · ' + balance(o.ask) + '</span>' : '') + '<span>Until ' + esc(time(o.expires)) + '</span>') +
        (mine ? (!M.canReceive(p,o.ask) ? stop('Make room for the payment in your pack so they can accept.') : '') +
          note('You can use the tool again if they decline, you withdraw or time runs out.') + act('cancel',o.id,'Withdraw offer') :
          (reason ? stop(access(reason)) : note('Pay from your pack. The tool comes as shown. All trades are final.') +
           act('accept',o.id,'Accept for ' + payment)) + act('decline',o.id,'Decline','sk-shop-back')) + home());
    }
    if (page === 'item' || page === 'sell') {
      if (!item) return stale();
      const product = M.spec(item.id);
      const why = M.locked(s,p,item);
      const job = p.staff?.jobs.filter(j => j.tool === item.id).sort((a,b) => b.ends - a.ends)[0];
      if (why) return panel('My locker',detail(item) + stop(job && !item.held ? job.name + ' · Trade after ' + time(job.ends) :
          item.held ? 'On hold for another survivor.' : access(why)) +
        (item.held ? go('offer/' + item.held,'Review hold') : '') + home());
      if (page === 'sell') return panel('Return tool',detail(item) +
        note('Selling removes the tool from your locker.' + (p.market?.purchased?.[item.id] === M.day(s) ? ' You can buy another from the shelf after midnight.' : '')) +
        (M.canReceive(p,product.buyback) ?
          act('sell',key,'Sell back for ' + product.buyback + ' scrap') :
          stop('Make room in your scrap purse.')) + where('item/' + key,'Keep tool'));
      const reason = M.offerReason(s,p,item);
      return panel('My locker',detail(item) +
        (reason ? note(reason) : go('price/' + key,'Offer to a survivor')) +
        where('sell/' + key,'Sell back · ' + product.buyback + ' scrap') + home());
    }
    if (['price','address','review'].includes(page)) {
      if (!item) return stale();
      const why = M.offerReason(s,p,item);
      if (why) return panel('Consignment',stop(why) + home());
      const values = Array.from({length:M.spec(item.id).ask},(_,i) => String(i+1)).concat(window.VacancyWorld.goods);
      if (page === 'price') {
        const prices = values.map(k => M.canReceive(p,k) ?
          go('address/' + key + '/' + k,price(k)) : '<span class="sk-shop-full">' + price(k) + ' · No room</span>').join('');
        return panel('Set a price',detail(item) + note('Ask for scrap or one crate. Leave room in your pack until the buyer accepts.') + list(prices,'sk-shop-prices') + where('item/' + key,'Back to tool'));
      }
      if (!values.includes(ask) || !M.canReceive(p,ask)) return stale();
      if (page === 'address') return panel('Choose one survivor',
        note(M.spec(item.id).name + ' for ' + price(ask)) +
        list(available.map(q => go('review/' + key + '/' + ask + '/' + q.id,contact(q.id))).join('')) +
        where('price/' + key,'Change price'));
      const recipient = available.find(q => q.id === parts.join('/'));
      if (!recipient) return stale();
      return panel('Review hold',detail(item) + paper('<b>For ' + esc(contact(recipient.id)) + '</b>' +
        '<span>You receive ' + price(ask) + ' if accepted</span><span>Until ' + esc(time(s.minute + M.limits.hours*60)) + '</span>') +
        note('Only this survivor can accept. You can’t use the tool or send another offer while it’s on hold. Withdraw any time before they accept.') +
        act('offer',key + '/' + ask + '/' + recipient.id,'Hold for ' + M.limits.hours + ' hours') +
        where('address/' + key + '/' + ask,'Change survivor'));
    }
    // Surface one expiring hold the survivor can actually use and pay for.
    // The posting still opens the full review before anything changes hands.
    const ready = offers.filter(o => o.to === p.id && o.charges !== 0 && !M.acceptReason(s,p,o))
      .sort((a,b) => a.expires - b.expires)[0];
    const remaining = offers.filter(o => o !== ready);
    return panel('Tools and trades',
      (block ? stop(access(block)) : '') +
      (needsYard ? trigger('hub-place','View the cart yard project',{id:'trade',cls:'sk-btn sk-shop-back'}) : '') +
      (ready ? '<h4>Ready to trade</h4>' + list(posting(ready)) +
        note((benefit[ready.item] || 'Yard 17 · Reusable') + ' · Held until ' + time(ready.expires)) : '') +
      go('shelf','Browse tools') +
      (remaining.length ? '<h4>Open offers</h4>' + list(remaining.map(posting).join('')) : '') +
      '<h4>My locker · ' + locker.length + ' / ' + M.limits.lockerSlots + '</h4>' +
      (p.staff?.repair ? note('One spare charge. It pays for your next use of a tool, even an empty one.') : '') +
      (locker.length ? list(locker.map(row).join('')) :
        note('Buy tools for staff duties, or hold one for a friend in exchange for scrap or a crate.')) +
      (slips.length ? record(slips.slice(0,1)) + (slips.length > 1 ? where('history','Recent receipts') : '') : ''));
  };
})();
