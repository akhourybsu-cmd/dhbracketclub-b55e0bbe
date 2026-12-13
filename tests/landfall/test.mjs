import assert from 'node:assert/strict'
import {fresh,act,settle,day,book,plot,stats,value} from '../../supabase/functions/landfall/engine.mjs'
let s=fresh(0),go=(k,i,n,u='a',price)=>act(s,u,{k,i,n,price},u)
go('join');go('join',0,0,'b')
assert.equal(book(s,'a').worth,book(s,'b').worth)
let a=s.p.a,i=a.home+1
assert(plot(i))
go('buy',i,0,'a',plot(i).price)
assert.throws(()=>go('buy',i,0,'b',plot(i).price))
go('build',i,2);go('loan',i)
let l=s.lots[i],d=l.debt,v=value(i,l),c=a.cash
go('list',i,v);go('buy',i,0,'b',v)
assert.equal(a.cash,c+v-d);assert.equal(s.lots[i].debt,0)
assert.throws(()=>go('sell',i))
let h=a.home
go('care',h);settle(s,day);assert.equal(s.lots[h].hp,95)
a.cash=-4000
settle(s,2*day);assert(s.lots[h].debt);assert.equal(a.late,1)
settle(s,4*day);assert.equal(s.lots[h].o,null)
settle(s,11*day);assert(!s.lots[h])
settle(s,100*day);assert.equal(s.d,90);assert.throws(()=>go('join',0,0,'c'))
console.log('economy passed')
s=fresh(0);go('join')
let lots=Array.from({length:40320},(_,i)=>plot(i)).filter(t=>t&&t.price===1800)
for(let t of lots.slice(0,6))go('buy',t.i,0,'a',1800)
assert.throws(()=>go('buy',lots[6].i,0,'a',1800),/permits/)
settle(s,day);assert.equal(s.p.a.permits,4)
let before=stats(s,s.p.a.home,s.lots[s.p.a.home]).income
s.p.a.cash=12000
for(let i=0;i<12;i++)go('fund',s.p.a.home)
assert(stats(s,s.p.a.home,s.lots[s.p.a.home]).income>before)
console.log('permits and public works passed')
