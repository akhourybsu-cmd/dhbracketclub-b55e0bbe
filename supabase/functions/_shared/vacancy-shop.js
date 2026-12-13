// The trading post shares one hourly cart across the colony. The host persists the
// cart and the winning buyer under the same revision as the pack and scrap balance.
(() => {
  'use strict';
  const W=globalThis.VacancyWorld;
  const food=['mint','coffee','meal','tonic'];
  const supplies=['bandage','map','padding'];
  const legendary='lantern', oneIn=2000;
  const rotation=s=>Math.floor(s.minute/60);

  // Avalanche a private seed with the elapsed hour. This keeps the stock stable
  // after missed hours or retries, without moving the expedition dice forward.
  function mix(x){
    x=Math.imul(x^(x>>>16),0x85ebca6b);
    x=Math.imul(x^(x>>>13),0xc2b2ae35);
    return (x^(x>>>16))>>>0;
  }
  function drawStock(seed,hour){
    let cursor=(seed+Math.imul(hour,0x9e3779b9))>>>0;
    function draw(n){
      const size=Math.floor(0x100000000/n);
      // Rejection sampling keeps every ticket equally likely, including 1/2000.
      let roll;
      do {
        cursor=(cursor+0x6d2b79f5)>>>0;
        roll=mix(cursor);
      }while(roll>=size*n);
      return Math.floor(roll/size);
    }
    const rare=draw(oneIn)===0;
    const stock=[food[draw(food.length)],supplies[draw(supplies.length)]];
    const other=food.concat(supplies).filter(id=>!stock.includes(id));
    stock.push(other[draw(other.length)]);
    if(rare)stock.unshift(legendary);
    return stock;
  }
  function refresh(s){
    const t=s.colony.town;
    if(W.level(s,'trade')<2||s.colony.displaced)return;
    const hour=rotation(s);
    s.shopSeed??=mix(s.rng^0xa14d1975);
    if(t.shop?.rotation===hour)return;
    t.shop={rotation:hour,stock:drawStock(s.shopSeed,hour)};
  }
  function buy(s,p,target){
    if(W.level(s,'trade')<2)throw Error('Build the cart yard to buy from the trader.');
    if(!W.open(s,'trade'))throw Error('The trading post is closed.');
    const shop=s.colony.town.shop;
    if(!shop||shop.rotation!==rotation(s))throw Error('The next cart has arrived. Check the shelves.');
    const id=shop.stock.find(key=>target===key+'/'+shop.rotation);
    if(!id)throw Error('That offer is gone. Check the shelves.');
    if(id===legendary&&shop.buyer)throw Error('Someone already bought the lantern.');
    const loot=globalThis.VacancyLoot,item=loot.items[id];
    if(!item||!Number.isSafeInteger(item.price)||item.price<1)throw Error('That item is off the shelf.');
    if(p.salvage<item.price)throw Error('You need '+item.price+' scrap for this.');
    if(!loot.give(p,id))throw Error('No room for another '+item.name+'. Check your pack.');
    p.salvage-=item.price;
    if(id===legendary)shop.buyer=p.id;
    return item.name+' packed · −'+item.price+' scrap';
  }
  globalThis.VacancyShop={refresh,buy,legendary,oneIn};
})();
