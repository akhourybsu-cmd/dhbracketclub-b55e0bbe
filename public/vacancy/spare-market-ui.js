(() => {
  'use strict';
  window.VacancyMarketUI = (s,p,ui,{esc,icon,go,act,time}) => {
    const M = window.VacancyMarket;
    const [page,key,ask,...parts] = ui.page.split('/');
    const locker = M.locker(p), slips = p.market?.slips ?? [];
    const offers = M.offers(s).filter(o => o.from === p.id || o.to === p.id);
    const person = id => s.survivors.find(q => q.id === id);
    const contact = id => person(id)?.name ?? 'Former resident';
    const available = s.survivors.filter(q => q.id !== p.id && q.condition !== 'Lost');
    const where = (target,label) => go(target,label,'sk-shop-back');
    const home = () => where('home','Back to the counter');
    const panel = (label,body) => '<div class="sk-shop"><div class="sk-shop-sign"><h3>' + label +
      '</h3><span>' + icon('tool') + p.salvage + ' scrap</span></div>' + body + '</div>';
    const note = text => text ? '<p class="sk-shop-note">' + esc(text) + '</p>' : '';
    const stop = text => '<p class="sk-shop-stop" role="status">' + esc(text) + '</p>';
    const list = (body,cls='') => '<div class="sk-shop-list ' + cls + '">' + body + '</div>';
    const paper = body => '<div class="sk-shop-paper">' + body + '</div>';
    const picture = id => '<svg aria-hidden="true" viewBox="0 0 48 48"><use href="#sk-' + esc(id) + '"/></svg>';
    const leaf = (id,text,sub) => '<span class="sk-shop-art">' + picture(id) + '</span><span><strong>' + esc(text) +
      '</strong><small>' + esc(sub) + '</small></span>';
    const nav = (target,body) => '<button type="button" data-action="skGo" data-id="' + esc(target) +
      '" class="sk-btn sk-shop-link">' + body + '</button>';
    const charges = n => n === null ? 'Reusable' : n === 1 ? '1 charge' : n + ' charges';
    const use = {
      pencil:'If you have no route note, staff use one charge to improve the odds on the suitcase or a risky bus lot trip. Solo loss stays at 1 in 12.',
      cart:'Staff use one charge to finish a route walk or parcel hold 20 minutes sooner.',
      carrier:'Staff without the Cook trade use one charge to keep supper warm in 60 minutes instead of 90.',
      punch:'Spend one charge on a North Road witness card to read a hidden note.'
    };
    const detail = item => {
      const row = M.spec(item.id);
      return '<div class="sk-shop-feature">' + leaf(row.id,row.name,charges(item.charges)) + '</div>' +
        note(use[item.id] || row.description) + note(item.charges === 0 ?
          'Empty. In My people, assign “Sort the tool cart” to restore one charge to the first worn tool.' : '');
    };
    const row = item => nav('item/' + M.stamp(item),leaf(item.id,M.spec(item.id).name,
      item.held ? 'On hold' : charges(item.charges)) + icon('chevron'));
    const posting = o => nav('offer/' + o.id,leaf(o.item,M.spec(o.item).name,
      (o.from === p.id ? 'For ' + contact(o.to) : 'From ' + contact(o.from)) + ' · ' + M.price(o.ask)) + icon('chevron'));
    const slip = entry => '<div><small>' + esc(time(entry.minute)) + '</small><span>' + esc(entry.text) + '</span></div>';
    const record = entries => paper(entries.map(slip).join(''));
    const stale = () => panel('Counter updated',stop('That item or offer changed. Check the latest list.') + home());
    const item = locker.find(x => M.stamp(x) === key);
    const block = M.access(s,p);

    if (page === 'history') return panel('Receipts',record(slips) + home());
    if (page === 'shelf') {
      const cards = M.stock.map(x => {
        const owned = locker.find(i => i.id === x.id);
        const caption = owned ? 'In locker' : p.market?.purchased[x.id] === M.day(s) ? 'Sold out' : x.ask + ' scrap';
        return nav(owned ? 'item/' + M.stamp(owned) : 'buy/' + x.id,leaf(x.id,x.name,caption));
      }).join('');
      return panel('Tool shelf',list(cards,'sk-shop-cards') + note('Buy each tool once per club day. Keep one of each in your locker.') + home());
    }
    if (page === 'buy') {
      const product = M.spec(key);
      if (!product) return stale();
      const reason = M.buyReason(s,p,key);
      return panel('Tool shelf',detail(product) + paper('<b>' + product.ask + ' scrap</b><span>Buyback · ' + product.buyback + ' scrap</span>') +
        (reason ? stop(reason) : act('buy',key + '/' + M.day(s),'Buy for ' + product.ask + ' scrap')) +
        where('shelf','All tools'));
    }
    if (page === 'offer') {
      const o = offers.find(x => x.id === key);
      if (!o) return stale();
      const mine = o.from === p.id;
      const reason = mine ? '' : M.acceptReason(s,p,o);
      const payment = M.price(o.ask);
      return panel(mine ? 'Reserved' : 'Review offer',detail({id:o.item,charges:o.charges}) +
        paper('<b>' + (mine ? 'For ' + esc(contact(o.to)) : 'From ' + esc(contact(o.from))) + '</b>' +
          '<span>You ' + (mine ? 'receive ' : 'pay ') + payment + '</span><span>Until ' + esc(time(o.expires)) + '</span>') +
        (mine ? note('You can use it again if you withdraw, they decline or time runs out.') + act('cancel',o.id,'Withdraw offer') :
          (reason ? stop(reason) : note('Payment comes from your pack. You get the tool as shown. All trades are final.') +
           act('accept',o.id,'Accept for ' + payment)) + act('decline',o.id,'Decline','sk-shop-back')) + home());
    }
    if (page === 'item' || page === 'sell') {
      if (!item) return stale();
      const product = M.spec(item.id);
      const why = M.locked(s,p,item);
      const job = p.staff?.jobs.find(j => j.tool === item.id);
      if (why) return panel('My locker',detail(item) + stop(job && !item.held ? job.name + ' · Returns ' + time(job.ends) : why) +
        (item.held ? go('offer/' + item.held,'Review hold') : '') + home());
      if (page === 'sell') return panel('Return tool',detail(item) +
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
          go('address/' + key + '/' + k,M.price(k)) : '<span class="sk-shop-full">' + M.price(k) + ' · Full</span>').join('');
        return panel('Set a price',detail(item) + note('Choose what you want in return. Payment goes to your pack.') + list(prices,'sk-shop-prices') + where('item/' + key,'Back to tool'));
      }
      if (!values.includes(ask) || !M.canReceive(p,ask)) return stale();
      if (page === 'address') return panel('Choose one survivor',
        note(M.spec(item.id).name + ' for ' + M.price(ask)) +
        list(available.map(q => go('review/' + key + '/' + ask + '/' + q.id,q.name)).join('')) +
        where('price/' + key,'Change price'));
      const recipient = available.find(q => q.id === parts.join('/'));
      if (!recipient) return stale();
      return panel('Review hold',detail(item) + paper('<b>For ' + esc(recipient.name) + '</b>' +
        '<span>You receive ' + M.price(ask) + '</span><span>Until ' + esc(time(s.minute + 1440)) + '</span>') +
        note('Only this survivor can accept. You can’t use the tool while it’s on hold. Withdraw any time before they accept.') +
        act('offer',key + '/' + ask + '/' + recipient.id,'Hold for 24 hours') +
        where('address/' + key + '/' + ask,'Change survivor'));
    }
    return panel('Tools and trades',
      (block ? stop(block) : '') +
      go('shelf','Browse tools') +
      (offers.length ? '<h4>Open offers</h4>' + list(offers.map(posting).join('')) : '') +
      '<h4>My locker · ' + locker.length + ' / ' + M.limits.lockerSlots + '</h4>' +
      (locker.length ? list(locker.map(row).join('')) :
        note('Buy tools for staff duties, or hold one for a friend in exchange for scrap or a crate.')) +
      (slips.length ? record(slips.slice(0,1)) + (slips.length > 1 ? where('history','Recent receipts') : '') : ''));
  };
})();
