import assert from 'node:assert/strict'
import {fresh,act,settle,book,quote,outlookClose,day,plot} from '../../supabase/functions/landfall/engine.mjs'
const s=fresh(0)
for(let id of ['a','b'])act(s,id,{k:'join'},id)
let h=s.p.a.home
s.p.a.cash=100000
for(let j=1;j<=6;j++)act(s,'a',{k:'buy',i:h+j,price:plot(h+j).price})
settle(s,day)
const id=h+7
for(let n=0;n<6;n++){
 let sim=structuredClone(s),q=quote(s,'a',id,n)
 assert.deepEqual(sim,s)
 act(sim,'a',{k:'buy',i:id,price:plot(id).price})
 if(n)act(sim,'a',{k:'build',i:id,n})
 assert.equal(q.net,book(sim,'a').net)
 assert.equal(q.admin,108)
 assert.equal(q.left,sim.p.a.cash)
}
act(s,'b',{k:'list',i:s.p.b.home,n:4500})
let before=structuredClone(s),q=quote(s,'a',s.p.b.home)
assert.deepEqual(before,s)
act(s,'a',{k:'buy',i:s.p.b.home,price:4500})
assert.equal(q.net,book(s,'a').net)
s.p.a.cash=1
for(let n=2;n<=90;n++){
 let old=structuredClone(s),preview=outlookClose(s,'a')
 assert.deepEqual(old,s)
 settle(s,n*day)
 assert.equal(preview.balance,s.p.a.cash)
}
console.log('Profit quotes, acquisition costs, listing transfers and next-close balances passed')
