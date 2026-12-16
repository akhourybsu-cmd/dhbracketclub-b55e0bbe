// Operations for the shared club economy.
import { W, H, names, plans, plot, terms, book, act, settleContract } from './engine.mjs';
import { marketCost, marketOffices, marketReset, marketValue, marketStats, marketMemory } from './market.mjs';
import { scheduleOrder } from './queue.mjs';

export function crewCost(s, u, n, lot) {
  if (s.economy !== 2) return 1;
  const chosen = s.p[u].industries || [];
  return 2 + (chosen.length && !chosen.includes(n) ? 2 : 0);
}

const seatCache = new WeakMap();
let orchardSites;
export function homeChoices(s) {
  if (seatCache.has(s)) return seatCache.get(s);
  if (!orchardSites) {
    orchardSites = names.map(() => []);
    for (let i = 0; i < W * H; i++) {
      const t = plot(i);
      if (t?.z === 1 && t.price === 2300 && t.near.every(j => plot(j)?.r === t.r))
        orchardSites[t.r].push(i);
    }
  }
  // Compare equal-value starter deeds with identical construction, including
  // a full price cycle. Skip inhospitable regions when there are alternatives.
  const occupied = Object.values(s.p).map(p => plot(p.home));
  const candidates = [];
  const starter = {o:'prospect', b:1, lv:1, hp:100, care:true, debt:0};
  const days = Array.from({length:Math.min(7, terms - s.d)}, (_,d) => ({...s, d:s.d+d}));
  for (const sites of orchardSites) {
    let best, distance = -1;
    for (const i of sites) {
      if (s.lots[i]) continue;
      const t = plot(i);
      const gap = occupied.reduce((m,h) => Math.min(m, (t.x-h.x)**2 + (t.y-h.y)**2), 100000);
      if (gap > distance) { best = i; distance = gap; }
    }
    if (best === undefined) continue;
    const gain = days.reduce((n,world) => n+marketStats(world,best,starter).net,0);
    candidates.push({i:best, gain, distance});
  }
  candidates.sort((a,b) => b.gain-a.gain || b.distance-a.distance || a.i-b.i);
  const target = candidates[0]?.gain;
  const within = candidates.filter(v => v.gain >= target*.95);
  const choices = (within.length>=3 ? within.sort((a,b)=>b.distance-a.distance || b.gain-a.gain) : candidates)
    .slice(0,3).map(v=>v.i);
  seatCache.set(s,choices);
  return choices;
}

export function marketInvalidate(s) {
  seatCache.delete(s);
  marketReset(s);
}

export function marketCredit(s,u,i) {
  const l=s.lots[i], b=book(s,u);
  const cap = !l || l.o!==u || l.debt || l.ask || l.relief ? 0 : Math.floor(marketValue(i,l)*35/100);
  // Check cash generation under a 25% receipts shock, after existing interest.
  const stressed = b.net - Math.ceil(b.income*.25) - b.due;
  const amount = Math.min(cap, Math.max(0,stressed)*40);
  return {cap,amount,interest:Math.ceil(amount/40),stressed};
}

export function marketRank(s) {
  const compare = (a,b) => b.worth-a.worth || (b.surplus||0)-(a.surplus||0) || (a.misses||0)-(b.misses||0);
  const rows = Object.entries(s.p).map(([id,p])=>({id,...p,...book(s,id)})).sort(compare);
  rows.forEach((p,i) => {p.place=i && !compare(p,rows[i-1]) ? rows[i-1].place : i+1});
  return rows;
}

function businessCheck(ok,reason='Order unavailable') {
  if(!ok) throw Error(reason);
}

function issueOrchard(s,u,i,relief=false) {
  s.lots[i]={economy:2,o:u,b:1,lv:1,hp:100,care:true,debt:0,ask:0,starter:true,relief};
  s.p[u].home=i;
}

// Exclude a pending forced sale even when a second, unrelated deed changes hands.
export function reservationLimit(s,b,sold=null) {
  const leaving=b.ids.reduce((sum,i)=>sum+(+i===sold||s.lots[i].liquidate?s.lots[i].lv:0),0);
  return Math.floor((b.tiers-leaving)/3);
}

export function marketAction(s,u,a,name,note) {
  const {k,n,i:site}=a, t=plot(site), l=s.lots[site];
  const p=s.p[u];
  const check=businessCheck;
  if(k==='join') {
    check(!p,'Already enrolled');
    const options=homeChoices(s), i=site??options[0];
    check(options.includes(i) && !s.lots[i], 'Choose an available starter orchard.');
    const index=Object.keys(s.p).length;
    s.p[u]={name:String(name||'Developer').slice(0,26),permits:6,crews:4,cash:18000,late:0,index,industries:[],invoices:0,queue:[]};
    issueOrchard(s,u,i);
    note(s,s.p[u].name+' opened in '+names[plot(i).r]);
    return;
  }
  check(p,'Choose a starter orchard first.');
  if(k==='queue'||k==='unqueue') return scheduleOrder(s,u,a);
  if(k==='recover') {
    check(!p.recovered && !book(s,u).ids.length && p.cash<5700 && !p.invoices,'Recovery unavailable');
    const i=homeChoices(s)[0];
    check(i!==undefined,'No starter site available');
    p.cash=Math.max(1200,p.cash);p.offices=[];p.late=0;p.queue=[];p.recovered=true;
    issueOrchard(s,u,i,true);
    note(s,p.name+' reopened with a nontransferable orchard');
    return;
  }
  check(t,'Select an available parcel.');
  function spend(amount){
    check(p.cash>=amount,'Insufficient cash');p.cash-=amount;
  }
  if(k==='mandate') throw Error('Reserve production at an operating site instead.');
  if(k==='office'){
    const local=book(s,u).ids.filter(i=>plot(+i).r===t.r && s.lots[i].b && s.lots[i].hp>=80);
    check(!p.offices?.includes(t.r) && local.length>=3,'Requires three healthy businesses in this region.');
    spend(marketOffices.opening);
    (p.offices??=[]).push(t.r);
    note(s,p.name+' opened an office in '+names[t.r]);
    return;
  }
  if(k==='project'||k==='build'){
    const purchase=!l;
    check(!purchase || k==='project','Buy the land first.');
    check(!l || (l.o===u && !l.ask && (!l.b||l.b===n) && l.lv<3),'Site unavailable for this project.');
    check(Number.isInteger(n)&&n>=1&&n<=6,'Choose a business.');
    const landBill=purchase?t.price:0;
    if(k==='project')check(a.price===landBill,'Site price changed.');
    check(!purchase || p.permits>=1,'No permits left today.');
    const crews=crewCost(s,u,n,l);
    check(p.crews>=crews,'Requires '+crews+' crew points.');
    spend(landBill+marketCost[n]);
    p.crews-=crews;
    if(purchase)p.permits--;
    if(!p.industries.includes(n))p.industries.push(n);
    const lot=l || (s.lots[site]={economy:2,o:u,lv:0,hp:100,debt:0,ask:0});
    Object.assign(lot,{b:n,lv:lot.lv+1,care:true,builder:u,builtDay:s.d,improved:Math.floor(s.d/7)});
    note(s,p.name+' · '+plans[n]+' tier '+lot.lv+' · #'+site);
    return;
  }
  if(k==='buy'){
    check(p.permits>0,'No permits left today');
    check(!l || (l.ask && l.o!==u && !l.reserved && !l.relief),'Site unavailable');
    const price=l?l.ask:t.price;
    check(a.price===price,'Price changed');
    if(l?.o) {
      const seller=book(s,l.o);
      check(seller.reserved<=reservationLimit(s,seller,site),'Seller needs this site to support orders.');
      check(price<=marketValue(site,l),'Above appraisal');
    }
    spend(price);p.permits--;
    if(l?.o) s.p[l.o].cash+=price-l.debt;
    s.lots[site]={b:0,lv:0,hp:100,care:false,...l,economy:2,o:u,ask:0,debt:0,starter:false,builder:null};
    delete s.lots[site].liquidate;
    delete s.lots[site].until;
    note(s,p.name+' bought #'+site+' for $'+price);
    return;
  }
  check(l?.o===u,'This is not your property.');
  if(k==='reserve'){
    const b=book(s,u);
    check(s.d%5===0 && s.d+5<=terms,'Orders open at the start of each five-close period.');
    check(l.b && l.hp>=80 && !l.ask && Number.isInteger(n) && n>=1 && n+(l.reserved||0)<=l.lv,'Select available healthy capacity.');
    check(n+b.reserved<=reservationLimit(s,b),'One reserved tier per three company tiers.');
    l.reserved=(l.reserved||0)+n;
    note(s,p.name+' reserved '+n+' '+plans[l.b]+' tier'+(n===1?'':'s')+' through close '+(s.d+5));
    return;
  }
  if(k==='loan'){
    const loan=marketCredit(s,u,site);
    check(loan.amount>0 && n===loan.amount,'Check available credit and review the loan.');
    l.debt=n;p.cash+=n;
    note(s,p.name+' borrowed $'+n+' against #'+site);return;
  }
  if(k==='sell'||k==='list'||k==='liquidate'){
    const v=marketValue(site,l), b=book(s,u);
    check(!l.reserved && !l.relief,'Reserved and recovery properties cannot be transferred.');
    if(k!=='list'||n)check(b.reserved<=reservationLimit(s,b,site),'Retain capacity for existing orders.');
    if(k==='liquidate'){
      check(!l.ask && p.late>=1 && s.d<terms,'Choose an unlisted site after a negative close.');
      check(!b.ids.some(i=>s.lots[i].liquidate),'Only one property can be in liquidation.');
      l.ask=Math.floor(v*8/10);l.liquidate=s.d+1;
      note(s,p.name+' offered #'+site+' for one close before a bank sale.');return;
    }
    check(!l.liquidate,'This site is committed to a sale.');
    if(k==='list'){
      check(Number.isSafeInteger(n)&&(n===0||n>=Math.ceil(v*6/10)&&n<=v),'List at 60–100% of appraisal.');
      l.ask=n;
    }else{
      p.cash+=Math.floor(v*6/10)-l.debt;
      delete s.lots[site];
    }
    note(s,p.name+' · #'+site+(k==='sell'?' sold to the bank':n?' listed for $'+n:' withdrawn'));
    return;
  }
  throw Error('Unknown order');
}

export function marketClose(s,regions,note) {
  const dayNo=s.d+1;
  const memory=marketMemory(s);
  // Snapshot every statement before wear, liquidation or a competing order.
  const ledgers=Object.entries(s.p).map(([id,p])=>{
    const totals=book(s,id);
    const sites=totals.ids.map(i=>({i,net:marketStats(s,i,s.lots[i]).net}));
    return {id,p,totals,sites:sites.sort((a,b)=>a.net-b.net || +a.i- +b.i)};
  });
  for(const {id,p,totals:b,sites} of ledgers) {
    const contract=settleContract(s,id,p);
    p.invoices+=b.due;
    const release=dayNo%5===0?p.invoices:0;
    p.invoices-=release;
    p.cash+=b.net-b.due+release;p.last=b.net;
    p.surplus=(p.surplus||0)+b.net;
    p.misses=(p.misses||0)+b.missed;
    p.crews=Math.min(6,p.crews+2);p.permits=Math.min(12,p.permits+4);
    for(const i of b.ids){
      const l=s.lots[i];
      l.hp=l.care?100:Math.max(20,l.hp-5);
      if(dayNo%5===0)delete l.reserved;
      const v=marketValue(i,l);
      if(l.liquidate===dayNo){
        p.cash+=Math.floor(v*6/10)-l.debt;delete s.lots[i];
        note(s,p.name+' · bank cleared #'+i);continue;
      }
      if(l.ask>v)l.ask=0;
    }
    p.late=p.cash<0?p.late+1:0;
    if(p.late>=3){
      const i=sites.find(x=>s.lots[x.i]&&!s.lots[x.i].reserved)?.i;
      if(i!==undefined) {
        const l=s.lots[i];
        if(l.relief)delete s.lots[i];
        else {
          l.ask=Math.floor(marketValue(i,l)*7/10);
          p.cash+=l.ask-l.debt;l.debt=0;l.o=null;l.until=dayNo+7;
        }
        p.late=0;
        note(s,'Foreclosure · #'+i+' from '+p.name);
      }
    }
    (p.history??=[]).push({day:dayNo,profit:b.net,cash:p.cash,lots:b.ids.length,due:b.due,release,...(contract?{contract}:{}),penalty:b.penalty,orders:b.reserved});
    p.history=p.history.slice(-14);
  }
  s.memory=memory;
  s.residents=regions.map(a=>a.pop+a.move);
  s.d=dayNo;
  for(const [i,l] of Object.entries(s.lots)) if(!l.o&&s.d>=l.until)delete s.lots[i];
  marketInvalidate(s);
  if(s.d>=terms)for(const p of Object.values(s.p))p.queue=[];
}

export function marketQuote(s,u,i,n){
  const before=book(s,u), l=s.lots[i], price=l?.o===u?0:l?.ask||plot(i).price;
  const spend=price+(marketCost[n]||0);
  const copy=structuredClone(s);
  Object.assign(copy.p[u],{cash:spend,crews:6,permits:1});
  if(l?.o!==u)act(copy,u,{k:'buy',i,price});
  if(n)act(copy,u,{k:'build',i,n});
  const b=book(copy,u);
  return {spend,left:s.p[u].cash-spend,admin:b.admin-before.admin,change:b.net-before.net,net:b.net};
}
