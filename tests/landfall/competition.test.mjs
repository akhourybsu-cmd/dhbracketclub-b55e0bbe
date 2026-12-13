import assert from 'node:assert/strict'
import {fresh,act,plot,settle,day,rank,book,stats,influence,standings} from '../../supabase/functions/landfall/engine.mjs'
const lots=Array.from({length:40320},(_,i)=>plot(i)).filter(Boolean)
assert.equal(lots.length,27039)
for(let r=0;r<24;r++)assert(lots.some(t=>t.r===r))
const start=()=>{let s=fresh(0);for(let id of ['a','b'])act(s,id,{k:'join'},id);return s}
const go=(s,u,k,i,n)=>act(s,u,{k,i,n,price:plot(i)?.price})
const asset=(o,b,lv=1,hp=100)=>({o,b,lv,hp,care:true,ask:0,debt:0})
let s=start(),h=s.p.a.home,r=plot(h).r
s.lots[h+1]=asset('a',1,2);s.lots[h+2]=asset('a',2,3,79)
assert.equal(influence(s)[r].a,4)
s.lots[h+2].hp=80
assert.equal(influence(s)[r].a,9)
s=start();s.lots={}
for(let n of [7,8,9,10]){
 let ids=lots.filter(t=>t.r===n)
 for(let [k,id] of ['a','b'].entries()){
 s.lots[ids[k*2].i]=asset(id,1);s.lots[ids[k*2+1].i]=asset(id,2)
 }
}
settle(s,7*day)
assert.equal(s.p.a.award,2400);assert.equal(s.p.b.award,2400)
assert.equal(s.crowns[7].winners.length,2)
assert.equal(standings(s,7)[0].points,0)
s=start()
settle(s,6*day)
for(let b=2;b<=5;b++)s.lots[h+b]=asset('a',b)
settle(s,7*day)
assert.equal(s.p.a.award,0)
assert.equal(s.p.b.award,0)
settle(s,14*day);assert.equal(s.p.a.award,1200)
s=start();s.p.a.cash=100000
for(let n=1;n<=5;n++)go(s,'a','buy',h+n)
for(let n=1;n<=4;n++)go(s,'a','build',h+n,1)
let before=s.p.a.cash
assert.throws(()=>go(s,'a','build',h+5,1))
assert.equal(before,s.p.a.cash);settle(s,day)
assert.equal(s.p.a.crews,2)
go(s,'a','build',h+5,1)
settle(s,10*day);assert.equal(s.p.a.crews,6)
s=start()
let original=stats(s,h,s.lots[h]).net
go(s,'a','buy',h+1)
assert.equal(stats(s,h,s.lots[h]).net,original)
go(s,'a','build',h+1,2);assert(stats(s,h,s.lots[h]).net>original)
s.p.a.offices=[r];go(s,'a','closeOffice',h)
assert.throws(()=>go(s,'a','recover',h))
s.lots={};s.p.a.cash=-300;go(s,'a','recover',h)
assert.equal(s.p.a.cash,4200);s.p.a.cash=0;assert.throws(()=>go(s,'a','recover',h))
s=start();s.lots={};s.p.b.titles=1
assert.equal(rank(s)[0].id,'b')
s=start()
for(let j=0;j<8;j++)act(s,'extra'+j,{k:'join'},'Company '+j)
assert.equal(new Set(Object.values(s.p).map(a=>a.home)).size,10)
assert.equal(new Set(rank(s).map(a=>a.worth)).size,1)
console.log('Map, ownership, crews, contests, rescue and standings passed')
s=start()
let i=h+1
go(s,'a','buy',i)
let n=1+(r+2)%5
go(s,'a','build',i,n)
assert.equal(influence(s)[r].a,(n===1?3:6)+6)
go(s,'a','list',i,plot(i).price+[0,1920,3840,4640,5200,6800][n])
act(s,'b',{k:'buy',i,price:s.lots[i].ask})
assert.equal(influence(s)[r].b,3)
s.crowns={[r]:{winners:['a']}}
s.lots[i+1]=asset('b',n===1?2:1)
assert.equal(influence(s)[r].b,8)
console.log('Specialization and challenger scoring passed')
