// A reading copy for the register, packs and field guide. The crew's actual
// checks live in the engine. A matching tool is never a second stacking bonus.
(() => {
  'use strict';
  const E=window.ColonyEngine, W=window.VacancyWorld, L=window.VacancyLoot, pack=window.VacancyPack;
  const effects=new Map([
    ['Test meter','+1 when you test the van battery or reopen the intake at the station or spillway.'],
    ['First-aid pouch','You avoid fatigue on a costly catwalk crossing. A failed crossing can still leave you stranded.'],
    ['Survey compass','+1 when you guide the return from the depot or a county visit, or guide the water crossing at Six Bells.'],
    ['Folding rule','+1 when you brace the gate at the station or spillway.'],
    ['Spice tin','Cook a hot meal to add 1 shared supply. The motel can get this bonus once a day.'],
    ['Hand radio','+1 when you negotiate a ferry trade or interview the ferryman about the passbook.'],
    [W.kit,'+1 on rolls you take part in. A risky trip uses one charge, even on a miss. Pledge it on a raid or watch for +2 instead.'],
    ['Pocket lamp','+1 to get home if you’re in the crossing pair. You can also pledge it for +1 on a raid or watch.'],
    ['Storm lantern','+1 to get home if you’re in the crossing pair. You can also pledge it for +1 on a raid or watch.']
  ]);
  const gear=name=>effects.get(name);
  const services=key=>W.facilities.filter(b=>b.supply===key).map(b=>b.name).join(' and ');
  const title=key=>key[0].toUpperCase()+key.slice(1);
  const stockName=key=>title(key)+' crate';
  function deliveries(s){
    return W.broken(s,'depot')
      ? 'The depot is broken. Parts and materials can’t be donated or used for the bill until it’s repaired. A delivery shift can still clear a shortage.'
      : 'Donate in Town. A missing delivery uses the first crate to reopen services. Stored crates can reduce tonight’s bill.';
  }

  function equipment(p,{esc,icon,occupation}){
    const pieces=p.items.map(item=>{
      const name=typeof item==='string'?item:item.name;
      const job=E.BACKGROUNDS.find(row=>row.item===name);
      const uses=name===W.kit?(p.kitUses?' · '+p.kitUses+(p.kitUses===1?' use left':' uses left'):' · Worn out'):'';
      const info=name===W.kit&&!p.kitUses?'Restore it at Armory level 2 for 1 scrap.':gear(name);
      return '<li class="token">'+(job?occupation(job.id):icon(name===W.kit?'bag':'sun'))+
        '<span><strong>'+esc(name+uses)+'</strong>'+(info?'<small>'+esc(info)+'</small>':'')+'</span></li>';
    });
    return pieces.length?'<ul class="token-list carry-list">'+pieces.join('')+'</ul>':'<p>No personal equipment.</p>';
  }

  function guide(s,p,{esc,icon,occupation,fieldArt,goodsArt,trigger}){
    const t=s.colony.town;
    const link=(action,id,label)=>trigger(action,label,{id,cls:'btn secondary'});
    const row=(art,name,body,held='')=>'<li>'+art+'<span><b>'+esc(name)+'</b>'+
      (held?'<em>'+esc(held)+'</em>':'')+'<small>'+esc(body)+'</small></span></li>';
    const page=(id,symbol,heading,copy,entries,button='')=>'<details class="guide-chapter item-page" data-section="items-'+id+'"'+
      (id==='stores'?' open':'')+'><summary>'+icon(symbol)+esc(heading)+icon('chevron')+'</summary>'+
      '<p>'+esc(copy)+'</p><ul class="carry-list">'+entries.join('')+'</ul>'+button+'</details>';
    const myPack=p?link('my-character','pack','See my pack'):'';
    const gearRow=(name,art)=>row(art,name,gear(name),p?.items?.includes(name)?'Carried':'');
    const finds=kinds=>Object.entries(L.items).filter(([,v])=>kinds.includes(v.kind)).map(([id,item])=>{
      const qty=p?.pack?.[id];
      const held=[qty?'×'+qty:'',p?.prepared?.[id]?'Ready for departure':'',t.fixtures?.[id]?'Installed':''].filter(Boolean);
      return row(pack.art(id),item.name,pack.description(id),held.join(' · '));
    });
    const pages=[
      page('stores','crate','Supplies, scrap and crates','When the crew comes home, Bob puts the shared haul in the storeroom. Each worker keeps a separate pack.',[
        row(fieldArt('crate'),'Shared supplies','Pay the midnight bill, fund projects and send crews out. Supplies held for departures are already spoken for.',E.availableSupplies(s)+' free'),
        row(pack.art('scrap'),'Scrap','Your money. Spend it in Town or put it toward a building. You can carry up to 99.',p?p.salvage+' in pocket':''),
        row(goodsArt('water'),'Personal crates',deliveries(s)+(window.VacancySpareUI.enabled(s,p)?' Food and water also pay for staff duties. You can offer tools in exchange for crates at the trading post.':''))
      ],link('ledger','tonight','See tonight’s bill')),
      page('deliveries','home','Which counter needs my crate?',W.broken(s,'depot')?deliveries(s):'If a delivery is missing, these counters close. Donate the matching crate or take the delivery shift.',
        W.goods.map(key=>row(goodsArt(key),stockName(key),services(key)+'.',t.short.includes(key)?'Missing delivery':t.stock[key]+' stored')),
        link('ledger','stores','Check storage')),
      page('provisions','lightning','Food and first aid','Use these from your pack between shifts. One use spends one item. Anything above full health or energy goes to waste. At 1 health or less, your roll loses 1. Recover 1 health at noon and midnight, or use first aid.',finds(['energy','heal']),myPack),
      page('prep','compass','Prepare for a risky trip','Preparing an item takes it out of your pack. It stays ready through safe shifts and raids, then goes to work on your next assignment with a dice roll.',finds(['buff']),myPack),
      page('job','users','What came with my job?','Your starting equipment works automatically. Choose the matching role on the sign-up slip.',
        E.BACKGROUNDS.map(bg=>gearRow(bg.item,occupation(bg.id))),myPack),
      page('kit','bag','Field kit and crossing lights','On assignments, the crew gets at most +1 per check from equipment, local help and standing combined. Two lights won’t double it.',
        W.equipment.map(name=>gearRow(name,icon(name===W.kit?'bag':'sun'))),link('hub-place','armory','Visit the Armory')),
      page('watch','shield','Gear and motel fixtures','Choose gear when you join a watch or raid. Installing a fixture takes it out of your pack and puts it to work at this motel.',finds(['gear','fixture']),myPack),
      page('progress','journal','What stays with the motel?', 'Some finds go straight to a room, a workbench or a page in the register.',[
        row(fieldArt('tool'),'Van battery','The garage keeps it. Fit it once it’s dry to shorten new shifts and carry an extra crate for the motel or county on successful ferry trades.'),
        row(fieldArt('wave'),'Filter','A successful haul at the pumping station opens the spillway, even if someone needs rescuing first.'),
        row(fieldArt('radio'),'Favor','A promise to the motel. Pledge one for +2 in a raid or on watch. The whole club shares the same pool.',t.favors+' available'),
        ...(W.freightPlan(s,E.availableSupplies(s)).visible?[row(fieldArt('crate'),'County freight',
          'The motel keeps the first crate on light orders and the first two on full ones. On repeat routes with a safe reserve, the rest travel on. Track the truck in the Journal.')]:[]),
        row(fieldArt('journal'),'Keepsakes','Find your letters, postcards and the stories behind them in the Journal. You don’t need to equip them.')
      ],link('story','stories','Read the stories'))
    ];
    if(window.VacancySpareUI.enabled(s,p))pages.push(page('locker','tool','Trading post locker',
      'The level 2 post keeps tools in your own locker, separate from the hourly cart. A tool offered in trade stays on hold until the offer closes.',[
        row(fieldArt('tool'),'Staff tools','Matching tools are added automatically in My people. Check the charge and the change in time or risk before dispatch.'),
        row(fieldArt('journal'),'Brass ticket punch','After you match your clue on North Road, open Passengers. Spend one charge to unseal a note.'),
        ...(s.north.yard?[row(fieldArt('shield'),'Yard gear','Choose one in the gear slot at Yard 17 for +1. It stays in your locker.')]:[])
      ],link('spare','market','See the trading post')));
    return pages.join('');
  }
  window.VacancyHandbook={gear,equipment,guide,services,deliveries};
})();
