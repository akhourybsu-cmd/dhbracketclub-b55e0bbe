// The front desk keeps three open requests. Only successful returns stamp the book.
(() => {
  'use strict';
  const tracks={camp:'Camp shifts',field:'Field trips',flex:'Any assignment'};
  const at=place=>['at the '+place.toLowerCase(),m=>m.location===place];
  const role=stat=>['for '+stat+' roles',(m,r)=>r.crew.some(c=>m.roles.some(v=>v.id===c.role&&v.stat===stat))];
  const together=['with 2+ crew',(_,r)=>r.crew.length>=2];
  const clear=['on clean or exceptional trips',(_m,_r,v)=>v.outcome==='Clean success'||v.outcome==='Exceptional success'];
  const requests={
    // One job earns one stamp, or two for the listed shortcut. No request requires
    // a particular facility, a second player or even access to its bonus.
    camp:[
      ['Water for the coffee pot','June Mercer',7,'mint',at('Courtyard')],
      ['A cot by the kitchen','The night cook',8,'bandage',at('Diner')],
      ['Straighten the room keys','Bob',7,'favor',role('Dexterity')],
      ['The last clean towel','Lee Molina',8,'relief',role('Strength')],
      ['Glass for the rain gauge','Hal Price',7,'bandage',role('Intelligence')],
      ['Two sets of hands','Kit Archer',8,'favor',together],
      ['A seat for the late shift','June Mercer',7,'mint',role('Charisma')],
      ['Listen for the pipes','The night clerk',8,'relief',role('Composure')]
    ],
    field:[
      ['Bring back the empties','Inez Vale',7,'water',at('Ferry landing')],
      ['A dry ride for the mail','Tess Vale',6,'food',together],
      ['Strays on the night wire','Sal Doyle',7,'parts',['on the Night Line',m=>!!m.line]],
      ['A receipt from every stop','The porter',6,'supplies',role('Charisma')],
      ['A way past the washout','Art Moss',7,'materials',role('Strength')],
      ['The low road home','Tess Vale',6,'water',clear],
      ['Someone at the far end','Nell Pike',7,'food',role('Composure')],
      ['A spare for the garage','Hal Price',6,'parts',role('Intelligence')]
    ],
    flex:[
      ['Someone to walk me back','The night clerk',11,'favor',together],
      ['Patch the travel bags','Kit Archer',10,'relief',role('Dexterity')],
      ['Names for the guestbook','Bob',11,'mint',role('Charisma')],
      ['Who left the lights on?','Nell Pike',10,'favor',role('Intelligence')],
      ['Hands for the stretcher','Lee Molina',11,'bandage',role('Strength')],
      ['Messages for the ferry','Inez Vale',10,'relief',['on field trips',m=>m.tier>=2]],
      ['A quiet hour for the kids','The porter',11,'favor',role('Composure')],
      ['Lunch for the work crew','The night cook',10,'mint',['on camp shifts',m=>m.tier===1]]
    ]
  };

  function init(s){
    const book=s.colony.requests??={};
    for(const id of Object.keys(tracks))book[id]??={completed:0,progress:0};
    return s;
  }

  // Each eight-card run uses every entry once. Odd strides cycle through
  // all eight slots. Even changes of starting slot prevent boundary repeats.
  function current(s,id){
    const {completed,progress}=s.colony.requests[id];
    const deck=requests[id],round=Math.floor(completed/deck.length);
    const index=((s.colony.established>>>0)+round*2+(completed%deck.length)*(1+2*(round%4)))%deck.length;
    const [title,person,target,prize,[shortcut,bonus]]=deck[index];
    const goal=tracks[id]+' · Double '+shortcut;
    const reward=prize==='relief'?'Fill a shortage or earn 1 favor':
      prize==='favor'?'1 favor':prize==='supplies'?'1 shared supply':
      prize==='mint'||prize==='bandage'?globalThis.VacancyLoot.items[prize].name+' per finisher':
      '1 '+prize+' delivery';
    return {card:{id,title,person,goal,reward,progress,target,completed},prize,bonus};
  }

  function cards(s){
    return Object.keys(tracks).map(id=>current(s,id).card);
  }

  function pay(s,r,title,prize,tokens){
    const t=s.colony.town, W=globalThis.VacancyWorld, L=globalThis.VacancyLoot;
    const note=message=>tokens.push(title+' · '+message);
    if(prize==='supplies'){
      s.colony.supplies++;
      note('+1 shared supply');
      return;
    }
    if(prize==='mint'||prize==='bandage'){
      const recipients=[];
      for(const p of s.survivors){
        if(r.crew.some(c=>c.playerId===p.id)&&L.give(p,prize))recipients.push(p.name);
      }
      if(recipients.length){
        note(L.items[prize].name+' for '+recipients.join(', '));
        return;
      }
      // A full crew still earns a single shared favor. Never overfill a pack.
    }else{
      const key=prize==='relief'?t.short[0]:prize;
      if(key&&W.goods.includes(key)){
        const destination=W.deliver(s,key);
        note('1 '+key+' crate · '+destination);
        return;
      }
    }
    t.favors++;
    note('+1 favor');
  }

  function credit(s,r,m,result,tokens){
    if(!['Complete','Rescued','Costly success','Clean success','Exceptional success'].includes(result.outcome))return;
    // The engine calls this once before deleting the run in the same saved revision.
    // A replayed report, a recruiting crew or a second call cannot mint extra stamps.
    if(s.runs[m.id]!==r||r.phase!=='active'||r.endsAt>s.minute||!r.crew.length||r.requestsCredited)return;
    r.requestsCredited=true;
    for(const id of [m.tier===1?'camp':'field','flex']){
      const {card,bonus,prize}=current(s,id),track=s.colony.requests[id];
      track.progress+=bonus(m,r,result)?2:1;
      if(track.progress>=card.target){
        pay(s,r,card.title,prize,tokens);
        track.completed++;
        track.progress=0;
      }
    }
  }

  globalThis.VacancyRequests={init,credit,cards};
})();
