import assert from 'node:assert/strict'
import {fresh,act,settle,day,book,plot,stats,census,progress,outlook,events} from '../../supabase/functions/landfall/engine.mjs'
import {rival} from './rival.mjs'
const s=fresh(0),cmd=(u,k,i,n)=>act(s,u,{k,i,n,price:plot(i)?.price},u)
for(let u of ['a','b','c','d'])cmd(u,'join')
let h=s.p.a.home,r=plot(h).r
function build(u,i,n){cmd(u,'buy',i);cmd(u,'build',i,n)}
cmd('a','mandate',h,0)
assert.throws(()=>cmd('a','mandate',h,1))
build('a',h+1,2);build('a',h+2,3)
assert.equal(progress(s,'a',s.p.a.contract),2)
cmd('b','mandate',h,1)
let before=s.p.a.cash,costs=0
for(let i=1;i<=5;i++){
 costs+=book(s,'a').net
 settle(s,i*day)
}
assert.equal(s.p.a.cash,before+costs+1800)
assert.equal(s.p.b.cash,18000+s.p.b.history.reduce((x,l)=>x+l.profit,0)-700)
assert(census(s)[r].pop>160)
let preview=stats(s,h+3,{o:'b',b:3,lv:1,hp:100,debt:0,care:true})
build('b',h+3,3)
assert.equal(stats(s,h+3,s.lots[h+3]).net,preview.net)
while(outlook(s.d,r)!==events[2])settle(s,(s.d+1)*day)
let baseline=stats(s,h,s.lots[h])
for(let n=0;n<6;n++)cmd('c','shield',h)
assert.equal(baseline.weather,-30);assert.equal(stats(s,h,s.lots[h]).weather,-7)
assert.throws(()=>cmd('d','shield',h))
let clone=structuredClone(s),same=structuredClone(s);clone.p=Object.fromEntries(Object.entries(clone.p).reverse())
settle(clone,90*day);for(let i=same.d+1;i<=90;i++)settle(same,i*day)
assert.deepEqual(clone.p,same.p);assert.deepEqual(clone.residents,same.residents)
for(let i=s.d;i<90;i++){
 for(let u of ['a','b','c','d'])rival(s,u,h)
 let all=Object.keys(s.p).map(u=>book(s,u))
 for(let b of all)assert(Number.isFinite(b.worth)&&Number.isFinite(b.net))
 settle(s,(i+1)*day)
 if(s.d%15===0)console.log(s.d,census(s)[r].pop,census(s)[r].traffic,all.map(b=>[b.ids.length,b.net,b.worth]))
}
assert.equal(s.p.a.history.length,14)
console.log('living economy passed')
let p=s.p.a
const saved=structuredClone(s)
saved.d=80
const previous=book(saved,'a')
act(saved,'a',{k:'office',i:h})
const after=book(saved,'a')
assert.equal(after.worth,previous.worth-18500)
assert.equal(after.net-previous.net,previous.admin-after.admin)
assert(after.admin<previous.admin)
assert.throws(()=>act(saved,'a',{k:'office',i:h}))
console.log('office passed')
