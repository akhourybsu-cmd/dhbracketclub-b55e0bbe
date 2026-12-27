// Lamp Row belongs to the members of one motel. The first room key fixes a
// plot's place in line, even when a key is left at the desk or passed on.
(() => {
  'use strict';
  const hearthCost = 6;
  const choices = (...items) => items.map(([id,name,cost=0]) => ({id,name,cost}));
  const catalog = {
    paint: choices(['cedar','Cedar'],['sage','Sage'],['harbor','Harbor blue'],['clay','Red clay'],['cream','Cream'],['plum','Plum']),
    roof: choices(['tin','Tin'],['slate','Slate'],['rust','Rust'],['moss','Moss']),
    door: choices(['sun','Sunflower'],['teal','Teal'],['red','Cherry red'],['ivory','Ivory']),
    yard: choices(['steps','Wood steps'],['planters','Planters'],['bike','Bicycle',2],['swing','Porch swing',3]),
    wall: choices(['pine','Knotty pine'],['botanical','Fern paper'],['brick','Brick',2],['blue','Blue paneling',3]),
    floor: choices(['boards','Floorboards'],['runner','Runner'],['quilt','Quilted rug',2],['tiles','Checkered tile',3]),
    bed: choices(['wool','Wool blanket'],['patchwork','Patchwork'],['coast','Sea stripes',2],['rose','Rose quilt',3]),
    table: choices(['kettle','Kettle'],['radio','Radio'],['books','Books',2],['flowers','Wildflowers',3]),
    shelf: choices(['jars','Glass jars'],['postcards','Postcards'],['tools','Tool rack',2],['telescope','Telescope',3])
  };
  const slots = Object.keys(catalog);
  const defaults = Object.fromEntries(slots.map(k => [k,catalog[k][0].id]));
  const day = s => Math.floor(globalThis.ColonyCalendar.civil(s.minute,s)/1440)+1;
  const row = s => s.survivors.filter(p => p.home).sort((a,b) => a.home.lot-b.home.lot);

  function init(s) {
    s.lampRow = 1;
    for (const p of s.survivors.concat(s.resting || [])) {
      p.home ??= { lot:p.keyNo, built:false, design:{...defaults}, owned:[], hearth:false,
        restDay:null, stars:[], starCount:0, version:0 };
    }
    return s;
  }

  function restReason(s,p) {
    if (!p.home.hearth) return 'Build a fireplace first.';
    if (p.home.restDay === day(s)) return 'You’ve rested today. Come back after midnight.';
    if (globalThis.VacancyRaids.busy(s,p.id) || Object.values(s.runs).some(r =>
      r.crew.some(c => c.playerId === p.id) || r.assistants.includes(p.id))) {
      return 'Finish or leave your assignment before resting.';
    }
    if (p.maxEnergy-p.energy < 1) return 'Use at least 1 energy before resting.';
    return '';
  }

  // Canonical, flat receipts bind the approved price and design to this
  // survivor and revision. Re-quote against the live save on every CAS retry.
  function quote(s,p,op,arg) {
    let cost = 0;
    const blocked = error => ({cost,error,action:null});
    if (s.lampRow !== 1 || !p?.home || !p.keyNo) return blocked('Pick up your room key first.');
    if (p.condition !== 'Ready') return blocked('Return to the motel first.');
    if (s.colony.displaced) return blocked('Resettle the motel first.');
    const h = p.home, extra = [];
    if (op !== 'build' && op !== 'star' && !h.built) return blocked('Build your cabin first.');
    switch (op) {
      case 'build':
      case 'save': {
        if (op === 'build' && h.built) return blocked('Your cabin is already built.');
        if (!arg || typeof arg !== 'object' || Object.keys(arg).length !== slots.length) {
          return blocked('Choose a finish for every part of your cabin.');
        }
        for (const slot of slots) {
          const item = catalog[slot].find(item => item.id === arg[slot]);
          if (!item) return blocked('Choose a finish from the cabin catalog.');
          extra.push(item.id);
          if (item.cost && !h.owned.includes(slot+':'+item.id)) cost += item.cost;
        }
        if (op === 'build' && cost) return blocked('Choose free finishes to build. Add extras afterward.');
        if (op === 'save' && slots.every(k => arg[k] === h.design[k])) return blocked('Choose a different finish to save changes.');
        break;
      }
      case 'hearth':
        if (h.hearth) return blocked('Your fireplace is already built.');
        cost = hearthCost;
        break;
      case 'rest': {
        const reason = restReason(s,p);
        if (reason) return blocked(reason);
        extra.push(day(s));
        break;
      }
      case 'star': {
        const host = s.survivors.find(q => q.home?.lot === arg);
        if (!host?.home.built) return blocked('Choose a cabin on Lamp Row.');
        if (host.id === p.id) return blocked('Choose a neighbor’s cabin.');
        if (host.home.stars.includes(h.lot)) return blocked('Your star is already here.');
        extra.push(host.home.lot,host.keyNo);
        break;
      }
      default: return blocked('Choose an action on Lamp Row.');
    }
    if (cost && !(p.salvage >= cost)) return blocked('You need '+cost+' personal scrap.');
    const target = [p.keyNo,h.version,cost,...extra].join('/');
    return {cost,error:'',action:{type:'home',playerId:p.id,op,target}};
  }

  function act(s,p,a) {
    if (!p || p.id !== a.playerId || typeof a.target !== 'string' || a.target.length > 200) {
      throw Error('Check your room key and reopen Lamp Row.');
    }
    const extra = a.target.split('/').slice(3);
    const design = a.op === 'build' || a.op === 'save'
      ? Object.fromEntries(slots.map((slot,i) => [slot,extra[i]])) : null;
    const offer = quote(s,p,a.op,design || Number(extra[0]));
    if (offer.error) throw Error(offer.error);
    if (offer.action.target !== a.target) throw Error('Lamp Row has changed. Check the new details and try again.');
    const h = p.home;
    if (a.op === 'star') {
      // Visitor lot IDs are stable across succession. A visit never invalidates
      // the owner's unsaved design or a different neighbor's star.
      const host = s.survivors.find(q => q.home.lot === Number(extra[0]));
      host.home.starCount = host.home.stars.push(h.lot);
      return;
    }
    p.salvage -= offer.cost;
    if (design) {
      for (const slot of slots) {
        const item = catalog[slot].find(item => item.id === design[slot]);
        const token = slot+':'+item.id;
        if (item.cost && !h.owned.includes(token)) h.owned.push(token);
      }
      h.built = true;
      h.design = design;
    } else if (a.op === 'hearth') {
      h.hearth = true;
    } else if (a.op === 'rest') {
      h.restDay = day(s);
      p.energy += 1;
    }
    h.version++;
  }

  globalThis.VacancyHomes = {init,catalog,defaults,hearthCost,day,row,quote,act};
})();
