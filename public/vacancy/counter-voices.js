// One glance on the way in. Use the same people, shutters and props as the
// walk models. Nothing here accepts work, marks a report read or advances RNG.
(() => {
  'use strict';

  const note=(speaker,text)=>({speaker,text});
  const shut={
    'Motel office':'The news board needs parts. The shift board is still here.',
    Courtyard:'The shutter’s down. Bob needs a delivery of materials.',
    Diner:'A food delivery will get the diner counter open again.',
    Clinic:'Housing is waiting on the water delivery.',
    Garage:'The fan’s still. The armory needs a delivery of parts.'
  };
  const quiet={
    'Motel office':[
      'The ledger lies open. The fan lifts one corner of the page.',
      'The brass bell has a thumbprint right on the crown.'
    ],
    Diner:[
      'A curl of steam slips out from under the pot lid.',
      'The stove ticks. A little of its heat reaches the booths.'
    ],
    Clinic:[
      'Two neat stripes run down the fold of the blanket.',
      'The key hooks cast tiny shadows across the open book.'
    ]
  };
  function line(s,place,memberId,sky='day'){
    if(!Object.hasOwn(shut,place))return null;
    const c=s.colony, runs=s.runs;
    const view=window.VacancyStreet.snapshot(s,place,sky);
    const day=window.ColonyEngine.day(s.minute,s);
    const me=s.survivors.find(p=>p.id===memberId);
    const active=id=>runs[id]?.phase==='active';
    // A new shift or a new report gives familiar rooms a different beat.
    const turn=day+s.seq+({dawn:0,day:1,dusk:2,night:3}[sky]??0);
    const pick=(...lines)=>lines[turn%lines.length];

    if(c.displaced)return note('Office notice',active('resettle')?
      'The search for dry rooms is underway. Keep your bag packed.':
      'The last room flooded. Meet at the office to find dry rooms.');
    if(place==='Courtyard'&&view.broken)return note('Depot shutter',
      'Two boards cross the shutter. Bob’s depot needs repairs.');
    if(view.closed)return note('Counter notice',shut[place]);

    if(place==='Motel office'){
      if(s.survivors.some(p=>p.condition==='Stranded'))return note('Rescue board',active('rescue')?
        'The rescue is underway. The pumps are circled in red.':
        'Someone’s stranded at the pumps. Check the rescue deadline.');
      if(c.town.defense)return note('Gate watch','Tracks by the gate. The motel’s on defense.');
      if(!view.occupied){
        if(window.VacancyDesk.open(s,me)&&window.VacancyDesk.quote(s,me).minutes>0)
          return note('Front desk','The radio’s free. A desk job can bring your crew home sooner.');
        return note('Front desk',pick(...quiet[place]));
      }
      const desk=text=>note('Desk clerk',text);
      if(me?.energy===0&&window.VacancyDesk.open(s,me))return desk('Long shift? There’s work at the desk if you’re up for it.');
      if(active('cistern'))return desk('Hear that? Pails knocking together out by the cistern.');
      if(c.lastHaul==null&&c.settlement===1)return desk('The diner needs water. You’ll find the cistern out in the yard.');
      if(view.restored&&sky==='night')return desk('I can read the register by the light of our sign.');
      if(c.settlement>1&&turn%2===0)return desk('New rooms. Same book. I’d know that handwriting anywhere.');
      return desk({
        dawn:'Morning. The keys look just like little suns from this side.',
        day:'Map’s on the left. The little square on the road is us.',
        dusk:'The road’s hard to read at dusk. Have a look at the map.',
        night:'Softly, now. That little bell carries a long way at night.'
      }[sky]);
    }

    if(place==='Courtyard'){
      const bob=text=>note('Bob',text);
      if(active('garden'))return bob('Hear the shovel scrape? That’s the bottom of the pool.');
      if(active('cistern'))return bob('Keep the cloth tight. Only the water ought to get through.');
      if(c.town.defense)return bob('Keep that gate in sight for me, will you?');
      if(c.lastHaul==null&&c.settlement===1)return bob('See that pail? First one goes straight to the diner.');
      if(c.garden===1)return bob('One more bed and that pool’ll feed us every night.');
      const lines=[
        'I count the crates at midnight. One of each kind, tops.',
        'Mind the chair. She folds up if you lean on the back.'
      ];
      if(me?.waterDay===day)lines.unshift('Got your water down on my list. Thanks for carrying it.');
      if(c.garden>=2)lines.unshift('See that depth mark? I’m measuring beans with it now.');
      if(view.restored)lines.unshift('See the thumbprint under the L? That one stays.');
      if(c.filter)lines.unshift('See the green light? That’s our filter from the pumps.');
      if(c.town.repairCycle)lines.unshift('Shutter’s up again. I missed the sound of that bell.');
      return bob(pick(...lines));
    }

    if(place==='Garage'){
      const bay=text=>note('Van bay',text);
      if(active('install'))return bay('A wrench clicks under the hood. The battery’s going in.');
      if(active('depot'))return bay('The battery crew is out. The tester waits on the bench.');
      if(c.van)return bay(pick(
        'The van can carry an extra crate home from the ferry.',
        'The cream cab on the shop board matches the one outside.',
        'The van’s ready. A little grease darkens the tester leads.'
      ));
      if(c.battery)return bay(s.minute<c.batteryDryAt?
        'The battery’s still drying. Best leave the leads off.':
        'The battery’s dry. Time to fit it and try the lights.');
      return bay(pick(
        'The van needs a battery. Try the shelves at the county depot.',
        'The tester’s here. Try the county depot for a battery.'
      ));
    }

    if(place==='Diner'){
      if(active('meal'))return note('Kitchen','The pot lid rattles. A hot meal is on the way.');
      if(active('pantry'))return note('Pantry','A sliver of light under the door gets thinner and thinner.');
      if(!view.occupied)return note('Counter',pick(...quiet[place]));
      const cook=text=>note('The cook',text);
      if(c.wellFedUntil>s.minute)return cook('Hot stew for the road. Bring the jars back, will you?');
      if(c.pantryDay===day)return cook('Door’s sealed for tonight. I can leave the flour down.');
      if(c.lastHaul===day)return cook('Keep the bent pail here. The boy can get both hands on it.');
      if(c.lastHaul==null&&c.settlement===1)return cook('Bring me a pail from the cistern. I’ll get the soup going.');
      if(view.level>=3&&turn%2)return cook('Two pots at last. I can keep the soup off the boil.');
      return cook(sky==='night'?'Sit by the stove. It’s warmer over there.':
        'Mind the flour by the door. Rain gets in under the sill.');
    }

    if(active('clinic'))return note('Recovery beds','A hammer taps along the seam above the beds.');
    if(!view.occupied)return note('Recovery beds',pick(...quiet[place]));
    const ward=text=>note('Attendant',text);
    if(c.shelter<=2)return ward('We’re running out of dry beds. That roof needs a patch.');
    if(c.shelter===5)return ward(pick(
      'Hear the fan? That’s all you hear since we fixed the roof.',
      'I can put the bed back under that seam. Dry as a bone.'
    ));
    if(view.level>=3&&turn%2)return ward('I keep the bottom bunk for folks who can’t climb.');
    return ward(pick(
      'See the shingles beside the ladder? That seam still leaks.',
      'Easy with the bell. There’s a bed just round the corner.'
    ));
  }
  window.VacancyCounterVoices={line};
})();
