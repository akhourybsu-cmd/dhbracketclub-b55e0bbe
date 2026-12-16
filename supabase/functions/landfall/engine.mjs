import { runOrders } from './queue.mjs';
import { marketCost, marketValue, marketStats, marketBook } from './market.mjs';
import { marketRank, marketClose, marketAction, marketQuote, marketInvalidate } from './enterprise.mjs';
export { homeChoices, crewCost, marketCredit, reservationLimit } from './enterprise.mjs';

export const W=240,H=168,day=86400000,terms=90
export const names="Westhaven Northmere Alderwick Fairview Kingsport Eastreach Mossbank Glenwood Bellmont Crownvale Lakehurst Ashport Redcliff Willowdale Highgate Sterling Woodbury Seabright Goldbay Southbank Oakmont Brighton Rosefield Tidewater".split(" ")
export const plans=["Vacant","Orchard","Homes","Shops","Depot","Resort","Builder yard"],cost=[0,2400,4800,5800,6500,8500],gross=[0,290,480,500,590,630],fees=[0,55,115,150,190,240]
export const colors=['#f8ba45','#e87971','#8eb9ff','#bc91ef','#64d9be','#f591c9','#cad86a']
function noise(x,y){let a=Math.sin(x*12.9898+y*78.233)*43758.545;return a-Math.floor(a)}
export function land(x,y){
 if(x<0||x>=W||y<0||y>=H)return false
 let a=(x-120)/118,b=(y-84)/79
 return a*a+b*b<.94+.09*Math.sin(x*.17+y*.07)+.08*Math.cos(y*.24-x*.08)+.035*Math.sin(x*.7+y*.51)&&((x-147)**2+2*(y-66)**2>175)&&((x-74)**2+3*(y-102)**2>90)
}
export function plot(i){
 let x=i%W,y=Math.floor(i/W)
 if(!Number.isInteger(i)||!land(x,y))return null
 let r=Math.floor(x/40)+6*Math.floor(y/42),near=[i-1,i+1,i-W,i+W],shore=near.some(j=>!land(j%W,Math.floor(j/W))),road=x%20===10||y%21===10
 let z=shore?5:road?4:1+Math.floor(noise(x,y)*3),price=1800+Math.floor(noise(y,x)*12)*100+(shore?1800:road?900:0)
 return {i,x,y,r,near,z,price,road,shore}
}
export function costFor(s,n){return s.economy===2?marketCost[n]:cost[n]}
export function fresh(now,economy=1){return {...(economy===2?{economy}:{}),start:now,d:0,p:{},lots:{},log:[],fund:{}}}
export function value(i,l){return l.economy===2?marketValue(i,l):plot(+i).price+Math.floor(cost[l.b]*l.lv*.8)}
const cache=new WeakMap()
export const events=[
 ['Farmers’ market','Orchards +25% · Shops +12%',0,25,0,12,0,0],
 ['Moving season','Homes +25% · Depots +10%',0,0,25,0,10,0],
 ['Heat wave','Orchards −30% · Resorts +25%',0,-30,0,0,0,25],
 ['Freight strike','Depots −25% · Shops −16%',0,0,0,-16,-25,0],
 ['Arts festival','Resorts +30% · Shops +18%',0,0,0,18,0,30],
 ['Storm front','Resorts −35% · Homes −12%',0,0,-12,0,0,-35],
 ['Export contract','Depots +25% · Orchards +15%',0,15,0,0,25,0],
 ['Quiet season','Shops −15% · Homes +10%',0,0,10,-15,0,0]]
export function outlook(d,r){return events[(Math.floor(d/3)*3+r*5+Math.floor(d/24))%events.length]}
export const platforms=[
 {name:'Nia Vale',title:'Garden districts',rates:[0,9,8,0,-4,0]},
 {name:'Orin Pike',title:'Freight express',rates:[0,4,-4,3,10,0]},
 {name:'Tess Sol',title:'Late nights',rates:[0,0,-3,7,0,10]}
]
export const shows=[
 {name:'Neon Harbor',kind:'Rooftop synth tour',line:'The Glass Orbits play an open-air set above the streets.',rates:[0,0,-3,8,0,12],color:'#ff68bb'},
 {name:'After the Rain',kind:'Outdoor cinema',line:'The new mystery serial premieres under the stars.',rates:[0,0,3,9,0,6],color:'#73e4ff'},
 {name:'Field Notes',kind:'Food & vinyl fair',line:'Local growers and record collectors share the market stalls.',rates:[0,12,0,6,4,0],color:'#ffd05f'},
 {name:'Cloud Circuit',kind:'Arcade finals',line:'Teams compete in the regional arcade championship.',rates:[0,0,0,10,6,5],color:'#b7adff'}
]
export function culture(d,r){return shows[(Math.floor(d/7)+r)%4]}
export function council(s,r){return platforms[s.councils?.[r]?.winner]||null}
export function countVotes(s,a){
 let votes=[0,0,0]
 for(let [id,n] of Object.entries(s.ballots?.[a.r]||{}))if(a.owners[id])votes[n]++
 return votes
}
function elect(s,regions,close=s.d+1){
 let councils={}
 for(let a of regions){
  let tally=countVotes(s,a),high=Math.max(...tally)
  if(!high)continue
  let winner=tally.filter(n=>n===high).length===1?tally.indexOf(high):null
  councils[a.r]={winner,tally,day:close}
  note(s,a.name+' · '+(winner===null?'Council deadlock · regular rates':platforms[winner].name+' elected · '+platforms[winner].title))
 }
 s.councils=councils;s.ballots={}
}
export function census(s){
 if(cache.has(s))return cache.get(s)
 let all=names.map((name,r)=>({name,r,units:Array(s.economy===2?7:6).fill(0),pop:s.residents?.[r]??160,jobs:0,traffic:0,total:0,transit:s.fund[r]>=12000,owners:{},anchor:null}))
 for(let [id,l] of Object.entries(s.lots)){
 if(!l.o||!l.b)continue
 let a=all[plot(+id).r],units=l.lv*l.hp/100
 if(l.hp>=80&&[3,5].includes(l.b)&&(!a.venue||l.lv>s.lots[a.venue].lv))a.venue=+id
 a.units[l.b]+=units;a.total+=units;a.anchor??=+id
 a.owners[l.o]=(a.owners[l.o]||0)+units
 }
 for(let a of all)forecast(a)
 cache.set(s,all);return all
}
function forecast(a){
 let [,farms,homes,stores,depots,resorts]=a.units
 a.jobs=Math.round(80+farms*9+stores*22+depots*32+resorts*40+(a.units[6]||0)*22)
 a.beds=Math.round(160+homes*60)
 a.traffic=Math.max(0,Math.ceil((a.total-7-depots*3-(a.transit?14:0))/2))
 let target=Math.min(a.beds,a.jobs*2+Math.round(stores*12)+(a.transit?50:0))
 a.move=Math.sign(target-a.pop)*Math.min(Math.abs(target-a.pop),Math.ceil(Math.abs(target-a.pop)*.3))
 a.stage=a.pop>=600?'City':a.pop>=300?'Town':a.pop>160?'Village':'Frontier'
 a.leader=Object.entries(a.owners).sort((a,b)=>b[1]-a[1])[0]?.[0]
}
export function local(s,i,l){
 let r=plot(+i).r,a=census(s)[r],old=s.lots[i]
 if(old!==l){
 a={...a,units:[...a.units]}
 for(let [item,k] of [[old,-1],[l,1]])if(item?.b&&item.o){
 let delta=k*item.lv*item.hp/100;a.units[item.b]+=delta;a.total+=delta
 }
 forecast(a)
 }
 let [,f,h,m,d,v]=a.units
 let modifiers=[0,Math.min(20,Math.floor(5*d+3*m)),Math.floor(30*(a.pop/a.beds-1)),Math.min(30,Math.floor((a.pop-160)/12+3*f))-Math.min(42,Math.ceil(Math.max(0,m-a.pop/70)*8)),Math.min(25,Math.floor(3*(f+m))),Math.min(25,Math.floor(5*m+2*h))-Math.min(40,Math.ceil(Math.max(0,v-a.pop/100)*10))]
 let weather=outlook(s.d,r)[l.b+2]
 if(weather<0&&(s.shields?.[r]||0)>=6000)weather=Math.ceil(weather/4)
 let civic=council(s,r)?.rates[l.b]??0
 let hasVenue=a.venue
 if(old!==l&&l.o&&l.hp>=80&&[3,5].includes(l.b))hasVenue=true
 let festival=hasVenue&&s.d%7<3?culture(s.d,r).rates[l.b]:0
 let congestion=l.b?Math.min(25,a.traffic*3):0
 return {civic,festival,market:modifiers[l.b],weather,congestion}
}
export const mandates=[
 ['Main Street','Operate homes and shops in this region',1800],
 ['Freight network','Operate an orchard and a depot here',2100],
 ['Regional HQ','Operate four developed lots here',2600]]
export function progress(s,u,c){
 let types=Object.entries(s.lots).filter(([i,l])=>l.o===u&&l.b&&l.hp>=80&&plot(+i).r===c.r).map(([,l])=>l.b)
 return c.n===2?Math.min(4,types.length):(c.n===0?[2,3]:[1,4]).filter(k=>types.includes(k)).length
}
// A signed regional contract survives the move to shared markets. Grade it
// before wear on the promised close, even when the owner was away.
export function settleContract(s,u,p){
 let c=p.contract
 if(c&&c.end===s.d+1){
 let ok=progress(s,u,c)===(c.n===2?4:2)
 const payment=ok?mandates[c.n][2]:-700
 p.cash+=payment
 p.lastContract='Day '+c.end+' · '+mandates[c.n][0]+(ok?' delivered +$'+mandates[c.n][2]:' missed −$700')
 note(s,p.name+' · '+p.lastContract)
 p.contract=null
 return payment
 }
 return 0
}
function closeDay(s,u,p,net,ids){
 settleContract(s,u,p)
 p.history??=[]
 p.history.push({day:s.d+1,profit:net,lots:ids.length,cash:p.cash})
 if(p.history.length>14)p.history.shift()
}
export function stats(s,i,l){
 if(s.economy===2)return marketStats(s,i,l)
 let t=plot(+i),adj=t.near.map(j=>s.lots[j]).filter(a=>a?.o&&a.b&&a.hp>=60)
 let bonus=(t.z===l.b?30:0)+adj.filter(a=>a.o===l.o).length*4+(s.fund[t.r]>=12000?15:0)
 if(l.b===3)bonus+=Math.min(3,adj.filter(a=>a.b===2).length)*18
 if(l.b===2&&adj.some(a=>a.b===3))bonus+=12
 let hot=1+(Math.floor(s.d/7)+t.r)%5
 if(l.b===hot)bonus+=20
 let effects=local(s,i,l)
 bonus=Math.max(-85,bonus+effects.civic+effects.festival+effects.market+effects.weather-effects.congestion)
 let income=Math.floor(gross[l.b]*l.lv*(100+bonus)*l.hp/10000)
 let charge=85+fees[l.b]*l.lv+Math.ceil(l.debt*.025)+(l.care?24:0)
 return {...effects,income,charge,net:income-charge,bonus,hot}
}
export function overhead(count){return Math.min(390,Math.max(0,count-6)*12)}
export function book(s,u){
 if(s.economy===2)return marketBook(s,u)
 let ids=Object.keys(s.lots).filter(i=>s.lots[i].o===u),worth=s.p[u].cash,net=0,debt=0
 for(let i of ids){let l=s.lots[i];worth+=value(i,l)-l.debt;debt+=l.debt;net+=stats(s,i,l).net}
 let offices=s.p[u].offices||[],covered=ids.filter(i=>offices.includes(plot(+i).r)).length
 let admin=overhead(ids.length)*(ids.length-covered)+Math.ceil(overhead(ids.length)*.45)*covered+offices.length*60
 return {ids,worth,net:net-admin,debt,admin}
}
function note(s,msg){s.log.unshift('D'+s.d+' · '+msg);s.log.length=Math.min(60,s.log.length)}
function mortgage(s,u,i){let l=s.lots[i];l.debt=Math.floor(value(i,l)*.5);s.p[u].cash+=l.debt;l.ask=0;note(s,s.p[u].name+' mortgaged #'+i)}
// Only the strongest healthy development per sector counts each day.
export function focusIndustry(d,r){return 1+(Math.floor(d/7)*3+r+2)%5}
export function influence(s){
 let table=names.map(()=>({}))
 for(let [i,l] of Object.entries(s.lots)){
 if(!l.o||!l.b||l.hp<80)continue
 let r=plot(+i).r,scores=table[r]
 let sectors=scores[l.o]??=Array(s.economy===2?7:6).fill(0)
 sectors[l.b]=Math.max(sectors[l.b],l.lv+2)
 if(l.builder===l.o&&l.improved===Math.floor(s.d/7)){
 sectors[0]=Math.max(sectors[0],l.b===focusIndustry(s.d,r)?6:2)
 }
 }
 return table.map((byOwner,r)=>Object.fromEntries(Object.entries(byOwner).map(([id,sectors])=>[id,sectors.reduce((a,b)=>a+b,0)+(s.crowns?.[r]&&!s.crowns[r].winners.includes(id)&&sectors.slice(1).filter(Boolean).length>=2?2:0)])))
}
export function standings(s,r){
 let totals=s.influence?.[r]||{},today=influence(s)[r]
 return Object.keys(s.p).map(id=>({id,points:totals[id]||0,today:today[id]||0})).filter(v=>v.points||v.today).sort((a,b)=>b.points-a.points||b.today-a.today)
}
function regionalClose(s){
 let daily=influence(s)
 s.influence??=names.map(()=>({}))
 for(let [r,scores] of daily.entries()){
 let cumulative=s.influence[r]
 for(let [id,n] of Object.entries(scores))cumulative[id]=(cumulative[id]||0)+n
 }
 if((s.d+1)%7!==0&&s.d+1!==terms)return
 s.crowns={};let payouts={}
 for(let [r,table] of s.influence.entries()){
 let top=Math.max(0,...Object.values(table))
 if(top<36)continue
 let winners=Object.keys(table).filter(id=>table[id]===top)
 s.crowns[r]={winners,top,day:s.d+1}
 for(let id of winners){
 let p=s.p[id]
 p.titles=(p.titles||0)+1
 payouts[id]=(payouts[id]||0)+Math.floor(1200/winners.length)
 }
 note(s,names[r]+' · '+winners.map(id=>s.p[id].name).join(' & ')+' won with '+top+' points')
 }
 for(let [id,p] of Object.entries(s.p)){
 p.award=s.economy===2?0:Math.min(2400,payouts[id]||0)
 p.cash+=p.award
 }
 s.influence=names.map(()=>({}))
}
export function rank(s){
 if(s.economy===2)return marketRank(s)
 return Object.entries(s.p).map(([id,a])=>({id,...a,...book(s,id)})).sort((a,b)=>b.worth-a.worth||b.ids.length-a.ids.length||(b.titles||0)-(a.titles||0)||a.index-b.index)
}
export function settle(s,now){
 while(s.d<Math.min(terms,Math.floor((now-s.start)/day))){
 let regions=census(s)
 regionalClose(s)
 if(s.economy===2){
   marketClose(s,regions,note)
   if(s.d%7===0)elect(s,regions,s.d)
   cache.delete(s)
   marketInvalidate(s)
   if(s.d<terms)runOrders(s)
   continue
 }
 let statements=Object.keys(s.p).map(u=>{
 let b=book(s,u)
 let weakest=b.ids.reduce((i,j)=>i===null||stats(s,j,s.lots[j]).net<stats(s,i,s.lots[i]).net?j:i,null)
 return [u,{...b,weakest}]
 })
 for(let [u,{net,ids,weakest}] of statements){
 let p=s.p[u];p.cash+=net;p.last=net;p.crews=Math.min(6,(p.crews??4)+2);p.permits=Math.min(12,(p.permits??6)+4)
 closeDay(s,u,p,net,ids)
 for(let i of ids){let l=s.lots[i];l.hp=l.care?100:Math.max(20,l.hp-5)}
 if(p.cash>=0){p.late=0;continue}
 let free=ids.filter(i=>!s.lots[i].debt).sort((a,b)=>value(a,s.lots[a])-value(b,s.lots[b]))
 if(free.length)mortgage(s,u,free[0])
 if(p.cash>=0){p.late=0;continue}
 if(++p.late>=3&&ids.length){
 let i=weakest,l=s.lots[i]
 l.ask=Math.floor(value(i,l)*.7);p.cash+=l.ask-l.debt;l.o=null;l.debt=0;l.until=s.d+8;p.late=0
 note(s,'Foreclosure • #'+i+' from '+p.name)
 }
 }
 if((s.d+1)%7===0)elect(s,regions)
 s.residents=regions.map(a=>a.pop+a.move)
 s.d++
 cache.delete(s)
 for(let a of census(s))if(a.stage!==regions[a.r].stage)note(s,a.name+' is now a '+a.stage+' · '+a.pop+' residents')
 for(let [i,l] of Object.entries(s.lots))if(!l.o&&s.d>=l.until)delete s.lots[i]
 }
}
function check(ok,msg='Action unavailable'){if(!ok)throw Error(msg)}
export function act(s,u,a,name){
 cache.delete(s)
 if(s.economy===2)marketInvalidate(s)
 try{return execute(s,u,a,name)}finally{
   cache.delete(s)
   if(s.economy===2)marketInvalidate(s)
 }
}
function execute(s,u,a,name){
 check(s.d<terms,'Season complete')
 if(s.economy===2&&!['vote','shield','fund','closeOffice','care','repair','repay'].includes(a.k))
   return marketAction(s,u,a,name,note)
 let p=s.p[u],i=a.i,t=plot(i),l=s.lots[i],n=a.n
 if(a.k==='join'){
 check(!p)
 let index=Object.keys(s.p).length
 let candidates=[]
 for(let j=0;j<W*H;j++){let q=plot(j);if(q&&!s.lots[j]&&q.z===1&&q.price===2300)candidates.push(j)}
 check(candidates.length,'World full')
 let interior=candidates.filter(j=>{let q=plot(j);return q.near.every(k=>plot(k)?.r===q.r)&&!q.shore})
 if(interior.length>0&&index>0)candidates=interior
 let homes=Object.values(s.p).map(v=>plot(v.home))
 let distance=j=>{let q=plot(j);return Math.min(...homes.map(h=>(q.x-h.x)**2+(q.y-h.y)**2),100000)}
 i=homes.length?candidates.sort((a,b)=>distance(b)-distance(a))[0]:candidates[Math.floor(candidates.length/2)]
 s.p[u]={name:String(name||'Developer').slice(0,26),permits:6,crews:4,cash:18000,home:i,late:0,index}
 s.lots[i]={o:u,b:1,lv:1,hp:100,care:true,debt:0,ask:0}
 note(s,s.p[u].name+' opened in '+names[plot(i).r]);return
 }
 check(p&&t)
 function pay(m){check(p.cash>=m,'Insufficient cash');p.cash-=m}
 if(a.k==='vote'){
 check(s.d<84&&Number.isInteger(n)&&n>=0&&n<platforms.length,'Voting closed or invalid ballot')
 check(census(s)[t.r].owners[u],'Operate a business in this region to vote')
 s.ballots??={};s.ballots[t.r]??={};s.ballots[t.r][u]=n
 return
 }
 if(a.k==='buy'){
 check(p.permits>0,'No permits left today')
 check(!l||l.ask&&l.o!==u,'Already owned')
 let amount=l?l.ask:t.price;check(a.price===amount,'Price changed');pay(amount);p.permits--
 if(l?.o)s.p[l.o].cash+=amount-l.debt
 s.lots[i]={b:0,lv:0,hp:100,care:false,...l,o:u,ask:0,debt:0,builder:null}
 note(s,p.name+' bought #'+i+' for $'+amount);return
 }
 if(a.k==='closeOffice'){
 check(p.offices?.includes(t.r));p.offices=p.offices.filter(r=>r!==t.r)
 note(s,p.name+' closed the '+names[t.r]+' office');return
 }
 if(a.k==='recover'){
 check(!p.recovered&&book(s,u).ids.length===0&&p.cash<4200&&!p.contract,'Recovery unavailable')
 p.cash=4200;p.offices=[];p.recovered=true;p.late=0
 note(s,p.name+' received a one-time restart grant');return
 }
 if(a.k==='office'){
 check(!p.offices?.includes(t.r)&&book(s,u).ids.filter(i=>plot(+i).r===t.r).length>=6,'Requires six regional properties')
 pay(18500);p.offices??=[];p.offices.push(t.r)
 note(s,p.name+' opened a regional office in '+names[t.r]);return
 }
 if(a.k==='mandate'){
 check(Number.isInteger(n)&&n>=0&&n<3&&!p.contract&&s.d+5<=terms,'No contract available')
 p.contract={i,n,r:t.r,end:s.d+5}
 note(s,p.name+' signed '+mandates[n][0]+' in '+names[t.r]);return
 }
 if(a.k==='shield'){
 let f=s.shields?.[t.r]||0;check(f<6000);pay(1000);s.shields??={};s.shields[t.r]=f+1000
 note(s,p.name+' funded resilience in '+names[t.r]);return
 }
 if(a.k==='fund'){let f=s.fund[t.r]||0;check(f<12000);pay(1000);s.fund[t.r]=f+1000;note(s,p.name+' backed '+names[t.r]);return}
 check(l?.o===u)
 switch(a.k){
 case 'build':check((p.crews??4)>0,'Crews busy. Two more at the next close.');check(Number.isInteger(n)&&n>=1&&n<=5&&(!l.b||l.b===n)&&l.lv<3&&!l.ask);pay(cost[n]);p.crews=(p.crews??4)-1;l.builtDay=s.d;l.improved=Math.floor(s.d/7);l.builder=u;l.b=n;l.lv++;l.care=true;break
 case 'care':l.care=!l.care;break
 case 'repair':check(l.hp<100);pay((100-l.hp)*12);l.hp=100;break
 case 'loan':check(!l.debt);mortgage(s,u,i);return
 case 'repay':check(l.debt);pay(l.debt);l.debt=0;break
 case 'list':check(Number.isInteger(n)&&(n===0||n>=Math.ceil(value(i,l)*.6)&&n<=value(i,l)*2),'Outside market range');l.ask=n;break
 case 'sell':p.cash+=Math.floor(value(i,l)*.6)-l.debt;delete s.lots[i];break
 default:throw Error('Unknown order')
 }
 const action={build:(l.lv>1?'upgraded':'built')+' '+plans[l.b]+' · Tier '+l.lv+' on',care:l.care?'resumed care at':'paused care at',repair:'restored',repay:'repaid the mortgage on',list:n?'listed for $'+n+' ·':'withdrew',sell:'sold to the bank ·'}[a.k]
 note(s,p.name+' '+action+' #'+i)
}

// Isolated quotations run the same orders as settlement. No permits, money or logs are spent.
export function quote(state,who,i,build=0){
 if(state.economy===2)return marketQuote(state,who,i,build)
 const before=book(state,who),lot=state.lots[i],buy=lot?.o!==who
 const price=buy?(lot?.ask||plot(i).price):0
 const sim={...state,lots:{...state.lots},p:{...state.p},log:[]}
 if(lot)sim.lots[i]={...lot}
 const total=price+(build?cost[build]:0)
 if(lot?.o)sim.p[lot.o]={...state.p[lot.o]}
 sim.p[who]={...state.p[who],cash:total,permits:1,crews:1}
 if(buy)act(sim,who,{k:'buy',price,i})
 if(build)act(sim,who,{k:'build',n:build,i})
 const after=book(sim,who)
 return {spend:total,left:state.p[who].cash-total,admin:after.admin-before.admin,change:after.net-before.net,net:after.net}
}
export function outlookClose(state,who){
 const copy=structuredClone(state),p=copy.p[who],cash=p.cash
 if(copy.d>=terms)return null
 const here=book(copy,who)
 settle(copy,copy.start+(copy.d+1)*day)
 const after=book(copy,who)
 return {balance:p.cash,operations:here.net,additional:p.cash-cash-here.net,loan:Math.max(0,after.debt-here.debt),foreclosed:here.ids.length>after.ids.length,late:p.late}
}
